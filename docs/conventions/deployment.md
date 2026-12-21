---
description: 前端的環境、分支與部署對應、Vercel 設定、環境變數與本機啟動步驟；改部署設定、環境變數或要在本機跑前端前先讀
covers:
  - vite.config.ts
  - vercel.json
  - package.json
  - compose.yaml
  - scripts/compose-https.ts
  - scripts/local-https.ts
  - .env.example
  - .github/workflows/
doc_type: module
---

# 部署、設定與本機開發

## Responsibility

規定前端在每個環境跑在哪裡、由哪個分支部署、需要哪些設定，以及本機怎麼接後端。分支規則見 `AGENTS.md` §6。

| 環境 | 分支 | Vercel 環境 | 前端網域 | 後端網域 |
|---|---|---|---|---|
| 本機 HTTPS（含 session 驗收） | 任何 | — | `https://localhost:3000` | `https://localhost:8080` |
| 本機未指定憑證 | 任何 | — | `http://localhost:3000` | `http://localhost:8080` |
| Demo | `demo` | Preview（指定分支的自訂網域） | `https://oneshort-demo.tian1224.com` | `https://oneshort-demo-api.tian1224.com` |
| 正式 | `master` | Production | `https://oneshort.tian1224.com` | `https://oneshort-api.tian1224.com` |
| 其他分支的預覽 | `develop`、`feat/*` 等 | Preview（`*.vercel.app`） | Vercel 產生 | Demo 後端 |

## Entrypoints

- Vercel 的 Git 整合：push 到上表的分支即自動部署。
- 本機前端可用 Node 執行 `pnpm dev`，或以 Docker Compose 啟動 `web`。Docker HTTPS 入口為主機執行的 `node scripts/compose-https.ts`。腳本先確認憑證與私鑰的原始路徑及解析符號連結後的位置都在專案外，再以唯讀方式掛載。容器內的掛載路徑無法反映主機上的位置。準備方式見 [local skill](../../.agents/skills/local/SKILL.md)。

## Flow

- 更新 Demo：`develop` → `demo` 的 PR，CI 通過後合併，Vercel 部署 `demo` 分支到 Demo 網域。
- Demo 對外開放。Vercel 的 Deployment Protection Exceptions 只加入 `oneshort-demo.tian1224.com`。驗收時用未登入 Vercel 的瀏覽器開啟首頁、直接進入深層連結並重新整理，再確認同一部署的 `*.vercel.app` 預覽網址仍要求登入。
- 正式發版：`develop` → `master` 的 PR；hotfix 以 `master` 為基底。
- 前後端都有變更時，先部署後端：後端契約必須相容目前線上的前端（只加不刪），前端再上線使用新欄位。

## Shared state

- 環境變數（Vercel 專案設定，皆為公開值）：

  | 名稱 | Production（`master`） | Preview：`demo` 分支專屬 | Preview：其他分支 |
  |---|---|---|---|
  | `VITE_API_BASE_URL` | `https://oneshort-api.tian1224.com/api/v3` | `https://oneshort-demo-api.tian1224.com/api/v3` | 同 Demo |
  | `VITE_WS_URL` | `wss://oneshort-api.tian1224.com/ws` | `wss://oneshort-demo-api.tian1224.com/ws` | 同 Demo |

  F6 加入 Faro 的收集端網址（同樣採 `VITE_*` 前綴）。本機 `.env.local` 不進版控，公開網址見 `.env.example`。HTTPS 開發伺服器與 Playwright 自動改用 `https://localhost:8080/api/v3`、`wss://localhost:8080/ws`。一般 `pnpm build` 只依建置時的公開網址，手動預覽本機 HTTPS 版本前須先設定這兩個值再建置。

## Invariants and gotchas

