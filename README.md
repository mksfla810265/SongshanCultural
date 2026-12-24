# 松山文創園區場地管理系統 (VMS)

npm workspaces monorepo，正式環境跑三個 process。

```
apps/
  web/        Nuxt 頁面（含 /api/** 轉發到 API，供開發與 SSR 使用）
  api/        API（獨立 Nitro）。尚未改寫的路由仍轉送 Laravel 後端
  scheduler/  排程（單一實例），Node 直接執行 TypeScript
packages/
  shared/     前後端共用：常數、zod schema、型別、無框架的工具函式（#shared）
  core/       API 與排程共用：資料庫（Drizzle + mysql2）、Azure Blob、MySQL 鎖
```

## 環境需求

- Node.js >= 22.18（排程與 `packages/core` 直接以 Node 執行 `.ts`，不經編譯）
- MySQL / MariaDB
- 改寫完成前：Laravel 後端（`VMS-API`）在 `http://127.0.0.1:8000`

## 開發

```bash
npm install
# 各 app 複製自己的設定檔
cp apps/web/.env.example apps/web/.env
cp apps/api/.env.example apps/api/.env
cp apps/scheduler/.env.example apps/scheduler/.env
cp packages/core/.env.example packages/core/.env   # db:* 指令與 core 測試用
# apps/api/.env 的 NITRO_LARAVEL_JWT_SECRET 填入 VMS-API/.env 的 JWT_SECRET

npm run blob:dev                        # 本機 Azurite（另開終端機，上傳檔案需要）
npm run blob:init -w @vms/core          # 第一次：建立 Blob 容器
npm run db:migrate -w @vms/core         # 套用 migration（見「資料庫 schema」）
npm run db:seed -w @vms/core            # 第一次：管理員帳號、場地設備與電源資料
npm run dev                             # web :3000、api :3001、scheduler，一起啟動
```

瀏覽器只連 `http://localhost:3000`，`/api/**` 由 web 轉發到 API。

## 登入與檔案

- **登入**：由 API 處理（`/api/auth/*`）。session 存在 `user_sessions`，cookie `vms-session` 只放隨機 token，資料庫只存它的 SHA-256。登出、停用帳號、修改密碼（會登出該帳號其他 session）都會立即生效。密碼雜湊與 Laravel 相容（bcrypt `$2y$`）。
- **尚未改寫的路由**：API 轉送給 Laravel 時，每次以 `NITRO_LARAVEL_JWT_SECRET` 簽一張 5 分鐘的 JWT，Laravel 照常驗證使用者與權限。Laravel 移除後這段一併刪除。
- **檔案**：上傳以串流寫入 Azure Blob 的 `attachments` 容器（私有），中繼資料在 `uploaded_files`。瀏覽器只能經由 `/api/files/{id}/view`、`/download` 取得內容，API 會檢查權限並設定安全標頭。檔案內容被清除時設定 `uploaded_files.purged_at`，Laravel 也改以此欄位判斷附件是否已清除。
- **既有 Laravel 檔案**：`npm run files:import -w @vms/core -- <VMS-API/storage/app/public> [--dry-run]` 把本機檔案上傳到 Blob。兩邊都找不到的檔案會標記為已清除。重複執行是安全的。

## 測試

```bash
npm test
```

`packages/core` 的資料庫與 Blob 測試需要設定 `DB_*` 與 `AZURE_STORAGE_CONNECTION_STRING`（見 `packages/core/.env.example`），未設定時會略過。

## 正式環境

```bash
npm ci
npm run build
pm2 start process.server.json
```

| process | port | 模式 |
|---|---|---|
| vms-web | 11000 | cluster |
| vms-api | 11001 | cluster |
| vms-scheduler | – | fork，固定 1 個 |

- 每個 app 的 `.env` 放在各自資料夾（`apps/*/.env`），由 pm2 以 `--env-file-if-exists` 載入。
- 反向代理（IIS / nginx）在同一個網域下：`/api/*` → `127.0.0.1:11001`，其餘 → `127.0.0.1:11000`。沒有拆分時 web 也會把 `/api` 轉給 API，功能相同，只是多一層轉送。
- 執行時設定：web 用 `NUXT_*`（例如 `NUXT_API_ORIGIN`），API 用 `NITRO_*`（例如 `NITRO_API_BASE_URL`）。

## 資料庫 schema

Schema 定義在 `packages/core/src/db/schema.ts`，依 Laravel migrations 手寫，並已和 Laravel 建出的資料庫逐欄比對過（欄位、索引、外鍵、CHECK 全部相同）。索引與外鍵名稱沿用 Laravel 的命名，既有資料庫可以直接使用。

**資料庫需求**

- MariaDB 10.10 以上（需要 `explicit_defaults_for_timestamp = ON`，10.10 起為預設值）
- 資料庫預設 collation 為 `utf8mb4_unicode_ci`：
  `CREATE DATABASE vms CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`

指令讀 `packages/core/.env` 的 `DB_*`（`cp packages/core/.env.example packages/core/.env`）：

| 指令 | 用途 |
|---|---|
| `npm run db:migrate -w @vms/core` | 套用 `packages/core/drizzle/` 裡尚未套用的 migration（空資料庫會從 baseline 建起） |
| `npm run db:generate -w @vms/core -- --name <名稱>` | 改完 `schema.ts` 後產生 migration SQL，檢查後連同 `drizzle/` 一起 commit |
| `npm run db:baseline -w @vms/core` | Laravel 已建好的資料庫：先執行一次，把 baseline 標記為已套用，之後才能 `db:migrate` |
| `npm run db:compare -w @vms/core -- <A> <B>` | 比較同一台伺服器上兩個資料庫的結構，有差異時列出並回傳 1 |
| `npm run db:seed -w @vms/core [-- <名稱>...]` | 寫入基本資料（同 `php artisan db:seed`，見下方「Seeder」） |
| `npm run blob:init -w @vms/core` | 建立 Blob 容器（已存在的會略過） |
| `npm run files:import -w @vms/core -- <路徑>` | 把 Laravel 本機的上傳檔案搬到 Blob（見「登入與檔案」） |

**Seeder**（`packages/core/seeds/`，由 Laravel 的 seeders 搬來；`-- --list` 列出全部）

| 名稱 | 內容 | 重複執行 |
|---|---|---|
| `users`（預設） | 系統管理員 `admin` / `31841680` | 帳號已存在就略過，不會重設密碼 |
| `venue-equipment`（預設） | 場地設備清單 `venue_equipment_items` | 清空後重寫，id 從 1 開始所以不變 |
| `venue-power-supplies`（預設） | 場地電源規格 `venue_power_supplies` | 清空後重寫 |
| `business-verify` | 業務審核測試資料：5 個已核准申請（申請者密碼 `8080`）與一份附件 PDF，需要 Blob | 每次多 5 個申請者 |

不指定名稱時執行標「預設」的三個。測試資料只在本機用：`npm run db:seed -w @vms/core -- business-verify`。

**規則**

- Laravel 的 migrations 從此凍結，schema 變更只改 `schema.ts`。改寫期間 Laravel 仍在讀寫同一個資料庫，所以在對應模組搬完之前，不要刪除或改名 Laravel 還在用的欄位；新增欄位沒有影響。
- `drizzle-kit pull` / `push` 不支援 MariaDB（會讀錯主鍵、預設值與 unsigned），不要執行。
- 時間欄位存台北時間（和 Laravel 相同），讀出為 `Date`；`decimal` 讀出為字串；JSON 欄位讀出為已解析的值。
