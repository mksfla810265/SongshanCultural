# VMS 後端 API 規格文件

> 提供給 Laravel 後端開發者的 API 規格文件
> 前端為 Nuxt 4，所有 client 請求皆透過 Nuxt server routes（`/api/**`）代理至此後端。

---

## 1. 總覽

### 1.1 架構

```
Browser ──HTTP──▶ Nuxt Server (Nitro) ──HTTP──▶ Laravel Backend
                  /api/**                        ${API_BASE_URL}/**
```

- 前端**永遠不直接呼叫**後端 API
- Nuxt server 作為代理層，負責：
  - 認證 cookie 管理（httpOnly session cookie）
  - 將 cookie 中的 token 轉成 `Authorization: Bearer` header
  - 注入追蹤 header（`X-Request-Id`, `X-User-Id`）
  - 多檔案上傳的轉發

### 1.2 後端 Base URL

由前端環境變數 `API_BASE_URL` 設定，預設 `http://localhost:8080`。

### 1.3 通訊協定

| 項目 | 規格 |
|------|------|
| Content-Type | `application/json`（檔案上傳除外） |
| 字元編碼 | UTF-8 |
| 日期格式 | ISO 8601 (`2026-04-07T08:30:00+08:00`) |
| 時區 | Asia/Taipei |

### 1.4 認證機制

所有 API（除 `/auth/login` 外）皆需在 header 帶入：

```
Authorization: Bearer {token}
```

Token 由 `/auth/login` 回傳。建議使用 Laravel Sanctum 或 JWT。

### 1.5 共用請求 Headers

Nuxt server 會自動附加：

| Header | 說明 |
|--------|------|
| `Authorization: Bearer {token}` | 使用者 token |
| `X-Request-Id` | 每次請求的唯一 UUID（追蹤用） |
| `X-User-Id` | 已驗證的使用者 ID |

### 1.6 標準回應格式

#### 成功 (2xx)
直接回傳資料物件或陣列，**不需要包裝**。

```json
{
  "id": "abc123",
  "name": "範例"
}
```

或列表：
```json
[
  { "id": "1", ... },
  { "id": "2", ... }
]
```

#### 分頁列表
建議使用 response header 標示分頁資訊（前端 proxy 會轉發）：

```
X-Total-Count: 152
X-Page: 1
X-Per-Page: 20
```

或在 body 中：
```json
{
  "data": [...],
  "total": 152,
  "page": 1,
  "pageSize": 20,
  "totalPages": 8
}
```

#### 錯誤 (4xx, 5xx)
```json
{
  "message": "錯誤描述（會顯示給使用者）",
  "errors": {
    "field_name": ["驗證錯誤訊息"]
  }
}
```

| Status | 用途 |
|--------|------|
| 400 | 請求格式錯誤、驗證失敗 |
| 401 | 未認證或 token 過期 |
| 403 | 權限不足 |
| 404 | 資源不存在 |
| 422 | 表單驗證失敗 |
| 500 | 後端內部錯誤 |

---

## 2. 角色與權限

### 2.1 角色定義

| Role Key | 中文 | 說明 |
|----------|------|------|
| `applicant` | 活動單位 | 外部申請者 |
| `operations_manager` | 維運管理人員 | 維運案件指派、審核與管理 |
| `operations_staff` | 維運承辦人員 | 僅處理被指派案件 |
| `venue_ops` | 場務 | 園區場務人員 |
| `security` | 保全 | 園區保全人員 |
| `electrical` | 機電 | 園區機電人員 |
| `business_staff` | 業務承辦人員 | 園區業務人員 |
| `admin` | 系統管理員 | 全權限 |

### 2.2 資源權限對應

| Resource | 可讀角色 | 可寫角色 |
|----------|---------|---------|
| `applications` | applicant（自己的）、operations_manager、operations_staff（被指派的）、venue_ops（已進入維運案件）、business_staff、admin | applicant（自己的）、admin |
| `operations` | operations_manager、operations_staff、admin | operations_manager、operations_staff、admin |
| `venue-ops` | venue_ops, admin | venue_ops, admin |
| `security` | security, admin | security, admin |
| `electrical` | electrical, admin | electrical, admin |
| `business` | business_staff、admin | business_staff、admin |
| `case-closure` | operations_manager、operations_staff（被指派的）、admin | operations_manager、operations_staff（被指派的）、admin |
| `anomaly` | 全部內部角色；operations_staff 與 venue_ops 另受案件範圍限制 | 同左 |
| `search` | business_staff、admin | - |
| `daily` | 全部內部角色 | - |
| `visitor-count` | 全部內部角色 | security, admin |

所有需登入的 API 都會即時檢查 `is_active`；帳號停用後，既有 token 也會收到 `403`。

---

## 3. Auth API

### 3.1 登入

```
POST /auth/login
```

**Request Body**
```json
{
  "account": "aB3dE8xY",
  "password": "********"
}
```

**Response (200)**
```json
{
  "token": "eyJhbGciOiJIUzI1NiIsInR5cCI6...",
  "expiresIn": 28800,
  "user": {
    "id": "u_123",
    "account": "aB3dE8xY",
    "email": null,
    "name": "王小明",
    "role": "venue_ops",
    "phone": "0912345678"
  }
}
```

> Token 欄位可使用 `token`、`accessToken` 或 `access_token`，前端會自動辨識。
> `expiresIn` 為秒數，會用於 cookie maxAge。

**Error (401)**
```json
{ "message": "帳號或密碼錯誤" }
```

**權限**：無需認證

---

### 3.2 登出

```
POST /auth/logout
```

**Headers**: `Authorization: Bearer {token}`

