#!/usr/bin/env bash
# =============================================================================
# VMS 佈署：在開發機（Windows 用 Git Bash）build 三個 process，跑資料庫 migration，把產出傳到正式機，
# 再用 pm2 起／重載。正式機只接收檔案和重開 pm2，不用 git clone、npm install 或 build。
#
#   cp .env.deploy.example .env.deploy     # 第一次：填正式機的資訊（.env.deploy 不進版控）
#   ./deploy.sh --check                    # 只檢查正式機、.env 與資料庫（列出還沒跑的 migration），不 build、不改任何東西
#   ./deploy.sh                            # 佈署
#   ./deploy.sh --pull                     # 先 git pull 再佈署（可以跟其他參數一起用）
#   ./deploy.sh -c .env.deploy.test        # 指定別的設定檔（多台目標就各一份）
#
# 佈署的是這個目錄「目前的程式碼」（含還沒 commit 的修改）。要先更新就加 --pull；沒加的話會問要不要 git pull（預設 N）。
# 正式機第一次要準備的東西、nginx 設定、回滾，見 docs/deploy.md。
#
# 正式機需要：Linux、Node（版本符合 package.json 的 engines）、pm2、curl、tar，以及備份用的 mariadb-dump。
# web 與 api 的 .output 已經包含執行時用到的套件；排程由 apps/scheduler/build.mjs 打包成單純的 JS。都沒有原生模組，
# 所以可以在 Windows 上 build。
# pm2 開機自動啟動（systemd 服務 pm2-<使用者>）由第 1 步檢查並自動設定：ssh 的帳號要是 root，或能免密碼 sudo；
# 都不行的話第 1 步會停下來，印出要在正式機上手動跑一次的指令。--check 只提醒，不會改。
#
# 正式機上的 DEPLOY_PATH：
#   .env                        api 與排程執行時的設定（資料庫、Blob）；DEPLOY_ENV_FILE 有設就由本腳本上傳
#   process-server.json         pm2 設定，本腳本每次產生；不要手改（會被蓋掉），要調整請改 .env.deploy
#   current -> releases/<版本>   pm2 跑的是 current/{web,api}/server/index.mjs 與 current/scheduler/index.mjs
#   releases/<時間>-<commit>/    每次佈署一份，保留最近 KEEP_RELEASES 份
#   logs/<pm2 名稱>.{out,err}.log
#
# 流程（任何一步失敗就停；第 4 步之前失敗的話，正式機和資料庫完全沒被動到；第 5 步切換之前失敗的話，正式機上跑的版本沒被動到）：
#   1. 檢查 .env、正式機的工具、port 與 pm2 開機自動啟動、資料庫連得上、列出還沒跑的 migration——還沒 build 就先擋
#   2. package-lock.json 有變才 npm ci
#   3. web、api、scheduler 同時 build，全部成功才打包
#   4. 資料庫 migration（packages/core/drizzle/，只套用還沒跑過的；連線方式見 .env.deploy.example 的 DB_MIGRATE）
#   5. 上傳 → 確認連得到 Blob → 切 current → pm2 reload → 確認三個 process 跑的都是新版本；
#      沒通過就自動切回上一版（連同 .env 與 pm2 設定）。最後清掉舊版本
#
# 資料庫 migration 不會跟著回滾，而且第 4 步到切換完成之間是舊版本在用新的資料表：
# migration 只加欄位、加表；要刪改欄位就分兩次上線。
# =============================================================================
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

die() {
    echo "ERROR: $*" >&2
    exit 1
}

warn() {
    echo "WARNING: $*" >&2
}

usage() {
    cat <<'EOF'
Usage: ./deploy.sh [-c <config>] [--check] [--pull]
  -c, --config <file>  deploy config (default: .env.deploy)
  --pull               run git pull first (without it you are asked; default: no)
  --check              only check the target, its .env and the database (lists pending migrations);
                       no build, nothing changed on the target or in the database
EOF
}

# ===== 參數與設定 =====
ARGS=("$@")
CONFIG_FILE=.env.deploy
CHECK_ONLY=false
GIT_PULL=false
while (($# > 0)); do
    case "$1" in
        -c | --config)
            (($# >= 2)) || die "$1 needs a file name"
            CONFIG_FILE="$2"
            shift 2
            ;;
        --check)
            CHECK_ONLY=true
            shift
            ;;
        --pull)
            GIT_PULL=true
            shift
            ;;
        -h | --help)
            usage
            exit 0
            ;;
        *) die "unknown argument '$1' (see ./deploy.sh --help)" ;;
    esac
done

# ===== git pull =====
# 有 --pull 就直接執行，沒有就問（預設 N）；沒有終端機可以問的時候（cron、CI）當作 N。
#   - 放在讀設定檔之前：後面的檢查都用更新後的程式碼
#   - --ff-only：跟遠端分岔、或會蓋掉還沒 commit 的修改時 git 會拒絕，腳本就停下來，不會拿舊的程式碼去佈署
#   - 另一個佈署正在跑時不 pull：它 build 到一半，原始碼會被換掉
#   - pull 完用新的 deploy.sh 從頭跑：bash 是邊讀邊跑，這支腳本自己可能剛被換掉。DEPLOY_PULLED 讓它不再問、不再 pull
if [[ -n "${DEPLOY_PULLED:-}" ]]; then
    unset DEPLOY_PULLED
else
    if ! $GIT_PULL && [[ -t 0 ]]; then
        read -r -p "Run git pull first? [y/N] " answer || answer=""
        if [[ "$answer" =~ ^[Yy]([Ee][Ss])?$ ]]; then
            GIT_PULL=true
        fi
    fi
    if $GIT_PULL; then
        other="$(cat "$SCRIPT_DIR/.deploy.lock/pid" 2>/dev/null || true)"
        if [[ -n "$other" ]] && kill -0 "$other" 2>/dev/null; then
            die "another deploy.sh (pid $other) is already running in $SCRIPT_DIR"
        fi
        echo "==> git pull"
        git pull --ff-only || die "git pull failed (see above); nothing was deployed"
        DEPLOY_PULLED=1 exec "$BASH" "$SCRIPT_DIR/deploy.sh" ${ARGS[@]+"${ARGS[@]}"}
    fi
fi

[[ -f "$CONFIG_FILE" ]] || die "config file '$CONFIG_FILE' not found (copy .env.deploy.example to .env.deploy and fill it in)"
# 設定檔就是 bash 變數。先去掉 \r：在 Windows 上編輯過的檔案也能讀。
# shellcheck source=/dev/null
source <(tr -d '\r' <"$CONFIG_FILE")

