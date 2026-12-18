---
description: 前端的環境、分支與部署對應、Vercel 設定、環境變數與本機啟動步驟；改部署設定、環境變數或要在本機跑前端前先讀
covers:
  - vite.config.ts
  - vercel.json
  - package.json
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
- Vercel 透過 `vercel.json` 設定 SPA fallback rewrite（非靜態資源路徑重寫至 `/index.html`）與靜態安全標頭；CSP 的 `connect-src` 與 `X-Robots-Tag` 以 Host 條件區分正式與非正式網域（[security](security.md)）。
- Node 用最新 LTS、pnpm 用最新版，不固定（[tech-stack](tech-stack.md)）；Vercel 專案的 Node 版本選可用的最新 LTS，新的 LTS 推出時一併更新。

## Unverified

- 尚未建立 Vercel 專案、`vite.config.ts` 與 `vercel.json`；分支與網域設定於 F0.5 實際設定後核對，包含 Vercel 的 Deployment Protection 是否會擋住掛在 Preview 的 Demo 網域，必要時調整設定讓 Demo 公開可看。
