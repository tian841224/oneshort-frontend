---
name: local
description: "在本機啟動前端開發環境（本機 Node 或 Docker）、接本機後端，以及執行測試與端對端測試時使用。"
---

# 本機開發環境

## 前提

- 本機後端使用 `APP_ENV=local`，在 `localhost:8080` 提供 API、WebSocket 與測試用的 `POST /dev/sessions`。兩端使用相同協定，後端只允許該協定的 `localhost:3000` 來源。
- 第一次使用時把 `.env.example` 複製成 `.env.local`（不進版控）。

## 本機 HTTPS

驗收登入狀態與跑全套端對端測試時使用 HTTPS。準備由本機信任的 CA 簽發、涵蓋 `localhost` 的憑證。以下以已安裝 mkcert 的 PowerShell 為例。首次執行 `mkcert -install` 會將開發用 CA 加入本機信任清單，請由開發者確認後自行執行。已有憑證時沿用原檔即可。

```powershell
$dir = Join-Path $HOME '.oneshort-tls'
New-Item -ItemType Directory -Force -Path $dir
$env:ONESHORT_LOCAL_TLS_CERT_FILE = Join-Path $dir 'localhost.pem'
$env:ONESHORT_LOCAL_TLS_KEY_FILE = Join-Path $dir 'localhost-key.pem'
mkcert -cert-file $env:ONESHORT_LOCAL_TLS_CERT_FILE -key-file $env:ONESHORT_LOCAL_TLS_KEY_FILE localhost 127.0.0.1 ::1
$env:NODE_EXTRA_CA_CERTS = Join-Path (mkcert -CAROOT) 'rootCA.pem'
```

在啟動前端、後端與 Playwright 的各終端機都設定上述環境變數，憑證只需產生一次。檔案放在兩個專案外，不把憑證路徑或私鑰放進 `VITE_*`、`.env.local` 或版控。瀏覽器與執行測試的 Node 都必須信任簽發 CA。若在隔離容器跑測試，僅在該環境信任測試 CA，勿複製 CA 私鑰。更換憑證後重新啟動兩端。

## 啟動前端

二擇一：

- 本機 Node：安裝最新 LTS 的 Node 與最新版 pnpm，執行 `pnpm install`、`pnpm dev`。
- Docker：HTTP 用 `docker compose up web`，主機不需 Node。HTTPS 用主機的最新 LTS Node 在前端根目錄執行 `node scripts/compose-https.ts`，不需在主機安裝 pnpm 或套件。腳本只允許掛載兩個唯讀的一般檔案。原始路徑和符號連結指向的位置都須在專案外。

開啟 `https://localhost:3000`。開發伺服器自動使用 `https://localhost:8080/api/v3` 和 `wss://localhost:8080/ws`。若手動執行 `pnpm build` 再預覽，建置前先把 `.env.local` 的兩個公開網址改成上述值。兩端都未指定憑證時保留 `http://localhost:3000` 和 HTTP／WS。連接埠被占用時先排除衝突，勿改用其他連接埠。

## 測試

指令與何時要跑，依 [docs/conventions/testing.md](../../../docs/conventions/testing.md) 的時機對照表與改動對照表：

- `pnpm test:watch`：開發中持續跑單元與元件測試。
- `pnpm check`：推送前的完整檢查。
- 本機 Node 低於最新 LTS（例如 jsdom 等依賴要求的版本）時，在容器內跑一次檢查：`docker compose run --rm -T web sh -c "npm install -g pnpm@latest && pnpm install --frozen-lockfile --store-dir /app/node_modules/.pnpm-store --config.confirm-modules-purge=false && pnpm check"`。
- `pnpm test:e2e`、`pnpm test:e2e --grep <標籤>`：端對端測試。先安裝 Chromium、WebKit 與系統依賴，見[測試規範](../../../docs/conventions/testing.md)。只測靜態畫面可用 `pnpm test:e2e --grep-invert '@catalog|@session|@realtime|@party'`。

### 主檔與 session 整合測試

1. 全套測試與 `@smoke` 會讀取主檔，並透過 `POST /dev/sessions` 建立測試身分。依上述步驟準備 HTTPS，使用測試專用的 PostgreSQL 與 Redis。使用 `src/contract/source.json` 指定的後端 commit，與 CI 的 HTTPS 驗證版本一致。
2. 在後端目錄依序執行 `make db-start`、`make migrate`、`go run ./cmd/oneshort seed-catalog`、`make run`。已另外啟動一次性資料庫與 Redis 時略過 `make db-start`。
3. 確認執行 Playwright 的環境能以 `https://localhost:8080` 連線到該後端，保留連接埠 3000 給 Playwright，再回前端執行 `pnpm test:e2e --grep '@catalog|@session|@realtime|@party'` 或 `pnpm test:e2e`。前後端使用不同容器時共用網路命名空間，讓瀏覽器可透過 localhost 連線。
4. 測試結束後停止本次啟動的後端，清除本次建立的容器與暫存資料。

## 常見問題

- WebKit 的 `GET /me` 回 401 時先核對前後端都已啟用 HTTPS。本機 HTTP 可能無法儲存 `Secure` cookie，不可手動注入 cookie 或略過驗證。
- 請求被 CORS 擋下時，核對前端的協定、主機名 `localhost` 與連接埠 3000。網址不可改為 `127.0.0.1`。
- Docker 在 Windows 上修改檔案後沒有熱更新：bind mount 的檔案事件可能沒有傳進容器，改用本機 Node 執行，或在 `vite.config.ts` 為容器啟用 polling。