**Response (200)**
```json
{ "success": true }
```

後端應作廢該 token（加入黑名單或刪除 session 紀錄）。

---

### 3.3 取得當前 Session

```
GET /auth/session
```

**Response (200)**
```json
{
  "user": {
    "id": "u_123",
    "account": "aB3dE8xY",
    "email": null,
    "name": "王小明",
    "role": "venue_ops",
    "phone": "0912345678"
  }
}
```

**Error (401)**: token 無效或過期

**Error (403)**: 帳號已停用

---

## 4. Applications API（申請案）

### 4.1 列出申請案

```
GET /applications
```

**Query Parameters**
| 參數 | 型別 | 說明 |
|------|------|------|
| `status` | string | 篩選狀態，多個用逗號分隔 |
| `page` | int | 頁碼，預設 1 |
| `pageSize` | int | 每頁筆數，預設 20 |
| `q` | string | 搜尋關鍵字 |

**Response (200)**
```json
[
  {
    "id": "app_001",
    "status": "draft",
    "applicantId": "u_123",
    "basicInfo": {
      "organizationName": "ABC 文創",
      "activityName": "春季展覽",
      "venueIds": ["warehouse_1"],
      "activityStartDate": "2026-05-01",
      "activityEndDate": "2026-05-15"
    },
    "createdAt": "2026-04-01T10:00:00+08:00",
    "updatedAt": "2026-04-05T14:30:00+08:00"
  }
]
```

> applicant 僅能看到自己的申請案；業務與管理員可查看全部。維運承辦、場務等角色須改由各部門 API 取得授權案件，直接貼入未授權的申請案 ID 會回傳 `403`。

---

### 4.2 建立申請案

```
POST /applications
```

**Request Body**
```json
{}
```
（建立空白草稿，可不傳任何欄位）

**Response (201)**
```json
{
  "id": "app_002",
  "status": "draft",
  "applicantId": "u_123",
  "createdAt": "2026-04-07T09:00:00+08:00",
  "updatedAt": "2026-04-07T09:00:00+08:00"
}
```

---

### 4.3 取得單一申請案

```
GET /applications/{id}
```

**Response (200)**
完整申請案物件，含所有區段資料：
```json
{
  "id": "app_001",
  "status": "draft",
  "applicantId": "u_123",
  "basicInfo": { ... },
  "venueLayout": { ... },
  "personnel": { ... },
  "insurance": { ... },
  "activityFlow": { ... },
  "electricity": { ... },
  "vehicle": { ... },
  "fireProtection": { ... },
  "fireIsolation": { ... },
  "outdoor": { ... },
  "coordination": { ... },
  "promotion": { ... },
  "inspection": { ... },
  "rules": { ... },
  "regulations": { ... },
  "faq": { ... },
  "completionStatus": {
    "basicInfo": true,
    "venueLayout": false,
    ...
  },
  "createdAt": "...",
  "updatedAt": "..."
}
```

各區段的詳細欄位見第 5 節。

---

### 4.4 更新申請案

```
PUT /applications/{id}
```

**Request Body**
```json
{
  "section": "basicInfo",
  "data": {
    "organizationName": "ABC 文創",
    "activityName": "春季展覽",
    ...
  }
}
```

或一次更新多個區段：
```json
{
  "basicInfo": { ... },
  "venueLayout": { ... }
}
```

**Response (200)**: 更新後的完整申請案

---

### 4.5 自動儲存

```
POST /applications/{id}/auto-save
```

前端每 2 秒（debounce）和 60 秒（定期）呼叫一次。

**Request Body**
```json
{
  "section": "basicInfo",
  "data": { ... }
}
```

**Response (200)**
```json
{
  "success": true,
  "savedAt": "2026-04-07T09:30:15+08:00"
}
```

> 此 endpoint 應寬鬆驗證（容許部分欄位缺失），主要目的是避免資料遺失。

---

### 4.6 送出申請

```
POST /applications/{id}/submit
```

**Response (200)**
```json
{
  "id": "app_001",
  "status": "submitted",
  "submittedAt": "2026-04-07T10:00:00+08:00"
}
```

**Error (422)**: 必填區段未完成
```json
{
  "message": "申請資料不完整",
  "errors": {
    "basicInfo": ["請填寫活動名稱"],
    "insurance": ["請上傳保險單"]
  }
}
```

---

### 4.7 複製申請案為新範本

```
POST /applications/{id}/copy
```

用於常至園區的單位快速建立新申請案。

**Response (201)**
```json
{
  "id": "app_003",
  "status": "draft",
  ...
}
```

---

## 5. 申請案資料結構（各區段欄位）

### 5.1 basicInfo（申請單位基本資料）

```typescript
{
  organizationName: string         // 申請單位
  activityName: string             // 活動名稱
  venueIds: string[]               // 使用場地 ID 陣列
  moveInDate: string               // 進場時間 ISO datetime
  moveOutDate: string              // 撤場時間
  activityStartDate: string        // 活動開始
  activityEndDate: string          // 活動結束
  primaryContact: {
    name: string
    phone: string
  }
  companyPhone: string             // 公司電話
  secondaryContacts?: {
    name: string
    phone: string
  }[]
  activityType: string             // 活動類型
  admissionType: string            // 入場方式
  activityDescription: string      // 活動說明
  unifiedBusinessNumber?: string   // 統一編號（8碼）
}
```

### 5.2 venueLayout（場地配置圖面）