DEPLOY_HOST="${DEPLOY_HOST:-}"
DEPLOY_SSH_PORT="${DEPLOY_SSH_PORT:-22}"
DEPLOY_PATH="${DEPLOY_PATH:-}"
DEPLOY_REMOTE_INIT="${DEPLOY_REMOTE_INIT:-}"
DEPLOY_ENV_FILE="${DEPLOY_ENV_FILE:-}"
PM2_PREFIX="${PM2_PREFIX:-vms}"
LISTEN_HOST="${LISTEN_HOST:-127.0.0.1}"
WEB_PORT="${WEB_PORT:-11000}"
API_PORT="${API_PORT:-11001}"
WEB_INSTANCES="${WEB_INSTANCES:-1}"
API_INSTANCES="${API_INSTANCES:-1}"
NODE_MAX_OLD_SPACE_MB="${NODE_MAX_OLD_SPACE_MB:-1024}"
PM2_MAX_MEMORY="${PM2_MAX_MEMORY:-512M}"
DB_MIGRATE="${DB_MIGRATE:-tunnel}"
MIGRATE_ENV_FILE="${MIGRATE_ENV_FILE:-}"
HEALTH_TIMEOUT="${HEALTH_TIMEOUT:-60}"
KEEP_RELEASES="${KEEP_RELEASES:-5}"

[[ -n "$DEPLOY_HOST" ]] || die "DEPLOY_HOST is not set in $CONFIG_FILE"
# 名稱、路徑會直接放進 ssh 的指令和檔名裡；限制字元就不必處理引號跳脫
[[ "$DEPLOY_PATH" =~ ^/[A-Za-z0-9._/-]+$ ]] || die "DEPLOY_PATH must be an absolute path made of [A-Za-z0-9._/-] (got '$DEPLOY_PATH')"
[[ "$PM2_PREFIX" =~ ^[A-Za-z0-9._-]+$ ]] || die "PM2_PREFIX may only contain [A-Za-z0-9._-] (got '$PM2_PREFIX')"
[[ "$LISTEN_HOST" =~ ^[0-9.]+$ ]] || die "LISTEN_HOST must be an IPv4 address (got '$LISTEN_HOST')"
[[ "$PM2_MAX_MEMORY" =~ ^[0-9]+[KMG]?$ ]] || die "PM2_MAX_MEMORY must look like 512M (got '$PM2_MAX_MEMORY')"
for var in DEPLOY_SSH_PORT WEB_PORT API_PORT WEB_INSTANCES API_INSTANCES NODE_MAX_OLD_SPACE_MB HEALTH_TIMEOUT KEEP_RELEASES; do
    [[ "${!var}" =~ ^[0-9]+$ ]] || die "$var must be a number (got '${!var}')"
done
[[ "$WEB_PORT" != "$API_PORT" ]] || die "WEB_PORT and API_PORT must differ"
((KEEP_RELEASES >= 2)) || die "KEEP_RELEASES must be at least 2 (the previous release is kept for rollback)"
[[ "$DB_MIGRATE" =~ ^(direct|tunnel|off)$ ]] || die "DB_MIGRATE must be tunnel, direct or off (got '$DB_MIGRATE')"
[[ -z "$DEPLOY_ENV_FILE" || -f "$DEPLOY_ENV_FILE" ]] || die "DEPLOY_ENV_FILE '$DEPLOY_ENV_FILE' not found"
[[ -z "$MIGRATE_ENV_FILE" || -f "$MIGRATE_ENV_FILE" ]] || die "MIGRATE_ENV_FILE '$MIGRATE_ENV_FILE' not found"

for cmd in node npm git ssh tar; do
    command -v "$cmd" >/dev/null 2>&1 || die "'$cmd' is not installed on this machine"
done
tar --version | grep -q 'GNU tar' || die "GNU tar is needed (on Windows, run this script in Git Bash)"
[[ -d node_modules/semver ]] || die "node_modules is missing: run npm ci first"

COMMIT="$(git rev-parse --short HEAD 2>/dev/null || echo unknown)"
DIRTY=""
if [[ -n "$(git status --porcelain 2>/dev/null)" ]]; then
    DIRTY="-dirty"
fi
RELEASE="$(date +%Y%m%d-%H%M%S)-${COMMIT}${DIRTY}"

# ===== 鎖、暫存、清理 =====
# 同一個目錄同時只能有一個佈署：.output 是共用的，兩個同時 build 會互相蓋掉。
# Git Bash 沒有 flock，用 mkdir（不可分割的操作）當鎖；行程不在了的舊鎖直接接手
LOCK_DIR="$SCRIPT_DIR/.deploy.lock"
LOCKED=false
if ! $CHECK_ONLY; then
    if ! mkdir "$LOCK_DIR" 2>/dev/null; then
        other="$(cat "$LOCK_DIR/pid" 2>/dev/null || true)"
        if [[ -n "$other" ]] && kill -0 "$other" 2>/dev/null; then
            die "another deploy.sh (pid $other) is already running in $SCRIPT_DIR"
        fi
        warn "taking over a stale lock left by pid ${other:-?}"
        rm -rf "$LOCK_DIR"
        mkdir "$LOCK_DIR" || die "could not create $LOCK_DIR"
    fi
    LOCKED=true
    echo $$ >"$LOCK_DIR/pid"
fi

# 裡面會放正式機的 .env（含資料庫密碼），結束時刪除
TMP_DIR="$(mktemp -d)"
chmod 700 "$TMP_DIR"
# DB_MIGRATE=tunnel 時在背景開著的 ssh 通道
TUNNEL_PID=""

close_tunnel() {
    if [[ -n "$TUNNEL_PID" ]]; then
        kill "$TUNNEL_PID" 2>/dev/null || true
        wait "$TUNNEL_PID" 2>/dev/null || true
        TUNNEL_PID=""
    fi
}

cleanup() {
    close_tunnel
    rm -rf "$TMP_DIR"
    if $LOCKED; then
        rm -rf "$LOCK_DIR"
    fi
}
trap cleanup EXIT

# Windows 的 node 看不懂 /tmp/... 這種 Git Bash 路徑
native_path() {
    if command -v cygpath >/dev/null 2>&1; then
        cygpath -am "$1"
    else
        realpath "$1"
    fi
}

