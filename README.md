# 松山文創園區場地管理系統 (VMS)

npm workspaces monorepo，正式環境跑三個 process。

```
apps/
  web/        Nuxt 頁面（含 /api/** 轉發到 API，供開發與 SSR 使用）
  api/        API（獨立 Nitro）。api/ 是薄的路由檔，邏輯在 services/，共用工具在 utils/
  scheduler/  排程（單一實例）
packages/
  shared/     前後端共用：常數、zod schema、型別、無框架的工具函式（#shared）
  core/       API 與排程共用：資料庫（Drizzle + mysql2）、Azure Blob、MySQL 鎖
```

## 環境需求

- Node.js >= 22.18（開發時排程與 `packages/core` 直接以 Node 執行 `.ts`；佈署時排程會打包成 JS）
- MySQL / MariaDB

## 開發

```bash
npm install
# 各 app 複製自己的設定檔
cp apps/web/.env.example apps/web/.env
cp apps/api/.env.example apps/api/.env
cp apps/scheduler/.env.example apps/scheduler/.env
cp packages/core/.env.example packages/core/.env   # db:* 指令與 core 測試用

npm run blob:dev                        # 本機 Azurite（另開終端機，上傳檔案需要）
npm run blob:init -w @vms/core          # 第一次：建立 Blob 容器
npm run db:migrate -w @vms/core         # 套用 migration（見「資料庫 schema」）
npm run db:seed -w @vms/core            # 第一次：管理員帳號、場地設備與電源資料
npm run dev                             # web :3000、api :3001、scheduler，一起啟動
```

瀏覽器只連 `http://localhost:3000`，`/api/**` 由 web 轉發到 API。

## 登入與檔案

- **登入**：由 API 處理（`/api/auth/*`）。session 存在 `user_sessions`，cookie `vms-session` 只放隨機 token，資料庫只存它的 SHA-256。登出、停用帳號、修改密碼（會登出該帳號其他 session）都會立即生效。密碼雜湊為 bcrypt（`$2y$`）。
- **檔案**：上傳以串流寫入 Azure Blob 的 `attachments` 容器（私有），中繼資料在 `uploaded_files`。瀏覽器只能經由 `/api/files/{id}/view`、`/download` 取得內容，API 會檢查權限並設定安全標頭。檔案內容被清除時設定 `uploaded_files.purged_at`，紀錄上仍看得到檔名。
- **手寫簽名**：PNG 圖片放在私有的 `signatures` 容器。MySQL 的 `signatures` 表記錄路徑、用途、案件及操作帳號。大美規設備維持原本逐台簽署的方式，其他表單在原簽名欄位存 `sig_form_…` 識別碼。API 依案件與簽名欄位讀取圖片，回傳原有的 PNG Data URL 格式。資料庫備份不含圖片，請另外備份 Blob 容器。

### 搬移既有表單簽名

先部署支援讀取識別碼的 API，確認 `packages/core/.env` 與 API 指向相同的資料庫和 Blob 帳戶，且已建立 `signatures` 容器。

```bash
npm run signatures:backfill -w @vms/core            # 唯讀盤點
npm run signatures:backfill -w @vms/core -- --apply # 搬移內嵌 PNG
```

工具逐筆鎖定原紀錄，上傳並讀回比對後才更新簽名欄位。重跑會略過已搬移的圖片。統計以欄位計算，同一筆紀錄中同一簽署人重複儲存的相同圖片只上傳一次。搬移後再盤點一次，確認 `embedded`、`unexpected` 和 `failedRows` 都是 0。無法辨識的舊值會保留在原欄位。

## API 的寫入規則

- 修改案件內容一律經過 `changeCase()`（`services/caseWrites.ts`）；場務與維運的現場紀錄用包了權限檢查的 `changeScopedCase()`（`services/caseAccess.ts`）。它在鎖住該申請案的交易裡執行，並處理三件事：案件不存在回 404、結案審核中或已結案回 423、引用的附件已清除回 422。
- 交易內的查詢都要用傳入的 `tx`，不要用 `getDb()`，否則讀不到交易內的變更，也會多佔一條連線。
- 需要跨案件互斥的動作（場地安排、違規單編號）用 `withLock()`（`utils/lock.ts`），而且要在交易開始前取得鎖。

## 排程工作

程式在 `apps/scheduler/src/jobs/`，時間都是台北時間：

| 工作 | 時間 | 內容 |
|---|---|---|
| `backup-database` | 每 2 小時 | 資料庫備份到 Blob 的 `backups` 容器：`<資料庫>/<YYYYMMDD_HHMMSS>.sql.gz`，保留最新 14 份（28 小時），更早的每天留最後一份、保存 30 天 |
| `purge-attachments` | 03:15 | 刪除超過保存期限（2 年）的檔案：結案案件的附件從結案日起算、場務交接的照片從交接項目建立日起算、沒有任何紀錄引用的檔案從發現當天起算。還有其他未到期的紀錄在使用時不刪 |
| `delete-stray-blobs` | 03:45 | 刪除資料庫沒有紀錄的 Blob（上傳中斷、刪除失敗）；有紀錄但 Blob 不見的只寫進 log。沒有紀錄的 Blob 過多時整批不刪並報錯，避免接錯資料庫 |
| `purge-audit-logs` | 04:10 | 刪除超過 6 個月的稽核紀錄；結案歷程（`case-closure.*`）永久保留 |
| `purge-expired-sessions` | 04:30 | 刪除過期的登入 session |