```typescript
{
  floorPlanFileId?: string
  elevationPlanFileId?: string
  safetyChecklist: {
    fireExtinguisherClear: boolean
    mechanicalRoomClear: boolean
    acSwitchAccessible: boolean
    corridorWidth: boolean
    emergencyExitWidth: boolean
    emergencyLighting: boolean
    smokeDetectorClearance: boolean
    stageHeightLimit: boolean
  }
  hasEntranceDisplay: 'yes' | 'no' | ''
  entranceDisplayFileId?: string
  securitySensorAware: boolean
  hasQueuingPlan: 'yes' | 'no' | ''
  queuingPlanFileId?: string
  queuingAwayFromWarehouse5: boolean
  outdoorMarket?: {
    hasRainPlan: boolean
    rainCancellationPolicy?: string
    cancellationAnnouncementLocation?: string
    queuingOverflow: boolean
    volumeAware: boolean
    waterPoolAware: boolean
    nightCleanup: boolean
    fireExtinguisher: boolean
    stageAudience: boolean
  }
}
```

### 5.3 personnel（場地使用負責人員）

```typescript
{
  personnel: Array<{
    name: string
    phone: string
    responsibility: string
  }>
}
```

### 5.4 insurance（公共意外責任保險單）

```typescript
{
  policyFileId: string
  confirmedAmountAndLocation: boolean
}
```

### 5.5 activityFlow（活動和施工流程）

```typescript
{
  flowFileId: string
  hasLargeItems: 'yes' | 'no' | ''
  largeItemRouteExplained: boolean
  needsNightEntry: 'yes' | 'no' | ''
  nightEntryACAware: boolean
}
```

### 5.6 electricity（用電申請）

```typescript
{
  needsElectricity: boolean | null
  electricianName?: string
  electricianPhone?: string
  electricianLicenseFileId?: string
  powerEstimates?: Array<{
    key: string
    sourceKey?: string | null
    venueId: string
    venueName: string
    breakerAmps?: number | null
    phaseR?: number | null
    phaseS?: number | null
    phaseT?: number | null
  }>
  needs24Hour: boolean | null
  has24HourBreaker: boolean
  equipment24Hour?: string
  needsOutdoorPower: boolean | null
  hasOutdoorBreakerAndRCD: boolean
  outdoorEquipment?: string
  smallEquipmentOnly: boolean | null
  smallEquipmentList?: Array<{
    name: string
    quantity: number
    wattage: number
    voltage: number
    notes?: string
  }>
}
```

`powerEstimates` 依每台大美規電源設備保存一筆資料，`sourceKey` 對應供電清單的 `source_key`，`key` 為 `${venueId}:${sourceKey}`。四個安培輸入均為選填，空值保存為 `null`，不計入完成百分比。填寫時須為非負數，`breakerAmps` 不得超過該台設備的上限。

單設備場地的舊預估可直接對應；多設備場地沒有 `sourceKey` 的舊預估保留為尚未指定設備，不複製到各台設備。供電清單 API 會回傳 `sourceKey`。場務 `POST /api/admin/venue-ops/{activityId}/power-estimate` 必須提供 `venueId`、`sourceKey`，可獨立新增或修改該台設備的四個選填值；省略或傳入 `null` 會清空該輸入。

自備器材的安培數不另存欄位，前端依每筆 `quantity × wattage ÷ voltage` 即時計算並加總。

### 5.7 vehicle（車輛申請）

```typescript
{
  needsVehicleAccess: boolean
  vehicleRules: {
    unloadingRouteHours: boolean
    daytimeTemporaryZoneHours: boolean
    advanceVehicleRegistration: boolean
    temporaryVehicleChangeProcedure: boolean
    vehicleWeightAndSpeedLimits: boolean
    engineOffAndParkingLimit: boolean
    violationPenalty: boolean
    vehicleManagementGuidelines: boolean
  }
  responsiblePerson: string
  contactPhone: string
  licensePlates: Array<{
    plateNumber: string
  }>
}
```

### 5.8 fireProtection（消防防護計畫）

```typescript
{
  activityName?: string
  activityLocation?: string
  evacuationPlanFileId?: string
  fireExtinguisherPlacement: boolean  // 必須 true
  minFireExtinguishers?: number
}
```

### 5.9 fireIsolation（消防隔離申請）

```typescript
{
  needsFireIsolation: boolean
  activityName?: string
  activityLocation?: string
  siteManager?: { name: string; phone: string }
  isolationStartTime?: string
  isolationEndTime?: string
  reasons: {
    dustAndConstruction: boolean
    smokeAndFlash: boolean
    other?: string
  }
  hasWoodwork: 'yes' | 'no' | ''
  woodworkFloorProtection: boolean
  hasSmokeEffects: 'yes' | 'no' | ''
  smokeEffectFireExtinguisher: boolean
  safetyResponsibility: boolean
}
```

### 5.10 outdoor（戶外裝置）

```typescript
{
  hasOutdoorInstallations: 'yes' | 'no' | ''
  outdoorDescriptionFileId?: string
  outdoorCanvasIsBreathable: boolean
  hasOutdoorTent: 'yes' | 'no' | ''
  tentPermitScreenshotFileId?: string
  tentPermitDocumentFileId?: string
  heightOver2m: 'yes' | 'no' | ''
  structuralSafetyCertFileId?: string
  typhoonCooperation: boolean
}
```

### 5.11 promotion（官網宣傳資料）

```typescript
{
  activityName?: string             // 系統自動帶入
  activitySummary?: string          // 限 150 字
  activityFullDescription?: string
  activityDateDisplay?: string
  activityTimeDisplay?: string
  activityLocationDisplay?: string
  ticketInfo?: string
  specialNotes?: string
  customerServicePhone?: string
  customerServiceHours?: string
  relatedWebsites?: string
  listThumbnailFileId?: string      // 390x270, max 200KB
  coverImageFileId?: string         // 1100x600, max 500KB
  kioskImageFileId?: string         // 1080x1800, max 3MB
  bannerDesktopFileId?: string      // 1400x550, max 500KB
  bannerMobileFileId?: string       // 600x700, max 300KB
  videoFileId?: string
  promotionStartDate?: string
  promotionEndDate?: string
}
```

