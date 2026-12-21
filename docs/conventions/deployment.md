---
description: 前端的環境、分支與部署對應、Vercel 設定、環境變數與本機啟動步驟；改部署設定、環境變數或要在本機跑前端前先讀
covers:
  - vite.config.ts
  - vercel.json
  - package.json
  - compose.yaml
  - .env.example
  - .github/workflows/
doc_type: module
---

# 部署、設定與本機開發

## Responsibility

規定前端在每個環境跑在哪裡、由哪個分支部署、需要哪些設定，以及本機怎麼接後端。分支規則見 `AGENTS.md` §6。

| 環境 | 分支 | Vercel 環境 | 前端網域 | 後端網域 |
|---|---|---|---|---|
| 本機 | 任何 | — | `http://localhost:3000` | `http://localhost:8080` |
| Demo | `demo` | Preview（指定分支的自訂網域） | `https://oneshort-demo.tian1224.com` | `https://oneshort-demo-api.tian1224.com` |
| 正式 | `master` | Production | `https://oneshort.tian1224.com` | `https://oneshort-api.tian1224.com` |
| 其他分支的預覽 | `develop`、`feat/*` 等 | Preview（`*.vercel.app`） | Vercel 產生 | Demo 後端 |

## Entrypoints

- Vercel 的 Git 整合：push 到上表的分支即自動部署。
- 本機前端：本機 Node 執行 `pnpm dev`，或以 Docker 執行 `docker compose up web`（`compose.yaml`，容器內安裝最新版 pnpm）；兩者都在 `http://localhost:3000`。步驟見 [local skill](../../.agents/skills/local/SKILL.md)。本 repo 不放後端的設定或腳本，本機後端依後端 repo 的說明啟動。

## Flow

- 更新 Demo：`develop` → `demo` 的 PR，CI 通過後合併，Vercel 部署 `demo` 分支到 Demo 網域。
- 正式發版：`develop` → `master` 的 PR；hotfix 以 `master` 為基底。
- 前後端都有變更時，先部署後端：後端契約必須相容目前線上的前端（只加不刪），前端再上線使用新欄位。

## Shared state

- 環境變數（Vercel 專案設定，皆為公開值）：

  | 名稱 | Production（`master`） | Preview：`demo` 分支專屬 | Preview：其他分支 |
  |---|---|---|---|
  | `VITE_API_BASE_URL` | `https://oneshort-api.tian1224.com/api/v3` | `https://oneshort-demo-api.tian1224.com/api/v3` | 同 Demo |
  | `VITE_WS_URL` | `wss://oneshort-api.tian1224.com/ws` | `wss://oneshort-demo-api.tian1224.com/ws` | 同 Demo |

  F6 加入 Faro 的收集端網址（同樣採 `VITE_*` 前綴）。本機以 `.env.local` 指向 `http://localhost:8080/api/v3` 與 `ws://localhost:8080/ws`，`.env.local` 不進版控，另提供 `.env.example`。

## Invariants and gotchas

- Vercel 的 Production Branch 設為 `master`；Demo 網域在 Vercel 的 Domains 設定中指定給 Preview 的 `demo` 分支，Demo 的環境變數以分支專屬的 Preview 變數設定。
- Vercel Hobby 方案沒有 Drains（log、trace 外送，Pro 以上才有），Runtime Logs 只保留 1 小時；前端錯誤因此改用 Faro 收集（2026-12-02 對照 [Vercel Drains](https://vercel.com/docs/drains)、[Hobby 方案](https://vercel.com/docs/plans/hobby) 官方頁面）。
- 其他分支的預覽網域不在後端的 Origin 白名單，無法登入；只用來檢查公開頁面，登入流程在 Demo 驗證。
- 本機前端必須跑在 `http://localhost:3000`（`vite.config.ts` 固定 `server.port = 3000`、`server.strictPort = true`，端對端測試用的 `vite preview` 同樣固定 `preview.port = 3000`、`preview.strictPort = true`），這是後端本機設定唯一允許的來源。
- 本機需要一個帶種子資料（catalog 與示範資料）的後端，位址 `http://localhost:8080`；測試身分以 `POST /dev/sessions` 取得，這條路由只在後端的本機環境提供。
- 環境變數只放公開網址，不放任何 token（[security](security.md)）。
- Windows 本機的文字檔工作副本可能是 CRLF（例如在 `.gitattributes` 加入前就 checkout 的 `src/contract/openapi.json`），契約的 SHA-256 檢查會和 CI 不同；刪除該檔後以 `git checkout -- <路徑>` 重新取出即可恢復成 LF。
- Vercel 專案設定（擁有者在 Vercel 後台操作）：匯入本 repo，Application Preset 選 Vite，Root Directory `./`，建置設定沿用自動偵測（`pnpm build`、輸出 `dist`）；建立時不填環境變數，建立後於 Settings → Environment Variables 依上表分 Production 與 Preview 設定；Git → Production Branch 設 `master`；Domains 加入正式網域（Production）與 Demo 網域（Preview，Git Branch 填 `demo`），並在 DNS 新增 Vercel 指定的記錄；General → Node.js Version 選最新 LTS；Automatic code and security reviews 不開（已有 AI PR 審查）。`vercel.json` 的 `ignoreCommand`（`test ! -f package.json`）在分支沒有 `package.json` 時以結束碼 0 讓 Vercel 不建置，部署狀態為 Ignored（PR #3 實測：Vercel 留言顯示「Skipped Deployment／Ignored」，不是失敗）；有 `package.json` 後結束碼 1、照常建置。這是 F0 過渡期設定，會覆蓋 Vercel 後台的 Ignored Build Step；`package.json` 進入所有部署分支（`develop`、`demo`、`master`）後於 F0.5 移除。
- Vercel 透過 `vercel.json` 設定 SPA fallback rewrite（找不到靜態檔的路徑重寫至 `/index.html`）與靜態安全標頭；CSP 的 `connect-src`、`img-src` 與 `X-Robots-Tag` 以 Host 條件區分正式與非正式網域（[security](security.md)）。
- Node 用最新 LTS、pnpm 用最新版，不固定（[tech-stack](tech-stack.md)）；Vercel 專案的 Node 版本選可用的最新 LTS，新的 LTS 推出時一併更新。

## Unverified

- 尚未建立 Vercel 專案；`vite.config.ts`（F0.1）與 `vercel.json` 已建立，但 Host 條件、CSP 與安全標頭的實際效果，以及 Deployment Protection 是否擋住掛在 Preview 的 Demo 網域，須在 F0.5 部署後以回應標頭核對，必要時調整設定讓 Demo 公開可看。`scripts/vercel-headers.test.ts` 已斷言兩種 Host 的 `connect-src`、`img-src`，`X-Robots-Tag` 與其他標頭的斷言於 F0.6 補上。
- `docker compose up web` 在 Windows bind mount 上的熱更新尚未實測。