# ssh 選項沿用 ASP 系列的 deploy.sh：
#   - ConnectTimeout=10：連不上的機器 10 秒內失敗
#   - ServerAliveInterval=15 × ServerAliveCountMax=4：連線卡死 60 秒就斷，不會無限期掛著
#   - BatchMode=yes：要密碼、或第一次連線要確認 host key 時直接失敗，不會卡在看不到的提示。
#     正式機要能用 ssh key 登入；第一次佈署前先手動 ssh 一次，把 host key 收進 known_hosts。
SSH=(ssh -o ConnectTimeout=10 -o ServerAliveInterval=15 -o ServerAliveCountMax=4 -o BatchMode=yes -p "$DEPLOY_SSH_PORT")

# 在正式機跑一段 bash（腳本從 stdin 給）：remote_bash 變數=值 ... <<'REMOTE' … REMOTE
#   - 變數用 printf %q 帶過去，值裡有空白、引號、換行都安全
#   - 腳本整段包成函式才執行：bash -s 是邊讀邊跑，中間的指令若去讀 stdin 會把後面的腳本吃掉；
#     先整段 parse 完、執行時 stdin 接 /dev/null 就沒這個問題
#   - DEPLOY_REMOTE_INIT（例如載入 nvm）放最前面、在 set -u 之前
remote_bash() {
    {
        printf '%s\n' "$DEPLOY_REMOTE_INIT"
        printf 'set -euo pipefail\n'
        local kv
        for kv in "$@"; do
            printf '%s=%q\n' "${kv%%=*}" "${kv#*=}"
        done
        printf '__deploy_main() {\n'
        cat
        printf '\n}\n__deploy_main </dev/null\n'
    } | "${SSH[@]}" "$DEPLOY_HOST" bash -s
}

# ===== 1. 檢查 =====
echo "==> [1/5] Checking ${DEPLOY_HOST}:${DEPLOY_PATH}"
if [[ -n "$DIRTY" ]]; then
    warn "$SCRIPT_DIR has uncommitted changes; they will be deployed too (release ${RELEASE})"
fi

# 正式機執行時的 .env：DEPLOY_ENV_FILE 有設就是這台的檔案，沒設就讀正式機上現有的。
# 兩種都先放一份到 TMP_DIR，後面的檢查與 migration 都讀它
RUNTIME_ENV="$TMP_DIR/runtime.env"
if [[ -n "$DEPLOY_ENV_FILE" ]]; then
    ENV_LABEL="$DEPLOY_ENV_FILE"
    tr -d '\r' <"$DEPLOY_ENV_FILE" >"$RUNTIME_ENV"
else
    ENV_LABEL="${DEPLOY_HOST}:${DEPLOY_PATH}/.env"
    "${SSH[@]}" "$DEPLOY_HOST" "cat ${DEPLOY_PATH}/.env" >"$RUNTIME_ENV" ||
        die "could not read ${ENV_LABEL}. Put it there first (see docs/deploy.md), or set DEPLOY_ENV_FILE in ${CONFIG_FILE}"
fi

# 檢查 .env，並取出 migration 要連的位址（MIGRATE_ENV_FILE 的 DB_* 蓋過 .env 的）。
# 用 Node 的 parseEnv，跟執行時 node --env-file 的解析規則一致
ENV_FILES=("$(native_path "$RUNTIME_ENV")")
if [[ -n "$MIGRATE_ENV_FILE" ]]; then
    ENV_FILES+=("$(native_path "$MIGRATE_ENV_FILE")")
fi
ENV_INFO="$(ENV_LABEL="$ENV_LABEL" node -e '
    const fs = require("node:fs");
    const { parseEnv } = require("node:util");
    const [env, migrate = {}] = process.argv.slice(1).map((file) => parseEnv(fs.readFileSync(file, "utf8")));
    const errors = [];
    const empty = ["DB_HOST", "DB_DATABASE", "DB_USERNAME", "DB_PASSWORD"].filter((key) => !env[key]?.trim());
    if (empty.length) errors.push(`missing or empty: ${empty.join(" ")}`);
    if (!env.AZURE_STORAGE_ACCOUNT_URL?.trim() && !env.AZURE_STORAGE_CONNECTION_STRING?.trim()) {
        errors.push("set AZURE_STORAGE_ACCOUNT_URL (managed identity) or AZURE_STORAGE_CONNECTION_STRING");
    }
    if (env.AZURE_STORAGE_CONNECTION_STRING?.includes("UseDevelopmentStorage")) {
        errors.push("AZURE_STORAGE_CONNECTION_STRING is the local Azurite emulator");
    }
    const port = migrate.DB_PORT || env.DB_PORT || "3306";
    if (!/^\d+$/.test(port)) errors.push(`DB_PORT must be a number (got "${port}")`);
    for (const error of errors) console.error(`ERROR: ${process.env.ENV_LABEL}: ${error}`);
    if (errors.length) process.exit(1);
    const value = (name) => migrate[name] || env[name];
    console.log([value("DB_HOST"), port, value("DB_DATABASE"), migrate.DB_HOST ? 1 : 0, env.MYSQLDUMP_PATH?.trim() || "mariadb-dump"].join("\n"));
' "${ENV_FILES[@]}")" || die "fix the .env above, then run again"
{ read -r DB_TARGET_HOST; read -r DB_TARGET_PORT; read -r DB_TARGET_NAME; read -r DB_HOST_OVERRIDDEN; read -r DUMP_COMMAND; } <<<"$ENV_INFO"

# direct 是從這台連：正式機 .env 的 127.0.0.1 是正式機自己的資料庫，在這台會連到別的（甚至同名的）資料庫
if [[ "$DB_MIGRATE" == direct && "$DB_HOST_OVERRIDDEN" == 0 ]]; then
    case "$DB_TARGET_HOST" in
        localhost | 127.* | ::1 | 0.0.0.0)
            die "DB_HOST is ${DB_TARGET_HOST}, the target's own database, but DB_MIGRATE=direct connects from this machine: use DB_MIGRATE=tunnel, or set DB_HOST in MIGRATE_ENV_FILE"
            ;;
    esac
fi

PREFLIGHT="$(remote_bash CHECK_ONLY="$CHECK_ONLY" BASE="$DEPLOY_PATH" DUMP_COMMAND="$DUMP_COMMAND" \
    WEB="${PM2_PREFIX}-web:${WEB_PORT}" API="${PM2_PREFIX}-api:${API_PORT}" <<'REMOTE'