### 5.12 inspection（園區檢核時間）

```typescript
{
  venueHandoverTime?: string        // 最早 08:00
  outdoorHandoverTime?: string
  equipmentPickupTime?: string
  powerConnectionTime?: string      // 最早 10:00
  networkConnectionTime?: string    // 最早 10:00
  safetyInspectionTime?: string     // 約 30 分鐘
  networkDisconnectTime?: string
  powerDisconnectTime?: string
  equipmentReturnTime?: string
  venueReturnTime?: string          // 最晚 22:00
}
```

---

## 6. Admin API（後臺管理）

### 6.1 場務（venue-ops）

#### 6.1.1 取得活動列表（依場地）

```
GET /admin/venue-ops/activities?date=YYYY-MM-DD&venueId={venueId}
GET /admin/venue-ops/activities?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD
```

**Response (200)**
```json
[
  {
    "id": "app_001",
    "activityName": "春季展覽",
    "organizationName": "ABC 文創",
    "venueId": "warehouse_1",
    "venueName": "一號倉庫",
    "activityStartDate": "2026-05-01",
    "activityEndDate": "2026-05-15",
    "primaryContact": { "name": "王小明", "phone": "0912345678" },
    "status": "approved"
  }
]
```

#### 6.1.2 取得活動詳情

```
GET /admin/venue-ops/activities/{activityId}
```

#### 6.1.3 取得今日活動

```
GET /admin/venue-ops/today
```

回傳今日所有進行中的活動列表。

#### 6.1.4 取得/儲存活動的某區段資料

```
GET  /admin/venue-ops/{activityId}/{section}
POST /admin/venue-ops/{activityId}/{section}
```

`{section}` 可為：
| Section | 說明 |
|---------|------|
| `handover` | 點交點回 |
| `power` | 接拆電 |
| `safety` | 安檢 |
| `equipment` | 設備租借 |
| `charges` | 收費項目（目前僅垃圾袋） |
| `violation` | 違規紀錄（勸導單／履約單） |

##### handover (點交點回)
```json
{
  "mode": "handover" | "return",
  "venueItemsConfirmed": true,
  "cleanupConfirmed": true,
  "otherNotes": "...",
  "timestamp": "2026-05-01T08:30:00+08:00",
  "applicantSignature": "data:image/png;base64,..."
}
```

##### power (接拆電)
```json
{
  "mode": "connect" | "disconnect",
  "electricianName": "李四",
  "electricianPhone": "0912000000",
  "phaseR": 30,
  "phaseS": 30,
  "phaseT": 30,
  "needs24Hour": false,
  "needsOutdoor": false,
  "electricianSignature": "data:image/png;base64,...",
  "facilitySignature": "data:image/png;base64,...",
  "applicantSignature": "data:image/png;base64,...",
  "managementSignature": "data:image/png;base64,...",
  "timestamp": "2026-05-01T10:00:00+08:00"
}
```

接拆電共六個簽名：`connect` 保存接電檢核人、園區設備承商、申請單位及管理單位四個簽名；完成接電後，`disconnect` 再保存拆電檢核人及園區設備承商兩個簽名，並沿用接電紀錄的申請單位與管理單位簽名。尚未完成接電簽名時不可儲存拆電紀錄。

##### safety (安檢)
```json
{
  "passed": true,
  "failureReasons": {
    "fireExtinguisherInsufficient": false,
    "noFlameRetardantLabel": false,
    "fireBoxBlocked": false,
    "exitLightAdjustment": false,
    "mechRoomBlocked": false,
    "cablesUnsecured": false,
    "other": ""
  },
  "reinspectionTime": "2026-05-01T14:00:00+08:00",
  "otherNotes": "",
  "applicantSignature": "data:image/png;base64,...",
  "timestamp": "2026-05-01T11:00:00+08:00"
}
```

##### equipment (設備租借)
```json
{
  "items": [
    { "name": "軌道燈(黃光3000K)", "quantity": 10 },
    { "name": "桌子", "quantity": 5 }
  ],
  "otherItems": "...",
  "trackLightCount": 10,
  "trackLightUnitPrice": 50,
  "trackLightTotal": 500,
  "applicantSignature": "data:image/png;base64,..."
}
```

##### charges (收費項目)

目前收費項目僅有垃圾袋，每份固定 500 元。前端只需傳操作類型與數量，單價、總額及時間皆由後端產生；退回數量不受既有購買數量限制。

```json
{
  "action": "purchase" | "return",
  "quantity": 5
}
```

GET 回傳該活動的所有購買與退回紀錄；每筆資料包含 `action`、`quantity`、`unitPrice`、`total` 及 `timestamp`。

##### violation (違規紀錄)

勸導單與履約單各自為獨立紀錄，建立時以 `documentType` 指定單據類型。勸導單的違規事項可複選，欄位與列印版面依「場域管理檢查勸導單」Word 表單：

```json
{
  "documentType": "advisory",
  "issuedOn": "2026-05-01",
  "improvementDeadline": "2026-05-03",
  "reason": "履約單位因違反【松山文創園區 場地作業管理要點】之規定，請於期限內完成改善。",
  "violationItems": [
    "搬運貨物未直接運送進場地(車輛)內，佔用公共區域，影響通行。"
  ],
  "otherViolation": null,
  "issuedBy": "王場務",
  "description": "已現場告知改善方式。"
}
```

