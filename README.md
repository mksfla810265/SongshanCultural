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

npm run dev        # web :3000、api :3001、scheduler，一起啟動
npm run blob:dev   # 需要 Blob 時：本機 Azurite（另開終端機）
```

瀏覽器只連 `http://localhost:3000`，`/api/**` 由 web 轉發到 API。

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

`drizzle-kit pull` / `push` 不支援 MariaDB（會讀錯主鍵、預設值與 unsigned），不要對 MariaDB 執行。