missing=""
for c in node pm2 curl tar; do
    command -v "$c" >/dev/null 2>&1 || missing+=" $c"
done
if [[ -n "$missing" ]]; then
    echo "ERROR: not found on the target (for a non-interactive ssh session):$missing" >&2
    echo "       Installed with nvm? Set DEPLOY_REMOTE_INIT='source ~/.nvm/nvm.sh' in the deploy config." >&2
    exit 1
fi
echo "__NODE__=$(node -p 'process.versions.node')"

# 目錄還沒有的話第一次佈署時建立：最近一層已存在的上層目錄要能寫
dir="$BASE"
while [[ ! -e "$dir" ]]; do
    dir="$(dirname "$dir")"
done
if [[ ! -d "$dir" || ! -w "$dir" ]]; then
    echo "ERROR: $(id -un) cannot write to $dir. On the target: sudo mkdir -p $BASE && sudo chown $(id -un) $BASE" >&2
    exit 1
fi

# pm2 裡已有的 app 名稱。jlist 前面可能先印 "[PM2] Spawning PM2 daemon…" 之類的訊息，逐行找 JSON 陣列
registered="$(pm2 jlist 2>/dev/null | node -e '
    for (const line of require("node:fs").readFileSync(0, "utf8").split("\n").reverse()) {
        try {
            const apps = JSON.parse(line);
            if (Array.isArray(apps)) { for (const app of apps) console.log(app.name); break; }
        } catch {}
    }' || true)"

# 第一次佈署（pm2 裡還沒有這個名稱）時 port 已經有人在用：起不來，先擋
for pair in "$WEB" "$API"; do
    if ! grep -qxF "${pair%%:*}" <<<"$registered" && (: </dev/tcp/127.0.0.1/"${pair##*:}") 2>/dev/null; then
        echo "ERROR: port ${pair##*:} is already in use by something that is not pm2 app ${pair%%:*}" >&2
        exit 1
    fi
done

if ! command -v "$DUMP_COMMAND" >/dev/null 2>&1; then
    echo "WARNING: $DUMP_COMMAND not found on the target: the scheduled database backup will fail." >&2
    echo "         Install the MariaDB client (Ubuntu: apt install mariadb-client), or set MYSQLDUMP_PATH in .env." >&2
fi

# >>> pm2-boot（各專案的 deploy.sh 這一段一字不差，到 <<< 為止；要改就全部一起改）
# pm2 開機自動啟動：pm2 save 只把清單存進 dump.pm2，開機時要靠 pm2 startup 建的 systemd 服務
# （pm2-<使用者>）去跑 pm2 resurrect。服務沒建，或裡面寫死的 pm2／Node 路徑已經不是現在這套
# （例如 nvm 升版後舊版被刪），VM 重開後程式都不會回來，所以每次佈署都檢查，不對就重新產生。
#   - pm2 startup 只寫 unit 檔再 systemctl enable，不會 start/stop，正在跑的程式不受影響。
#     不用 pm2 unstartup：它會先 systemctl stop，等於 pm2 kill。
#   - 非 root 帳號要能免密碼 sudo；不行就停下來，印出要在目標上手動跑一次的指令。
#   - 開機時恢復的是最後一次 pm2 save 的清單；切換新版本成功後本腳本會 pm2 save。
#   - 有 --check 的腳本會傳 CHECK_ONLY 進來：--check 不改正式機，只提醒。
#   - 關機等待時間（TimeoutStopSec）要比所有 app 的 kill_timeout 都長：關機時 systemd 跑 pm2 kill，app 停一個就從
#     清單少一個；超過 systemd 預設的 90 秒還有 app 沒停完，systemd 就對 pm2 送 SIGTERM，pm2 會把「當時剩下的清單」
#     寫回 dump.pm2，已經停掉的 app（包括同一個 pm2 底下別的專案）重開後就都不見了。pm2 startup 不會設這個值，
#     另外用 drop-in 檔給，重跑 pm2 startup 也不會被蓋掉。
pm2_stop_sec=300
pm2_boot_problem() { # 設定正確就什麼都不印，不然印出哪裡不對
    local svc="$1" want_node want_home unit_pm2 unit_path="" unit_home="" unit_node="" kv dir stop_sec=0 part
    local -a unit_env dirs stop_parts
    want_node="$(readlink -f "$(command -v node)")"
    want_home="${PM2_HOME:-$HOME/.pm2}"
    if ! systemctl is-enabled --quiet "$svc" 2>/dev/null; then
        echo "systemd service $svc is not enabled"
        return
    fi
    unit_pm2="$(systemctl show "$svc" -p ExecStart --value | sed -n 's/^{ path=\([^ ;]*\).*/\1/p')"
    read -ra unit_env <<<"$(systemctl show "$svc" -p Environment --value)"
    for kv in "${unit_env[@]}"; do
        case "$kv" in
            PATH=*) unit_path="${kv#PATH=}" ;;
            PM2_HOME=*) unit_home="${kv#PM2_HOME=}" ;;
        esac
    done
    # pm2 是 #!/usr/bin/env node：開機時跑的是服務 PATH 裡第一個 node
    IFS=: read -ra dirs <<<"$unit_path"
    for dir in "${dirs[@]}"; do
        if [[ -x "$dir/node" ]]; then
            unit_node="$(readlink -f "$dir/node")"
            break
        fi
    done
    # systemctl 印的是「1min 30s」「5min」「infinity」這種格式，換算成秒；看不懂的單位（天以上）一定夠長
    read -ra stop_parts <<<"$(systemctl show "$svc" -p TimeoutStopUSec --value)"
    for part in "${stop_parts[@]}"; do
        case "$part" in
            *[0-9]ms | *[0-9]us) ;;
            *[0-9]min) stop_sec=$((stop_sec + ${part%min} * 60)) ;;
            *[0-9]h) stop_sec=$((stop_sec + ${part%h} * 3600)) ;;
            *[0-9]s) part="${part%s}" stop_sec=$((stop_sec + ${part%%.*})) ;;
            *) stop_sec=$((stop_sec + pm2_stop_sec)) ;;
        esac
    done
    # pm2 只看還在不在：volta／pnpm 這類 shim 的路徑跟 pm2 寫進服務的真正路徑本來就不同，不能比相等
    if [[ -z "$unit_pm2" || ! -x "$unit_pm2" ]]; then
        echo "$svc runs pm2 from ${unit_pm2:-?}, which no longer exists"
    elif [[ "$unit_node" != "$want_node" ]]; then
        echo "$svc runs node ${unit_node:-(none on its PATH)}, not $want_node"
    elif [[ "$unit_home" != "$want_home" ]]; then
        echo "$svc uses PM2_HOME=${unit_home:-?}, not $want_home"
    elif ((stop_sec < pm2_stop_sec)); then
        echo "$svc gives the apps only ${stop_sec}s to stop at shutdown (needs ${pm2_stop_sec}s), so a reboot can lose apps from the saved pm2 list"
    fi
}
if [[ -d /run/systemd/system ]]; then
    pm2_svc="pm2-$(id -un)"
    boot_problem="$(pm2_boot_problem "$pm2_svc")"
    if [[ -n "$boot_problem" && "${CHECK_ONLY:-false}" == true ]]; then
        echo "WARNING: pm2 start on boot: ${boot_problem}. A real deploy will fix it with pm2 startup (needs root or passwordless sudo on the target; otherwise it stops and prints the command to run once)." >&2
    elif [[ -n "$boot_problem" ]]; then
        echo "==> pm2 start on boot: ${boot_problem}; running pm2 startup" >&2
        # 不解 symlink：volta 這類 shim 要用原本的名字呼叫；pm2 自己會把真正路徑寫進服務
        pm2_bin="$(command -v pm2)"
        startup_args=(startup systemd -u "$(id -un)")
        as_root=()
        hint_sudo=""
        if ((EUID != 0)); then
            # sudo 會清掉環境變數：照 pm2 自己提示的寫法帶 PATH，並用 --hp 指定家目錄（服務的 PM2_HOME = <家目錄>/.pm2）
            startup_args+=(--hp "$HOME")
            as_root=(sudo -n)
            hint_sudo="sudo "
        fi
        dropin_dir="/etc/systemd/system/${pm2_svc}.service.d"
        startup_ok=true
        startup_out="$("${as_root[@]}" env PATH="$PATH" "$pm2_bin" "${startup_args[@]}" 2>&1)" || startup_ok=false
        # daemon-reload：讓新的關機等待時間馬上生效（不用重啟服務），下面的再確認也才讀得到新的 unit 檔
        if $startup_ok; then
            { "${as_root[@]}" mkdir -p "$dropin_dir" &&
                printf '[Service]\nTimeoutStopSec=%s\n' "$pm2_stop_sec" | "${as_root[@]}" tee "$dropin_dir/stop-timeout.conf" >/dev/null &&
                "${as_root[@]}" systemctl daemon-reload >&2; } || startup_ok=false
        fi
        if $startup_ok; then
            boot_problem="$(pm2_boot_problem "$pm2_svc")"
            if [[ -n "$boot_problem" ]]; then
                startup_out+=$'\n'"still wrong after pm2 startup: $boot_problem"
                startup_ok=false
            fi
        fi
        if ! $startup_ok; then
            printf '%s\n' "$startup_out" >&2
            echo "ERROR: could not set pm2 to start on boot. Run this once on the target, then deploy again:" >&2
            echo "       ${hint_sudo}sh -c 'env PATH=\"$(dirname "$(command -v node)"):\$PATH\" $pm2_bin ${startup_args[*]} && mkdir -p $dropin_dir && printf \"[Service]\\nTimeoutStopSec=${pm2_stop_sec}\\n\" > $dropin_dir/stop-timeout.conf && systemctl daemon-reload'" >&2
            exit 1
        fi
        echo "==> pm2 will start on boot (${pm2_svc})" >&2
    fi