勸導單建立後，由三方在該筆紀錄內逐一簽名並儲存：

```
POST /admin/venue-ops/{activityId}/violation/{violationId}/signature
```

```json
{
  "key": "reinspectionPerson" | "representative" | "operationsInitialReviewer",
  "signature": "data:image/png;base64,..."
}
```

每個角色只能儲存一次；回傳紀錄中的 `signatures`、`signatureSaved`、`signatureSavedAt` 分別保存簽名圖、鎖定狀態與簽名時間。

履約單也使用違規紀錄新增端點直接建立：

```
POST /admin/venue-ops/{activityId}/violation
```

```json
{
  "documentType": "contract",
  "issuedOn": "2026-05-04",
  "reason": "履約單位未依規定完成改善。",
  "issuedBy": "王場務",
  "description": "依合約條款辦理計罰。",
  "penaltyAmount": 15000
}
```

`penaltyAmount` 必須是大於 0 的整數。`GET` 依建立時間由新到舊回傳所有獨立單據；`documentType` 為 `advisory` 或 `contract`，兩種單據分別使用 `advisoryNumber` 或 `contractNumber`。

#### 6.1.5 技術會議（維運）

```text
GET   /admin/operations/activities/{activityId}/coordination-meetings
POST  /admin/operations/activities/{activityId}/coordination-meetings
PATCH /admin/operations/activities/{activityId}/coordination-meetings/{meetingId}
GET   /applications/{id}/coordination-meeting
```

維運端建立會議時一併指定會議時間：

```json
{
  "meetingAt": "2026-04-20T14:00:00+08:00"
}
```

`meetingAt` 必填，並以 10 分鐘為單位。第二次以後的新會議時間必須晚於前一次會議時間；最新一筆會議尚未上傳已簽署紀錄時，不可建立下一筆會議。

尚未上傳技術會議紀錄時，可透過同一支 PATCH 調整該次會議時間：

```json
{
  "meetingAt": "2026-04-20T15:00:00+08:00"
}
```

調整後的時間同樣必須使用 10 分鐘刻度並晚於前一次會議；一旦該次已有 `operationsFile`，便不可再修改時間。

上傳或替換該次會議的已簽署技術會議紀錄：

```json
{
  "fileId": "file_xxxxxxxxxxxxxxxx"
}
```

檔案必須是目前維運帳號上傳的 PDF。重複 PATCH 同一筆會議會直接替換原本的檔案關聯；`meetingAt` 與 `fileId` 不可在同一次 PATCH 一起送出。

維運端列表回應：

```json
{
  "canCreate": false,
  "canSetNextMeeting": false,
  "meetings": [
    {
      "id": "12",
      "meetingAt": "2026-04-20T14:00:00+08:00",
      "operationsFile": null,
      "createdBy": {
        "id": "8",
        "name": "王維運"
      },
      "createdAt": "2026-04-01T09:00:00+08:00",
      "status": "awaiting_signature"
    }
  ]
}
```

`operationsFile` 有檔案時 `status` 為 `completed`，無檔案時為 `awaiting_signature` 且 `operationsFile` 明確回傳 `null`。活動單位可透過 `GET /applications/{id}/coordination-meeting` 直接取得相同的會議與檔案資料，再以 `GET /files/{operationsFile.fileId}` 取得下載網址。此流程沒有繳件期限，也沒有活動單位上傳、publish 或 release 動作。

#### 6.1.6 場務排班

```
GET  /admin/venue-ops/schedule?startDate=...&endDate=...
POST /admin/venue-ops/schedule
```

---

### 6.2 保全（security）

```
GET  /admin/security/handover-schedule?date=2026-05-01
GET  /admin/security/personnel?date=YYYY-MM-DD&venueId={venueId}
GET  /admin/security/personnel?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD
POST /admin/security/personnel/door-confirm
```

door-confirm body：
```json
{
  "venueId": "warehouse_1",
  "personnelName": "王小明",
  "action": "open" | "close",
  "approved": true,
  "timestamp": "2026-05-01T08:00:00+08:00",
  "applicantSignature": "data:image/png;base64,..."
}
```

---

### 6.3 機電（electrical）

```
GET  /admin/electrical/venue-usage-confirmation?date=YYYY-MM-DD
GET  /admin/electrical/venue-usage-confirmation?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD
GET  /admin/electrical/pond?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD
POST /admin/electrical/pond
GET  /admin/electrical/power-usage?startDate=YYYY-MM-DD&endDate=YYYY-MM-DD
POST /admin/electrical/power-usage
```

##### pond POST body
```json
{
  "date": "2026-05-01",
  "waterLevel": 128.5,
  "replenished": true,
  "notes": "..."
}
```

同一日期再次送出會更新該日紀錄；`waterLevel` 可接受範圍為 0～200，`replenished` 表示當日是否有補水。每次新增或更新都會在 `electrical_metric_histories` 保留填寫者與當次內容，目前不提供前端歷程畫面。

##### power-usage POST body
```json
{
  "date": "2026-05-01",
  "kwh": 120.5,
  "notes": "..."
}
```

同一日期再次送出會更新該日紀錄；`kwh` 可接受範圍為 0～999999。電表由 999999 歸零後可接續登錄較小讀值，用電差值會以 1000000 為一個計數循環計算。每次新增或更新都會在 `electrical_metric_histories` 保留填寫者與當次內容，目前不提供前端歷程畫面。

---

### 6.4 業務（business）