- Vercel 的 Production Branch 設為 `master`；Demo 網域在 Vercel 的 Domains 設定中指定給 Preview 的 `demo` 分支，Demo 的環境變數以分支專屬的 Preview 變數設定。
- Vercel Hobby 方案沒有 Drains（log、trace 外送，Pro 以上才有），Runtime Logs 只保留 1 小時；前端錯誤因此改用 Faro 收集（2026-12-02 對照 [Vercel Drains](https://vercel.com/docs/drains)、[Hobby 方案](https://vercel.com/docs/plans/hobby) 官方頁面）。
- 其他分支的預覽網域不在後端的 Origin 白名單，無法登入；只用來檢查公開頁面，登入流程在 Demo 驗證。
- 本機 `dev` 與 `preview` 都固定使用 `localhost:3000`，開啟 `strictPort`。後端只允許同協定的這一個前端來源。
- 依 [FQ11](../roadmap.md#待確認事項)，前後端各自終止 TLS。啟動時在兩端的程序環境成對指定 `ONESHORT_LOCAL_TLS_CERT_FILE`、`ONESHORT_LOCAL_TLS_KEY_FILE`，使用專案外的完整路徑。兩者都沒設定時沿用 HTTP。缺一、無法讀取或憑證和私鑰不符時啟動失敗。部署環境與正式建置不使用這些設定。
- 本機後端在 `localhost:8080` 提供主檔種子資料與測試身分。只有本機提供 `POST /dev/sessions`，驗收時保留 `Secure` cookie、CORS 與憑證驗證。
- 前端 `VITE_*` 環境變數只放公開網址，不放任何 token、憑證路徑或金鑰（[security](security.md)）。
- Windows 本機的文字檔工作副本可能是 CRLF（例如在 `.gitattributes` 加入前就 checkout 的 `src/contract/openapi.json`），契約的 SHA-256 檢查會和 CI 不同；刪除該檔後以 `git checkout -- <路徑>` 重新取出即可恢復成 LF。
- Vercel 專案設定（擁有者在 Vercel 後台操作）：匯入本 repo，Application Preset 選 Vite，Root Directory `./`，建置設定沿用自動偵測（`pnpm build`、輸出 `dist`）；建立時不填環境變數，建立後於 Settings → Environment Variables 依上表分 Production 與 Preview 設定；Git → Production Branch 設 `master`；Domains 加入正式網域（Production）與 Demo 網域（Preview，Git Branch 填 `demo`），並在 DNS 新增 Vercel 指定的記錄；General → Node.js Version 選最新 LTS；Automatic code and security reviews 不開（已有 AI PR 審查）。`vercel.json` 的 `ignoreCommand`（`test ! -f package.json`）在分支沒有 `package.json` 時以結束碼 0 讓 Vercel 不建置，部署狀態為 Ignored（PR #3 實測：Vercel 留言顯示「Skipped Deployment／Ignored」，不是失敗）；有 `package.json` 後結束碼 1、照常建置。這是 F0 過渡期設定，會覆蓋 Vercel 後台的 Ignored Build Step；`package.json` 進入所有部署分支（`develop`、`demo`、`master`）後於 F6.3 移除。
- Vercel 透過 `vercel.json` 設定 SPA fallback rewrite（找不到靜態檔的路徑重寫至 `/index.html`）與靜態安全標頭；CSP 的 `connect-src`、`img-src` 與 `X-Robots-Tag` 以 Host 條件區分正式與非正式網域（[security](security.md)）。
- Node 用最新 LTS、pnpm 用最新版，不固定（[tech-stack](tech-stack.md)）；Vercel 專案的 Node 版本選可用的最新 LTS，新的 LTS 推出時一併更新。

## Unverified

- Demo 的 `caf7248` 使用 Preview 共用值建置。後續已讀回 `demo` 分支專屬的兩個網址，與線上產物一致。下次部署 `demo` 後再以新產物核對兩個網址。
- Production 分支已核對為 `master`。F6.3 正式部署時再驗收自訂網域、環境變數、公開存取、SPA 路由及實際回應標頭（含 HSTS）。
- `docker compose up web` 在 Windows bind mount 上的熱更新尚未實測。