else
    echo "WARNING: the target is not running systemd; set pm2 to start on boot yourself (pm2 startup)." >&2
fi
# <<< pm2-boot

if [[ -e "$BASE/current" ]]; then
    echo "__CURRENT__=$(basename "$(readlink -f "$BASE/current")")"
fi
REMOTE
)" || die "target check failed (see above)"

REMOTE_NODE="$(sed -n 's/^__NODE__=//p' <<<"$PREFLIGHT" | tail -n 1)"
CURRENT="$(sed -n 's/^__CURRENT__=//p' <<<"$PREFLIGHT" | tail -n 1)"
ENGINES="$(node -p 'require("./package.json").engines.node')"
node -e 'process.exit(require("semver").satisfies(process.argv[1], process.argv[2]) ? 0 : 1)' "$REMOTE_NODE" "$ENGINES" ||
    die "Node v${REMOTE_NODE} on the target does not satisfy package.json engines (${ENGINES})"
echo "    target Node v${REMOTE_NODE}, current release: ${CURRENT:-none}"

# 開 ssh 通道：這台的 127.0.0.1:<空的 port> → 正式機 → 資料庫，本機的 port 記在 TUNNEL_PORT。
# ssh 在背景跑，開始 listen 之前連過去會被拒絕，所以 migrations.ts 用 --wait 重試。
open_tunnel() {
    TUNNEL_PORT="$(node -e '
        const server = require("node:net").createServer().listen(0, "127.0.0.1", () => {
            const { port } = server.address();
            server.close(() => process.stdout.write(String(port)));
        });')" || return 1
    "${SSH[@]}" -N -o ExitOnForwardFailure=yes -L "127.0.0.1:${TUNNEL_PORT}:${DB_TARGET_HOST}:${DB_TARGET_PORT}" "$DEPLOY_HOST" </dev/null &
    TUNNEL_PID=$!
}

# 列出正式資料庫還沒跑的 migration；db_migrations --apply 再加上套用。
# 連線設定用檔案（--env-file，後面的蓋前面的）給 node，不經過環境變數：Git Bash 會改寫像路徑的值，密碼可能是 / 開頭
db_migrations() {
    local host="$DB_TARGET_HOST" port="$DB_TARGET_PORT" file rc=0
    local -a args=()
    if [[ "$DB_MIGRATE" == tunnel ]]; then
        open_tunnel || return 1
        host=127.0.0.1
        port="$TUNNEL_PORT"
    fi
    printf 'DB_HOST=%s\nDB_PORT=%s\n' "$host" "$port" >"$TMP_DIR/target.env"
    for file in "${ENV_FILES[@]}" "$(native_path "$TMP_DIR/target.env")"; do
        args+=("--env-file=$file")
    done
    (
        cd packages/core
        unset DB_HOST DB_PORT DB_DATABASE DB_USERNAME DB_PASSWORD
        node "${args[@]}" scripts/migrations.ts --wait 20 "$@"
    ) || rc=$?
    if ((rc != 0)) && [[ -n "$TUNNEL_PID" ]] && ! kill -0 "$TUNNEL_PID" 2>/dev/null; then
        echo "The ssh tunnel through ${DEPLOY_HOST} exited (AllowTcpForwarding disabled on the target's sshd?)" >&2
    fi
    close_tunnel
    return "$rc"
}