```
GET /admin/business/activities/{application}/door-access
GET /admin/business/advertising?organizationName={name}
GET /admin/business/venue-utilization?period={month|year}&year={YYYY}&month={1-12}
POST /admin/business/advertising
POST /admin/business/verify
```

##### venue-utilization response

區域使用率公式為 `usedVenueDays / (period.totalDays * venueCount) * 100`。北向製菸工廠與文創大街的整區申請會展開至東、西兩個實體場地，同一實體場地同日重疊只計一次。

```json
{
  "period": { "type": "year", "year": 2026, "month": null, "totalDays": 365 },
  "venues": [
    { "venueId": "warehouse-1", "venueName": "一號倉庫", "usedDays": 100, "availableDays": 265, "totalDays": 365, "utilizationRate": 27.4 }
  ],
  "areas": [
    {
      "areaId": "warehouse",
      "areaName": "倉庫區",
      "venueCount": 5,
      "usedVenueDays": 500,
      "availableVenueDays": 1325,
      "totalVenueDays": 1825,
      "utilizationRate": 27.4,
      "venues": []
    }
  ]
}
```

##### door-access response（業務唯讀）
```json
{
  "activity": {
    "id": "2",
    "activityName": "春季展覽",
    "organizationName": "ABC 文創"
  },
  "venues": [
    {
      "venueId": "warehouse-1",
      "venueName": "一號倉庫",
      "periodStart": "2026-05-01",
      "periodEnd": "2026-05-15",
      "rows": [
        {
          "date": "2026-05-01",
          "stageLabel": "進場",
          "scheduledEntryTime": "08:00",
          "scheduledExitTime": "22:00",
          "actualEntryTime": "07:55",
          "actualExitTime": "22:05"
        }
      ]
    }
  ]
}
```

##### advertising response
```json
{
  "organizationName": "ABC 文創",
  "items": [
    {
      "type": "windowFrame",
      "label": "窗框廣告",
      "positionCode": "W-001",
      "quantity": 2,
      "unitPrice": 900,
      "total": 1800
    }
  ],
  "grandTotal": 5400
}
```

##### verify POST body
```json
{
  "applicationId": "123",
  "activityName": "春季展覽",
  "applicationDates": {
    "moveIn": { "start": "2026-06-01", "end": "2026-06-03" },
    "activity": { "start": "2026-06-04", "end": "2026-06-10" },
    "moveOut": { "start": "2026-06-11", "end": "2026-06-12" },
    "other": "夜間進場另行申請"
  },
  "organizationName": "ABC 文創",
  "businessNumber": "12345678",
  "contactName": "王小明",
  "contactPhones": ["0912345678"],
  "responsiblePerson": "陳主任",
  "activityFormat": "展覽",
  "venueIds": ["warehouse_1", "warehouse_2"],
  "venueNames": ["一號倉庫", "二號倉庫"],
  "approved": true,
  "approvedAt": "2026-05-27T08:00:00+08:00"
}
```

##### verify response
```json
{
  "applicationId": "123",
  "status": "approved",
  "message": "活動單位申請資料已成功核准並更新",
  "approvedAt": "2026-05-27T08:00:00+08:00"
}
```

---

### 6.5 結案（case-closure）

```
GET  /admin/operations/case-closure
GET  /admin/operations/case-closure/{activityId}
POST /admin/operations/case-closure/{activityId}
POST /admin/operations/case-closure/{activityId}/status
POST /admin/operations/case-closure/{activityId}/approve
GET /admin/operations/case-closure/{activityId}/print
GET /admin/operations/file-download
GET /admin/operations/file-download/{activityId}
```

##### case-closure detail response
```json
{
  "activityId": "app_001",
  "activityName": "春季展覽",
  "organizationName": "ABC 文創",
  "activityPeriod": "2026-05-01 ~ 2026-05-15",
  "venueName": "一號倉庫",
  "actualUsageTime": { ... },
  "additionalACTime": null,
  "extraGarbageBags": { "count": 5, "total": 2500 },
  "violations": [],
  "evaluationNotes": "...",
  "applicantSignature": "data:image/png;base64,...",
  "timestamp": "2026-05-15T18:00:00+08:00",
  "closureStatus": "review-manager",
  "caseSummary": [
    { "key": "handover", "label": "場地交接", "count": 1, "items": [ ... ] }
  ],
  "closureHistory": [
    {
      "id": "started-123",
      "action": "started",
      "label": "進入結案作業",
      "description": "案件已指派給承辦人員，開始進行結案作業。",
      "fromStatus": null,
      "toStatus": "review-handler",
      "actorName": "管理人",
      "actorRole": "operations_manager",
      "note": null,
      "occurredAt": "2026-05-16T09:00:00+08:00"
    }
  ]
}
```

##### status POST body
```json
{
  "status": "review-handler" | "review-manager" | "completed",
  "note": "選填的處理說明，最長 1000 字"
}
```

##### approve POST body
```json
{
  "level": "operations" | "business" | "accounting" | "executive",
  "approved": true,
  "comment": "..."
}
```

---

### 6.6 活動異常紀錄（activity anomalies）

```
GET  /admin/activities/{activityId}/anomalies
POST /admin/activities/{activityId}/anomalies
PUT  /admin/activities/{activityId}/anomalies/{anomalyId}
POST /admin/activities/{activityId}/anomalies/{anomalyId}/comments
PUT  /admin/activities/{activityId}/anomalies/{anomalyId}/comments/{commentId}
```

新增異常紀錄：

```json
{
  "occurredOn": "2026-07-16",
  "occurredTime": "14:30",
  "subject": "一號倉庫空調設備異常",
  "location": "一號倉庫",
  "description": "現場發現設備異常。",
  "photoFileIds": ["file_photo_1"]
}
```

