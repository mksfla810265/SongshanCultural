# 佈署

在開發機（Windows 用 Git Bash）執行 `deploy.sh`：build、資料庫 migration 都在開發機跑，正式機只接收檔案、重開 pm2。
每一步在做什麼、為什麼，寫在 `deploy.sh` 檔頭。

```bash
cp .env.deploy.example .env.deploy   # 第一次：填正式機的 host 與目錄
./deploy.sh --check                  # 只檢查（正式機、.env、資料庫，列出還沒跑的 migration），不 build、不改任何東西
./deploy.sh                          # 佈署
./deploy.sh --pull                   # 先 git pull 再佈署；沒加 --pull 會先問要不要 pull（預設 N）
```

佈署的是目前目錄的程式碼，包含還沒 commit 的修改（版本名稱會帶 `-dirty`）。

## 架構

```
            ┌─ /api/**  ─→ vms-api        127.0.0.1:11001   cluster
nginx ──────┤
            └─ 其他     ─→ vms-web        127.0.0.1:11000   cluster
                           vms-scheduler  （沒有 port）      fork，固定 1 個
```

三個 process 屬於同一個版本，一起切換、一起回滾。正式機的目錄：

```
/srv/vms/
  .env                        api 與排程的設定（web 不讀它）
  process-server.json         pm2 設定，deploy.sh 產生，不要手改
  current -> releases/<版本>
  releases/<時間>-<commit>/    web/、api/、scheduler/
  logs/
```

## 正式機第一次設定

正式機是 Linux（以下以 Ubuntu 24.04 為例）。

1. **套件**：Node（版本要符合 `package.json` 的 `engines`）、`npm install -g pm2`、`apt install mariadb-client`（備份用的 `mariadb-dump`）。
   Node 用 nvm 裝的話，在 `.env.deploy` 設 `DEPLOY_REMOTE_INIT='source ~/.nvm/nvm.sh'`。
2. **資料庫**：MariaDB 10.10 以上。建立空的資料庫與帳號，字元集一定要指定：

   ```sql
   CREATE DATABASE vms CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   CREATE USER vms@'127.0.0.1' IDENTIFIED BY '<密碼>';
   CREATE USER vms@'localhost' IDENTIFIED BY '<密碼>';
   GRANT ALL ON vms.* TO vms@'127.0.0.1';
   GRANT ALL ON vms.* TO vms@'localhost';
   ```

   資料表由第一次佈署的 migration 建立。
3. **Blob**：VM 開啟 Managed Identity，並在儲存體帳戶上給它「Storage Blob Data Contributor」角色。
   容器由佈署自動建立；連不到 Blob 時佈署會停在切換之前。
4. **ssh 帳號與目錄**：開發機要能用 key 免密碼登入，先手動 `ssh user@host` 一次收下 host key。這個帳號就是跑 pm2 的帳號，不需要 root：
   `sudo mkdir -p /srv/vms && sudo chown <帳號> /srv/vms`
5. **`.env`**：放在正式機的 `/srv/vms/.env`；或放在開發機（例如 `.env.production`，不進版控），由 `.env.deploy` 的 `DEPLOY_ENV_FILE` 指定，每次佈署上傳。

   ```ini
   DB_HOST=127.0.0.1
   DB_PORT=3306
   DB_DATABASE=vms
   DB_USERNAME=vms
   # 有 # 或空白時用引號包起來
   DB_PASSWORD='<密碼>'
   AZURE_STORAGE_ACCOUNT_URL=https://<儲存體帳戶>.blob.core.windows.net
   # 使用者指派的 Managed Identity 才需要
   # AZURE_CLIENT_ID=
   # 登入設定要改預設值時，見 apps/api/.env.example 的 NITRO_AUTH_*
   ```
6. `./deploy.sh --check` 通過後 `./deploy.sh`。
7. **基本資料**：在正式機執行一次，建立管理員帳號、場地設備與電源資料。預設密碼寫在程式碼裡，登入後立刻修改。

   ```bash
   cd /srv/vms && node --env-file=.env current/scheduler/db-seed.mjs
   ```
8. **開機自動啟動**（`pm2 startup`）：每次佈署都會檢查並自動設定。ssh 帳號不是 root、也不能免密碼 sudo 時，佈署會停在第 1 步並印出一行指令，用有 sudo 的帳號在正式機上跑一次，再重新佈署（`--check` 只提醒，不會改）。同時會把 systemd 的關機等待時間設成 300 秒：預設 90 秒內 app 沒停完的話，pm2 會把剩下的清單寫回存檔，重開後其他 app 就不見了。
   log 會一直變大，建議一併 `pm2 install pm2-logrotate`。

## nginx

一定要走 HTTPS：登入的 cookie 帶 `Secure`，用 `http://` 會登不進去。

```nginx
server {
    listen 443 ssl;
    server_name vms.example.com;
    # ssl_certificate / ssl_certificate_key …

    proxy_http_version 1.1;
    proxy_set_header Connection "";
    proxy_set_header Host $host;
    # API 取 X-Forwarded-For 的最後一個當來源 IP（登入限制、稽核紀錄），由這裡附加
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    proxy_set_header X-Forwarded-Proto $scheme;

    location /api/ {
        proxy_pass http://127.0.0.1:11001;
        # 單檔上限 25 MB，由 API 檢查並回覆訊息；nginx 要比它寬，預設只有 1 MB
        client_max_body_size 30m;
    }

    location / {
        proxy_pass http://127.0.0.1:11000;
    }
}
```

11000、11001 只給 nginx 連，防火牆不要對外開。

## 日常

以下在正式機的指令都先 `cd /srv/vms`。

| 要做的事 | 怎麼做 |
|---|---|
| 改 `.env` | 改完 `pm2 reload vms-api vms-scheduler`。有設 `DEPLOY_ENV_FILE` 的話改開發機那份再佈署，直接改正式機的會被蓋掉 |
| 改 port、worker 數、記憶體上限 | 改 `.env.deploy` 再佈署。會重新註冊 pm2，中斷幾秒；其他佈署不中斷 |
| 看 log | `pm2 logs vms-api`，或 `logs/<名稱>.{out,err}.log` |
| 立即執行一個排程工作 | `node --env-file=.env current/scheduler/run-job.mjs <工作名稱>`（`--list` 列出全部） |
| 手動回滾 | `ln -sfn releases/<舊版本> current && pm2 reload vms-web vms-api vms-scheduler` |

新版本沒通過檢查（web 的 `/login`、api 的 `/healthz`、排程持續執行）時，`deploy.sh` 會自動切回上一版，連同 `.env` 與 pm2 設定。

## 資料表變更

migration 在 build 成功之後、切換之前套用；失敗就停下，正式機繼續跑舊版本。回滾不會還原資料庫，而且套用後到切換完成之間是舊版本在用新的資料表，
所以**只加欄位（nullable 或有預設值）、加表**；要刪、改名欄位就分兩次上線。

預設經 ssh 通道從正式機連資料庫（`DB_MIGRATE=tunnel`），其他方式見 `.env.deploy.example`。