if [[ "$DB_MIGRATE" == off ]]; then
    echo "    database migrations: skipped (DB_MIGRATE=off)"
else
    echo "    database ${DB_TARGET_NAME} on ${DB_TARGET_HOST}:${DB_TARGET_PORT} (${DB_MIGRATE})"
    db_migrations || die "database check failed (see above); DB_MIGRATE=off in ${CONFIG_FILE} deploys without migrations"
fi

if $CHECK_ONLY; then
    echo "==> Check passed"
    exit 0
fi

# ===== 2. 套件 =====
# package-lock.json 沒變就不重裝：Windows 上 npm ci 會先刪掉整個 node_modules，npm run dev 開著時會失敗
LOCK_HASH="$(node -e 'process.stdout.write(require("node:crypto").createHash("sha256").update(require("node:fs").readFileSync("package-lock.json")).digest("hex"))')"
NPM_STAMP=node_modules/.deploy-npm-ci
if [[ "$(cat "$NPM_STAMP" 2>/dev/null || true)" != "$LOCK_HASH" ]]; then
    echo "==> [2/5] package-lock.json changed: npm ci"
    npm ci --include=dev --no-audit --no-fund ||
        die "npm ci failed (on Windows, stop npm run dev first: it keeps files in node_modules open)"
    printf '%s' "$LOCK_HASH" >"$NPM_STAMP"
else
    echo "==> [2/5] node_modules is up to date with package-lock.json"
fi

# ===== 3. build =====
# 三個 app 同時 build，輸出每行前面加 [app]，同時存一份（失敗時再印一次結尾）
build_app() {
    local app="$1" start=$SECONDS
    if DEPLOY_RELEASE="$RELEASE" npm run build -w "@vms/$app" 2>&1 | tee "$TMP_DIR/$app.log" |
        while IFS= read -r line || [[ -n "$line" ]]; do printf '[%s] %s\n' "$app" "$line"; done; then
        echo "==> [3/5] ${app}: built in $((SECONDS - start))s"
    else
        return 1
    fi
}

echo "==> [3/5] Building ${RELEASE}"
APPS=(web api scheduler)
BUILD_PIDS=()
for app in "${APPS[@]}"; do
    rm -rf "apps/$app/.output"
    build_app "$app" &
    BUILD_PIDS+=("$!")
done
FAILED_BUILDS=()
for i in "${!APPS[@]}"; do
    wait "${BUILD_PIDS[i]}" || FAILED_BUILDS+=("${APPS[i]}")