`location` 必須是該活動 `venues[].name` 中的場地名稱，或固定選項 `其他`。`GET` 回應的活動資料包含已申請場地：

```json
{
  "activity": {
    "id": "1",
    "name": "春季展覽",
    "organizationName": "ABC 文創",
    "venues": [
      { "id": "warehouse-1", "name": "一號倉庫" },
      { "id": "baroque-garden", "name": "巴洛克花園" }
    ]
  },
  "records": []
}
```

新增留言：

```json
{
  "message": "已通知現場人員持續追蹤。",
  "photoFileIds": ["file_comment_photo_1"]
}
```

新增與編輯紀錄時 `subject` 必填，最多 255 字。查詢回應包含活動資料、異常紀錄建立者、照片、留言建立者、留言照片，以及各項內容的 `canEdit`。建立者可編輯自己的紀錄或留言，`admin` 可編輯全部內容。異常紀錄最多 6 張照片，留言最多 4 張照片；照片須先透過 `POST /upload` 上傳。

---

### 6.8 每日活動

```
GET /admin/daily?date=2026-05-01
```

**Response (200)**
```json
{
  "date": "2026-05-01",
  "venues": {
    "warehouse_1": [
      { "id": "app_001", "activityName": "春季展覽", "organizationName": "ABC 文創" }
    ],
    "warehouse_2": [],
    "warehouse_3": [...]
  }
}
```

key 為場地 ID（見第 8 節場地常數）。

---

### 6.9 人流統計

```
GET  /admin/visitor-count?date=2026-05-01
GET  /admin/visitor-count?startDate=2026-01-01&endDate=2026-07-21
POST /admin/visitor-count
```

全部內部角色可查詢；只有保全與總管理員可新增或更新。相同日期再次儲存會覆蓋原紀錄。

POST body：
```json
{
  "date": "2026-05-01",
  "totalCount": 620,
  "notes": "假日活動"
}
```

---

## 7. 共用 API

### 7.1 檔案上傳

```
POST /upload
Content-Type: multipart/form-data
```

**限制**
- 單檔最大 25MB
- 允許類型：
  - 圖片：jpeg, png, gif, webp
  - 文件：pdf, doc, docx, xls, xlsx, ppt, pptx
  - 文字：txt, csv

**Response (200)**
```json
{
  "fileId": "file_abc123",
  "filename": "原檔名.pdf",
  "size": 102400,
  "mimeType": "application/pdf",
  "url": "https://cdn.example.com/files/abc123.pdf",
  "uploadedAt": "2026-04-07T10:00:00+08:00"
}
```

或多檔案：
```json
{
  "files": [
    { "fileId": "file_001", ... },
    { "fileId": "file_002", ... }
  ]
}
```

> 前端會將 `fileId` 儲存於對應表單欄位（如 `floorPlanFileId`）。

---

### 7.2 簽名儲存

```
POST /signature
```

**Request Body**
```json
{
  "dataUrl": "data:image/png;base64,iVBORw0KGgo...",
  "context": "handover" | "power" | "safety" | ...,
  "applicationId": "app_001"
}
```

**Response (200)**
```json
{
  "signatureId": "sig_abc123",
  "url": "https://cdn.example.com/signatures/abc123.png"
}
```

---

### 7.3 群組寄信

```
POST /email/send
```

**權限**：內部角色與系統管理員；活動單位不可使用。

**Request Body**
```json
{
  "to": ["user1@example.com", "user2@example.com"],
  "subject": "活動通知",
  "body": "...",
  "attachments": ["file_abc123"]
}
```

---

### 7.4 資料匯出

```
GET /export/{type}?{query}
```

**權限**：內部角色與系統管理員。`applications` 僅限業務角色與系統管理員；`visitor-count` 開放全部內部角色。

`{type}` 支援 `applications`、`visitor-count`。結案檔案使用上方的檔案下載 API。

回傳 CSV 或 PDF（依 query 參數 `format=csv|pdf`）。
Response Content-Type 應為 `text/csv` 或 `application/pdf`。

---

### 7.5 稽核日誌

```
POST /audit/log
```

**權限**：僅系統管理員。

由前端記錄使用者重要操作。

**Request Body**
```json
{
  "action": "form.submit" | "page.view" | "data.export" | ...,
  "resource": "applications/app_001",
  "metadata": { ... },
  "timestamp": "2026-04-07T10:00:00+08:00"
}
```

---

## 8. 場地常數

前端定義於 `shared/constants/venues.ts`，後端應保持一致。

### 8.1 室內場地（indoor）

| ID | 中文名稱 | 有消防 | 有軌道燈 | 有空調 |
|----|---------|--------|---------|--------|
| `warehouse_1` | 一號倉庫 | ✓ | - | ✓ |
| `warehouse_2` | 二號倉庫 | ✓ | - | ✓ |
| `warehouse_3` | 三號倉庫 | ✓ | - | ✓ |
| `warehouse_4` | 四號倉庫 | ✓ | - | ✓ |
| `warehouse_5` | 五號倉庫 | ✓ | - | ✓ |
| `multi_function_hall` | 多功能展演廳 | ✓ | - | ✓ |
| `north_tobacco_factory` | 北向製菸工廠 | ✓ | ✓ | - |
| `north_tobacco_factory_east` | 北向製菸工廠(東) | ✓ | ✓ | - |
| `north_tobacco_factory_west` | 北向製菸工廠(西) | ✓ | ✓ | - |
| `south_tobacco_factory` | 南向製菸工廠 | ✓ | ✓ | - |
| `creative_space` | 創意空間 | - | ✓ | - |
| `male_bathhouse` | 男澡堂 | - | ✓ | - |
| `kitchen` | 炊事場 | - | ✓ | - |
| `art_alley` | 藝巷空間 | ✓ | ✓ | - |
| `art_different` | 藝異空間 | ✓ | ✓ | - |
| `art_thought` | 藝思空間 | ✓ | ✓ | - |
| `art_realm_space` | 藝境空間 | ✓ | - | - |
| `cultural_exchange_center` | 文創交流中心 | ✓ | - | - |
| `inspection_room` | 檢查室 | - | - | - |