- `npm run job -- <工作名稱>` 立即執行一次，`npm run job -- --list` 列出下次執行時間。執行失敗會寫進 log，下次排程再試。
- 備份需要 `mariadb-dump`。不在 PATH 時，在 `apps/scheduler/.env` 以 `MYSQLDUMP_PATH` 指定完整路徑。
- 還原：從 `backups` 容器下載後執行 `gunzip -c <檔案>.sql.gz | mariadb -u <帳號> -p <資料庫>`。
- 新增存放檔案編號的欄位時，欄位名稱以 `_file_id` 或 `_file_ids` 結尾，並把資料表加進 `packages/core/src/fileReferences.ts`，否則檔案會被當成沒有人使用而刪除（有測試檢查）。

## 測試

```bash
npm test
```

`packages/core` 與 `apps/scheduler` 的資料庫與 Blob 測試需要設定 `DB_*` 與 `AZURE_STORAGE_CONNECTION_STRING`（見各自的 `.env.example`），未設定時會略過。排程的測試會在同一台伺服器另建 `vms_test_*` 資料庫與容器，結束後刪除，不會動到開發資料；備份測試另需 `MYSQLDUMP_PATH`。

## 正式環境

在開發機 build，正式機只接收檔案、重開 pm2（第一次設定、nginx、回滾見 [docs/deploy.md](docs/deploy.md)）：

```bash
cp .env.deploy.example .env.deploy   # 第一次：填正式機的資訊
./deploy.sh --check                  # 只檢查，不改任何東西
./deploy.sh
./deploy.sh --pull                   # 先 git pull 再佈署；沒加 --pull 會先問要不要 pull（預設 N）
```

| process | port | 模式 |
|---|---|---|
| vms-web | 11000 | cluster |
| vms-api | 11001 | cluster |
| vms-scheduler | – | fork，固定 1 個 |

- api 與排程共用正式機上的一份 `.env`；web 只需要 API 的位址，由 `deploy.sh` 產生的 pm2 設定提供。
- `process.server.json` 是在同一台機器上 build 完直接跑用的（讀各 app 資料夾的 `.env`），`deploy.sh` 不會用到它。
- 反向代理（IIS / nginx）在同一個網域下：`/api/*` → `127.0.0.1:11001`，其餘 → `127.0.0.1:11000`。沒有拆分時 web 也會把 `/api` 轉給 API，功能相同，只是多一層轉送。
- 執行時設定：web 用 `NUXT_*`（例如 `NUXT_API_ORIGIN`），API 用 `NITRO_*`（例如 `NITRO_AUTH_SESSION_TTL_MINUTES`）。

## 資料庫 schema

Schema 定義在 `packages/core/src/db/schema.ts`。索引與外鍵名稱沿用 Laravel 的命名，因為既有資料庫是這樣建的。

**資料庫需求**

- MariaDB 10.10 以上（需要 `explicit_defaults_for_timestamp = ON`，10.10 起為預設值）
- 資料庫預設 collation 為 `utf8mb4_unicode_ci`：
  `CREATE DATABASE vms CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;`

指令讀 `packages/core/.env` 的 `DB_*`（`cp packages/core/.env.example packages/core/.env`）：

| 指令 | 用途 |
|---|---|
| `npm run db:migrate -w @vms/core` | 套用 `packages/core/drizzle/` 裡尚未套用的 migration（空資料庫會從 baseline 建起） |
| `npm run db:pending -w @vms/core` | 列出尚未套用的 migration，不執行 |
| `npm run db:generate -w @vms/core -- --name <名稱>` | 改完 `schema.ts` 後產生 migration SQL，檢查後連同 `drizzle/` 一起 commit |
| `npm run db:compare -w @vms/core -- <A> <B>` | 比較同一台伺服器上兩個資料庫的結構，有差異時列出並回傳 1 |
| `npm run db:seed -w @vms/core [-- <名稱>...]` | 寫入基本資料（見下方「Seeder」） |
| `npm run blob:init -w @vms/core` | 建立 Blob 容器（已存在的會略過） |

**Seeder**（`packages/core/seeds/`；`-- --list` 列出全部）

| 名稱 | 內容 | 重複執行 |
|---|---|---|
| `users`（預設） | 系統管理員 `admin` / `31841680` | 帳號已存在就略過，不會重設密碼 |
| `venue-equipment`（預設） | 場地設備清單 `venue_equipment_items` | 清空後重寫，id 從 1 開始所以不變 |
| `venue-power-supplies`（預設） | 場地電源規格 `venue_power_supplies` | 清空後重寫 |
| `business-verify` | 業務審核測試資料：5 個已核准申請（申請者密碼 `8080`）與一份附件 PDF，需要 Blob | 每次多 5 個申請者 |

不指定名稱時執行標「預設」的三個。測試資料只在本機用：`npm run db:seed -w @vms/core -- business-verify`。

**規則**

- schema 變更只改 `schema.ts`，再用 `db:generate` 產生 migration。
- `drizzle-kit pull` / `push` 不支援 MariaDB（會讀錯主鍵、預設值與 unsigned），不要執行。
- 時間欄位存台北時間，讀出為 `Date`；`decimal` 讀出為字串；JSON 欄位讀出為已解析的值。

## 從 Laravel 版（VMS-API）轉換

系統已不使用 Laravel。以前由 Laravel 建立的資料庫轉換一次即可，重複執行也是安全的：

```bash
npm run db:baseline -w @vms/core        # 把既有的資料表標記為已套用 baseline
npm run db:migrate -w @vms/core         # 套用之後的 migration
npm run files:import -w @vms/core -- <VMS-API/storage/app/public> [--dry-run]   # 上傳檔案與簽名圖片搬到 Blob
```

`files:import` 在 Blob 和本機都找不到的上傳檔案會標記為已清除，所以路徑要指對，建議先用 `--dry-run` 看結果。所有資料庫都轉換完後，`packages/core/scripts/` 的 `mark-baseline.ts` 與 `import-laravel-files.ts` 可以刪除。