done
if ((${#FAILED_BUILDS[@]} > 0)); then
    for app in "${FAILED_BUILDS[@]}"; do
        echo "---- ${app}: end of the build output ----" >&2
        tail -n 40 "$TMP_DIR/$app.log" >&2 || true
    done
    die "build failed for: ${FAILED_BUILDS[*]}; nothing was changed on the target"
fi
for file in web/.output/server/index.mjs api/.output/server/index.mjs scheduler/.output/index.mjs; do
    [[ -f "apps/$file" ]] || die "build finished but apps/$file is missing"
done

# 打包成 web/、api/、scheduler/ 三個目錄。Nitro 把同一個套件的多個版本放在 node_modules/.nitro/<套件>@<版本>，
# 再用連結接到要用的位置：在 Linux 上是相對路徑的 symlink，在 Windows 上是 junction（只能是絕對路徑，搬到正式機就斷了）。
# 絕對路徑的連結不打包，改記在 .deploy-links（位置<TAB>相對路徑），正式機解壓後用 ln -s 建回來
pack_release() {
    local out="$1" app dir root link resolved
    : >"$TMP_DIR/.deploy-links"
    : >"$TMP_DIR/pack-exclude"
    for app in "${APPS[@]}"; do
        dir="apps/$app/.output"
        # 實際路徑：跟 readlink -f 的結果才比得起來
        root="$(cd "$dir" && pwd -P)"
        while IFS= read -r -d '' link; do
            [[ "$(readlink "$link")" == /* ]] || continue
            resolved="$(readlink -f "$link")"
            [[ "$resolved" == "$root"/* ]] || die "$link points outside the build output ($resolved)"
            printf '%s\t%s\n' "$app/${link#"$dir"/}" "$(realpath --relative-to="$(dirname "$link")" "$resolved")" >>"$TMP_DIR/.deploy-links"
            printf '%s\n' "$link" >>"$TMP_DIR/pack-exclude"
        done < <(find "$dir" -type l -print0)
    done
    tar -czf "$out" --anchored --no-wildcards -X "$TMP_DIR/pack-exclude" \
        --transform='s,^apps/\([a-z]*\)/\.output,\1,' apps/{web,api,scheduler}/.output -C "$TMP_DIR" .deploy-links
}
echo "==> [3/5] Packing"
pack_release "$TMP_DIR/release.tgz"

# ===== 4. 資料庫 migration =====
# 在切換到新版本「之前」跑：新程式碼上線時資料表已經是新的。失敗就停下，正式機繼續跑舊版本
if [[ "$DB_MIGRATE" == off ]]; then
    echo "==> [4/5] DB migration skipped (DB_MIGRATE=off)"
else
    echo "==> [4/5] Running DB migrations (${DB_MIGRATE})"
    db_migrations --apply || die "DB migration failed; the target still runs the previous release"
fi

# ===== 5. 上傳、切換、確認 =====
# pm2 設定：
#   - cwd 固定在 DEPLOY_PATH、script 走 current 這條 symlink：每次 reload 的新 process 都會跑到最新版本
#   - api 與排程用 --env-file 讀 .env，每次啟動都重讀；用絕對路徑是因為 cluster worker 啟動時的工作目錄是 pm2 daemon 的。
#     密碼不會進 pm2 的 env（pm2 save 會把它明文存下來）。web 只需要知道 API 在哪，不給它資料庫密碼
#   - TZ：shared 裡格式化日期的函式用本機時區，Azure VM 預設是 UTC，不設的話凌晨的日期會差一天
#   - NITRO_HOST / NITRO_PORT 優先於 HOST / PORT，兩組都給：pm2 daemon 本身帶的同名環境變數不會混進來
#   - web、api 用 cluster：reload 時新 process 開始 listen 才關舊的，不中斷服務。kill_timeout 35 秒：
#     Nitro 收到 SIGINT 後最多等 30 秒讓進行中的請求（上傳檔案）做完，pm2 預設 1.6 秒就會砍斷
#   - 排程一定是 fork、單一實例；kill_timeout 給正在跑的工作（備份）時間收尾。pmx: false：pm2 預設注入的監控模組會吞掉
#     沒人處理的錯誤，排程啟動失敗時 process 可能還活著、顯示 online 卻沒在排程；關掉後出錯就會結束，下面的檢查才看得到
# 值從 stdin 交給 node：Git Bash 會把參數、環境變數裡像 /srv/... 的路徑改寫成 C:/Program Files/Git/srv/...
printf '%s\n' "$DEPLOY_PATH" "$PM2_PREFIX" "$LISTEN_HOST" "$WEB_PORT" "$API_PORT" "$WEB_INSTANCES" "$API_INSTANCES" \
    "$NODE_MAX_OLD_SPACE_MB" "$PM2_MAX_MEMORY" | node -e '
    const [base, prefix, host, webPort, apiPort, webInstances, apiInstances, heap, maxMemory] =
        require("node:fs").readFileSync(0, "utf8").split("\n").map((line) => line.trim());
    const envFile = `--env-file=${base}/.env`;
    const common = (name) => ({
        name,
        cwd: base,
        watch: false,
        time: true,
        merge_logs: true,
        out_file: `${base}/logs/${name}.out.log`,
        error_file: `${base}/logs/${name}.err.log`,
    });
    const server = (app, port, instances, nodeArgs, env) => ({
        ...common(`${prefix}-${app}`),
        script: `current/${app}/server/index.mjs`,
        node_args: [`--max-old-space-size=${heap}`, ...nodeArgs],
        exec_mode: "cluster",
        instances: Number(instances),
        max_memory_restart: maxMemory,
        listen_timeout: 10000,
        kill_timeout: 35000,
        env: { NODE_ENV: "production", TZ: "Asia/Taipei", NITRO_HOST: host, NITRO_PORT: port, HOST: host, PORT: port, ...env },
    });
    const apiHost = host === "0.0.0.0" ? "127.0.0.1" : host;
    const apps = [
        server("web", webPort, webInstances, [], { NUXT_API_ORIGIN: `http://${apiHost}:${apiPort}` }),
        server("api", apiPort, apiInstances, [envFile], {}),
        {
            ...common(`${prefix}-scheduler`),
            script: "current/scheduler/index.mjs",
            node_args: [envFile],
            exec_mode: "fork",
            instances: 1,
            pmx: false,
            kill_timeout: 30000,
            env: { NODE_ENV: "production", TZ: "Asia/Taipei" },
        },
    ];
    process.stdout.write(JSON.stringify({ apps }, null, 2) + "\n");' >"$TMP_DIR/process-server.json"

echo "==> [5/5] Uploading ${RELEASE} ($(du -h "$TMP_DIR/release.tgz" | cut -f1))"
"${SSH[@]}" "$DEPLOY_HOST" "mkdir -p ${DEPLOY_PATH}/releases ${DEPLOY_PATH}/logs && cat > ${DEPLOY_PATH}/releases/.incoming.tgz" <"$TMP_DIR/release.tgz" ||
    die "uploading failed; the target still runs the previous release"
"${SSH[@]}" "$DEPLOY_HOST" "cat > ${DEPLOY_PATH}/process-server.json.new" <"$TMP_DIR/process-server.json" ||
    die "uploading the pm2 config failed; the target still runs the previous release"
if [[ -n "$DEPLOY_ENV_FILE" ]]; then
    "${SSH[@]}" "$DEPLOY_HOST" "umask 077 && cat > ${DEPLOY_PATH}/.env.new" <"$RUNTIME_ENV" ||
        die "uploading .env failed; the target still runs the previous release"
fi

echo "==> [5/5] Switching to ${RELEASE}"
HEALTH_HOST="$LISTEN_HOST"
[[ "$HEALTH_HOST" != 0.0.0.0 ]] || HEALTH_HOST=127.0.0.1
SWITCH_RC=0
remote_bash BASE="$DEPLOY_PATH" RELEASE="$RELEASE" PREFIX="$PM2_PREFIX" HEALTH_TIMEOUT="$HEALTH_TIMEOUT" KEEP="$KEEP_RELEASES" \
    WEB_URL="http://${HEALTH_HOST}:${WEB_PORT}" API_URL="http://${HEALTH_HOST}:${API_PORT}" <<'REMOTE' || SWITCH_RC=$?
cd "$BASE"
prev="$(readlink current 2>/dev/null || true)"
names=("$PREFIX-web" "$PREFIX-api" "$PREFIX-scheduler")

# 解到暫存目錄、建回連結（見 pack_release）再改名：releases/<版本> 一出現就是完整的。
# --no-same-owner：用 root 解壓時不要沿用 build 機的 uid
rm -rf releases/.incoming
mkdir releases/.incoming
if ! tar -xzf releases/.incoming.tgz --no-same-owner -C releases/.incoming; then
    echo "ERROR: could not extract the uploaded release" >&2
    rm -rf releases/.incoming releases/.incoming.tgz process-server.json.new .env.new
    exit 6
fi
rm -f releases/.incoming.tgz
while IFS=$'\t' read -r link target; do
    mkdir -p "releases/.incoming/$(dirname "$link")"
    ln -s "$target" "releases/.incoming/$link"
done <releases/.incoming/.deploy-links
rm releases/.incoming/.deploy-links
mv releases/.incoming "releases/$RELEASE"

# 切換前先確認這台連得到 Blob（Managed Identity 只有在 VM 上才測得到），順便建立還沒有的容器
new_env=.env
[[ ! -f .env.new ]] || new_env=.env.new
if ! timeout 60 node --env-file="$new_env" "releases/$RELEASE/scheduler/blob-init.mjs"; then
    echo "ERROR: cannot reach Azure Blob storage from this machine (see above); not switching" >&2
    rm -rf "releases/$RELEASE" process-server.json.new .env.new
    exit 5
fi

# 換上新的 .env 與 pm2 設定，舊的留著給回滾用
rm -f .env.prev process-server.json.prev
if [[ -f .env.new ]]; then
    [[ ! -f .env ]] || cp -p .env .env.prev
    mv -f .env.new .env
fi
chmod 600 .env
if [[ -f process-server.json ]]; then
    cp -p process-server.json process-server.json.prev
fi
mv -f process-server.json.new process-server.json

# 先做好新的 symlink 再用 rename 換上去（mv -T 是原子操作）：任何時刻 current 都指向一個完整的版本
point_current_to() {
    ln -sfn "$1" current.tmp
    mv -Tf current.tmp current
}

# 讓 pm2 跑 current 指到的版本。參數：上一次的 pm2 設定檔
apply_pm2() {
    local name same=false
    if [[ -f "$1" ]] && cmp -s "$1" process-server.json; then
        same=true
        for name in "${names[@]}"; do
            pm2 describe "$name" >/dev/null 2>&1 || same=false
        done
    fi
    if $same; then
        for name in "${names[@]}"; do
            pm2 reload "$name" || echo "WARNING: pm2 reload $name reported an error; checking the apps anyway" >&2
        done
    else
        # pm2 reload 會沿用 pm2 記住的舊設定（port、node_args、記憶體上限…），設定有變（或第一次佈署）就整個重新註冊。
        # 這樣會中斷服務幾秒，只在設定有變時發生。
        echo "==> pm2 config is new or changed: re-registering ${names[*]}" >&2
        if [[ -f "$1" ]]; then
            node -e 'for (const app of JSON.parse(require("node:fs").readFileSync(process.argv[1], "utf8")).apps) console.log(app.name)' "$1"
        fi | cat - <(printf '%s\n' "${names[@]}") | sort -u | while read -r name; do
            pm2 delete "$name" >/dev/null 2>&1 || true
        done
        pm2 start process-server.json || echo "WARNING: pm2 start reported an error; checking the apps anyway" >&2
    fi
}

# 排程沒有 port 可以測：設定或程式有問題會一啟動就結束、被 pm2 一直重開，所以看它是不是連續跑滿 5 秒
scheduler_running() {
    pm2 jlist 2>/dev/null | node -e '
        for (const line of require("node:fs").readFileSync(0, "utf8").split("\n").reverse()) {
            try {
                const apps = JSON.parse(line);
                if (!Array.isArray(apps)) continue;
                const app = apps.find(({ name }) => name === process.argv[1]);
                process.exit(app?.pm2_env.status === "online" && Date.now() - app.pm2_env.pm_uptime > 5000 ? 0 : 1);
            } catch {}
        }
        process.exit(1);' "$PREFIX-scheduler"
}

# 確認回應的是「這個版本」，而不是還沒退場的舊 process，或佔住同一個 port 的別的程式：
#   web  /login 回 2xx（頁面 SSR 正常），/_nuxt/builds/latest.json 是這個版本的 build id
#   api  /healthz 回這個版本的名稱（它會查一次資料庫，連不上就不是 200）
not_ready=()
wait_until_serving() {
    local release="$1" build_id i
    build_id="$(cat "$release/web/public/_nuxt/builds/latest.json")"
    for ((i = 0; i < HEALTH_TIMEOUT; i++)); do
        not_ready=()
        { curl -fs -m 10 -o /dev/null "$WEB_URL/login" &&
            [[ "$(curl -fs -m 5 "$WEB_URL/_nuxt/builds/latest.json")" == "$build_id" ]]; } || not_ready+=("$PREFIX-web")
        [[ "$(curl -fs -m 10 "$API_URL/healthz")" == *"\"${release##*/}\""* ]] || not_ready+=("$PREFIX-api")
        scheduler_running || not_ready+=("$PREFIX-scheduler")
        ((${#not_ready[@]} > 0)) || return 0
        sleep 1
    done
    return 1
}

point_current_to "releases/$RELEASE"
apply_pm2 process-server.json.prev

echo "==> Waiting for ${names[*]} to run the new release (up to ${HEALTH_TIMEOUT}s)" >&2
if ! wait_until_serving "releases/$RELEASE"; then
    echo "ERROR: release $RELEASE did not come up within ${HEALTH_TIMEOUT}s: ${not_ready[*]}. Recent logs:" >&2
    for name in "${not_ready[@]}"; do
        pm2 logs "$name" --lines 30 --nostream >&2 || true
    done
    if [[ -z "$prev" ]]; then
        exit 1
    fi
    echo "==> Rolling back to $prev" >&2
    point_current_to "$prev"
    [[ ! -f .env.prev ]] || mv -f .env.prev .env
    cp -p process-server.json process-server.json.failed
    [[ ! -f process-server.json.prev ]] || mv -f process-server.json.prev process-server.json
    apply_pm2 process-server.json.failed
    rm -f process-server.json.failed
    pm2 save >/dev/null || true
    # 失敗的版本不留：它的名稱比上一版新，留著的話之後清舊版本時會先刪到能用的版本
    rm -rf "releases/$RELEASE"
    if wait_until_serving "$prev"; then
        exit 3
    fi
    exit 4
fi

pm2 save >/dev/null
rm -f .env.prev process-server.json.prev

# 舊版本：依名稱（時間開頭）新到舊，保留最近 KEEP 份；current 指到的那份無論如何不刪
current_name="$(basename "$(readlink -f current)")"
ls -1 releases | sort -r | tail -n +$((KEEP + 1)) | while read -r old; do
    if [[ "$old" != "$current_name" ]]; then
        rm -rf "releases/$old"
    fi
done
REMOTE

LOGS_HINT="ssh -p ${DEPLOY_SSH_PORT} ${DEPLOY_HOST}, then: pm2 status; pm2 logs --lines 50 --nostream"
case "$SWITCH_RC" in
    0) ;;
    3) die "release ${RELEASE} failed the health check; it was rolled back and the previous release is running (DB migrations stay applied)" ;;
    4) die "release ${RELEASE} failed the health check and the rollback did not come up either: ${LOGS_HINT}" ;;
    5) die "the target cannot reach Blob storage; nothing was switched (see docs/deploy.md)" ;;
    6) die "the uploaded release could not be unpacked on the target; nothing was switched" ;;
    *) die "switching to ${RELEASE} failed (exit ${SWITCH_RC}): ${LOGS_HINT}" ;;
esac

echo "==> Deployed ${RELEASE} to ${DEPLOY_HOST}:${DEPLOY_PATH} in ${SECONDS}s"