### 8.2 室外場地（outdoor）

| ID | 中文名稱 |
|----|---------|
| `baroque_garden` | 巴洛克花園 |
| `cultural_street_full` | 文創大街(全) |
| `cultural_street_east` | 文創大街(東側) |
| `cultural_street_west` | 文創大街(西側) |
| `coconut_avenue` | 椰林大道 |
| `coconut_entrance` | 椰林口 |
| `office_courtyard` | 辦公廳舍中庭 |
| `ecological_pond_boardwalk` | 生態池木棧道 |
| `maple_avenue` | 楓香大道 |
| `small_circle` | 小圓環 |
| `songshan_entrance` | 松菸口 |

---

## 9. 資安要求（資通系統普級防護基準）

後端必須符合：

| 構面 | 要求 |
|------|------|
| **帳號管理** | 帳號之申請、建立、修改、啟用、停用及刪除流程；逾期或閒置帳號禁用 |
| **最小權限** | 角色制存取，僅授權必要資源 |
| **遠端存取** | HTTPS 加密；僅允許已預先定義的存取控制點 |
| **記錄事件** | 日誌至少保留 6 個月；記錄管理者執行的所有功能 |
| **日誌內容** | 包含事件類型、發生時間、來源 IP、使用者身分 |
| **時戳校時** | 系統內部時鐘需與基準時間源同步（NTP） |
| **資料備份** | 每 2 小時系統自動備份；8 小時內可還原 |
| **身分驗證** | 禁止共用帳號；密碼需強制複雜度；登入失敗 5 次鎖定 15 分鐘；密碼變更不可與前 3 次相同 |
| **鑑別保護** | 密碼不以明文傳輸；錯誤訊息不洩漏系統資訊 |
| **輸入檢查** | 使用者輸入合法性檢查必須在伺服器端 |
| **漏洞修復** | 定期更新；漏洞測試 |
| **不得使用** | 大陸廠牌資通訊產品 |

---

## 10. 開發注意事項

1. **CORS**：後端需允許 Nuxt server 的請求來源。在開發環境需允許 `http://localhost:3000` 和 `http://localhost:3001`。
2. **時區**：所有時間戳記皆使用 ISO 8601 含時區（`+08:00`），不要使用 UTC 字串。
3. **檔案 ID**：上傳後回傳的 `fileId` 必須是穩定的字串，前端會儲存於資料庫。
4. **驗證錯誤**：請使用 422 狀態碼，並在 `errors` 物件中以欄位名為 key 回傳錯誤訊息陣列。
5. **草稿狀態**：申請案在 `draft` 狀態時應寬鬆驗證，僅在 `submit` 時做完整驗證。
6. **簽名圖片**：可選擇接受 base64 dataURL 或要求前端先呼叫 `/upload` 取得 fileId。建議統一用 `/signature` 端點處理。
7. **稽核日誌**：所有寫入操作（POST/PUT/DELETE）後端自動記錄；前端僅記錄頁面瀏覽和敏感操作。

---

## 附錄 A：完整 Endpoint 清單

### Auth
- `POST /auth/login`
- `POST /auth/logout`
- `GET /auth/session`

### Applications
- `GET /applications`
- `POST /applications`
- `GET /applications/{id}`
- `PUT /applications/{id}`
- `POST /applications/{id}/auto-save`
- `POST /applications/{id}/submit`
- `POST /applications/{id}/copy`

### Admin - Venue Ops
- `GET /admin/venue-ops/today`
- `GET /admin/venue-ops/activities`
- `GET /admin/venue-ops/activities/{activityId}`
- `GET /admin/venue-ops/{activityId}/{section}`
- `POST /admin/venue-ops/{activityId}/{section}`
- `GET|POST /admin/venue-ops/schedule`

### Admin - Security
- `GET /admin/security/handover-schedule`
- `GET /admin/security/personnel`
- `POST /admin/security/personnel/door-confirm`

### Admin - Electrical
- `GET /admin/electrical/venue-usage-confirmation`
- `GET|POST /admin/electrical/pond`
- `GET|POST /admin/electrical/power-usage`

### Admin - Business
- `GET /admin/business/activities/{application}/door-access`
- `GET|POST /admin/business/advertising`
- `GET /admin/business/venue-utilization`
- `POST /admin/business/verify`
- `DELETE /admin/activity-units/{application}`

### Admin - Case Closure
- `GET /admin/operations/case-closure`
- `GET /admin/operations/case-closure/{activityId}`
- `POST /admin/operations/case-closure/{activityId}`
- `POST /admin/operations/case-closure/{activityId}/approve`

### Admin - Activity Anomalies
- `GET|POST /admin/activities/{activityId}/anomalies`
- `POST /admin/activities/{activityId}/anomalies/{anomalyId}/comments`

### Admin - Others
- `GET /admin/daily`
- `GET|POST /admin/visitor-count`

### Common
- `POST /upload`
- `POST /signature`
- `POST /email/send`
- `GET /export/{type}`
- `POST /audit/log`

---

**文件版本**: 1.1
**最後更新**: 2026-05-27
**對應前端版本**: VMS v0.1
