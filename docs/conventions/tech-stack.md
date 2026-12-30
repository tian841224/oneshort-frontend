---
description: 前端允許使用的框架、函式庫與工具（2026-12-18 定案、2026-12-19 補充），以及各自的使用限制；新增依賴或選用套件前先讀
covers:
  - package.json
  - src/
  - e2e/
doc_type: module
---

# 技術棧

## Responsibility

列出本 repo 允許使用的框架、函式庫與工具，以及使用時的限制。只能使用本表列出的套件；要新增或替換，先在 `docs/decisions/` 寫決策文件，再更新本表。表內工具的官方安裝流程帶入的直接依賴、官方擴充套件與型別套件視為同一項，不另寫決策，例如 shadcn/ui 帶入的 Radix、`clsx`、`tailwind-merge`、`class-variance-authority`，Vite 的 `@vitejs/plugin-react` 與 `@tailwindcss/vite`，TanStack Router 的 `@tanstack/router-plugin`，Playwright 的 `@playwright/test`，Tiptap 的官方擴充。版本在 F0 建立 `package.json` 時鎖定，以 `package.json` 為準。

| 用途 | 選擇 | 何時開始用 |
|---|---|---|
| 建置與框架 | Vite + React + TypeScript（strict） | F0 |
| 路由 | TanStack Router（File-based Routing） | F0 |
| 部署 | Vercel 靜態 SPA，Demo 與正式使用自訂網域 | F0 |
| 套件管理 | pnpm | F0 |
| Lint／格式化 | ESLint + Prettier | F0 |
| 樣式與元件 | Tailwind CSS v4 + shadcn/ui | F0 |
| 圖示 | lucide-react | F0 |
| 字型 | Noto Sans TC，以 `@fontsource/noto-sans-tc` 自架（[web-font-noto-sans-tc](../decisions/web-font-noto-sans-tc.md)） | F0 |
| 設計稿 | Penpot | F0 |
| API 型別 | openapi-typescript（從後端 `api/openapi.json` 產生） | F0 |
| API 呼叫 | openapi-fetch | F0 |
| 伺服器資料快取 | TanStack Query | F0 |
| 即時連線 | 自寫 `RealtimeClient`，使用瀏覽器原生 WebSocket | F2 |
| 多語系 | 只做 zh-TW，不用套件；錯誤碼文案集中在 `src/shared/i18n/`，功能介面文案放在各功能目錄 | F0 |
| 時間 | 不用套件，原生 `Intl.DateTimeFormat` 指定 `Asia/Taipei` | F0 |
| 路由搜尋參數驗證 | Valibot（只用於 `validateSearch`） | F0 |
| 長列表虛擬捲動 | TanStack Virtual | F2 |
| 無障礙自動檢查 | `@axe-core/playwright` | F0 |
| 表單 | [React Hook Form](../decisions/supplementary-dependencies.md) | F1 |
| Markdown | react-markdown | F2 |
| HTML 清洗 | DOMPurify | F4 |
| 富文字編輯器 | Tiptap | F4 |
| 單元測試 | Vitest（含官方 v8 覆蓋率） | F0 |
| 元件測試 | Testing Library | F0 |
| API mock | MSW 3（`msw/node`，限測試） | F0 |
| 端對端測試 | Playwright | F0 |
| 錯誤監控 | Grafana Faro 收瀏覽器錯誤與 Web Vitals，送與後端共用的 Grafana Cloud | F6 |

## Entrypoints

none

## Flow

none

## Shared state

none

## Invariants and gotchas

- **不新增表外的依賴**：狀態管理（Redux、Zustand 等）、日期函式庫、i18n 函式庫都不在表內，需要時先寫決策文件。補充依賴的理由見 [decisions/supplementary-dependencies](../decisions/supplementary-dependencies.md)。
- **Valibot 只用於網址搜尋參數**：路由的 `validateSearch` 直接傳 Valibot schema（Valibot 1.x 實作 Standard Schema，不需要 adapter）；不用它驗證 API 回應或表單，API 型別仍只來自 `src/contract/`。
- **表單驗證以後端為準**。React Hook Form 只管理表單狀態與即時格式提示，使用內建驗證規則，不接 Valibot。限制值取自契約，〔共用〕規則呼叫該功能的 `rules.ts`。契約的 `maxLength` 以 Unicode 碼位計數，使用 `Array.from(value).length` 計算，避免內建 `maxLength` 和 HTML `maxlength` 以 UTF-16 計數。送出後依後端錯誤碼與 `errors` 欄位標示欄位錯誤。
- **程式分割**：`@tanstack/router-plugin` 開啟 `autoCodeSplitting`，且在 `vite.config.ts` 的外掛順序中放在 `@vitejs/plugin-react` 之前；Tiptap、DOMPurify、react-markdown 只在需要的路由或元件以動態載入引用，不進入首頁的 bundle。
- **執行環境版本**：Node 與 pnpm 一律使用最新版本，不在 `package.json`（`packageManager`、`engines`）或 `.nvmrc` 固定。Node 用最新的 LTS（Vercel 只提供 LTS 版本），CI 以 `lts/*` 安裝；`scripts/` 的腳本以 Node 直接執行 TypeScript，至少需要 Node 22.18（或 23.6 以上）；pnpm 用最新版。套件依賴的版本仍由 `pnpm-lock.yaml` 鎖定。
- **瀏覽器支援**：以 Vite 預設的 `build.target` 為準，手機優先，必測 iOS Safari 與 Android Chrome 的最新兩個大版本。Vite 8 的預設值是 Baseline Widely Available，最低版本為 Chrome 111、Edge 111、Firefox 114、Safari 16.4、iOS Safari 16.4；升級 Vite 大版本時重新核對。
- **TypeScript 版本**：鎖在 6.0.x（`~6.0.3`）。TypeScript 7 已發布，但 typescript-eslint 只支援 TypeScript < 6.1；Dependabot 已設定忽略 6.1 以上的版本，typescript-eslint 支援新版後再升級並移除該設定。
- **時間**：`Asia/Taipei` 固定 UTC+8、沒有夏令時間；輸入的遊戲時間換算成 ISO 8601 時一律帶 `+08:00`，不依瀏覽器時區。
- **Markdown**：react-markdown 預設把 Markdown 中的原始 HTML 轉成純文字顯示；不加 `rehype-raw`。連結只允許 `http:`、`https:`，`urlTransform` 依 [security](security.md) 改用只放行這兩種協定的版本。圖片不產生 `<img>`，只顯示替代文字（做法見 [security](security.md)）。
- 公會公告與聊天的 **HTML** 欄位 `body_html` 只經 `src/shared/text` 的 DOMPurify 元件清洗後顯示。允許的標籤不超過後端白名單，連結只保留有效的 HTTP、HTTPS 網址，移除行內樣式和事件屬性。
- 新增或編輯公告時才載入 **Tiptap 富文字編輯器**。使用官方擴充提供[公告編輯格式](../flows/guild.md)，設定 `injectCSS: false` 並以同源樣式表排版。貼上與送出前都清理 HTML，以後端清洗結果為準。公會聊天使用一般文字輸入。
- **圖示**：只用 lucide-react，不混用其他圖示套件。
- **測試**：MSW 的 mock 回應型別取自 `src/contract/`；端對端測試接本機真實後端，不以 mock 取代跨端驗收；`@axe-core/playwright` 在端對端測試中檢查主要頁面。
- 筆數沒有上限的游標分頁列表，如大廳房間列表和線上成員，使用 TanStack Virtual。大廳與隊伍聊天最多保留 300 則，公會聊天最多保留 100 則，通知只保留 7 天，這些清單都不使用**虛擬捲動**。
- **監控與個資**：Faro 不送使用者輸入內容與 cookie；所有訊號帶 `env`（`demo`、`production`）與 `service=frontend` 標籤，送進與後端共用的 Grafana Cloud stack。
- **純靜態 SPA，無前端伺服器追蹤**：前端沒有應用伺服器，不需要 `@vercel/otel` 等伺服器端追蹤工具，瀏覽器端錯誤與效能一律由 Grafana Faro 收集。

## Unverified

- F1.1 訪客表單已加入 React Hook Form。
- F3.1 加入 Valibot 與 TanStack Virtual，用於大廳的篩選參數與房間列表。`returnTo` 的規則是站內路徑檢查，仍由 `rules.ts` 的純函式處理。Discord 回呼頁不經路由解析，見[資安規則](security.md)。
- 已安裝：F0.1 的骨架套件（Vite、React、TypeScript、TanStack Router、ESLint、Prettier、Vitest、Testing Library）、F0.2 的 openapi-typescript，F0.3 的 openapi-fetch 與 TanStack Query，以及 F0.4 的 Tailwind CSS v4 與 Vite 外掛、shadcn/ui Button（class-variance-authority）、lucide-react、@fontsource/noto-sans-tc、Playwright 與 @axe-core/playwright。F0.6 加入 MSW 與 Vitest 官方的 @vitest/coverage-v8，後者與 Vitest 使用相同版本。
- openapi-typescript 7.13 的 peer dependency 宣告 TypeScript 5，本 repo 用 TypeScript 6.0；F0.2 實測產生的型別通過 `tsc --noEmit`，pnpm 安裝時的 peer 警告可忽略。`pnpm contract:check` 以 `@tanstack/router-generator`（TanStack Router 官方套件，路由外掛也依賴它）重新產生路由樹比對；它的版本要和 `@tanstack/router-plugin` 依賴的版本相同，否則兩邊產生的路由樹可能不同，`contract:check` 會一直失敗且 `pnpm build` 修不好。Dependabot 把 TanStack Router 的套件放在同一組升級，只降低不一致的機會；手動升級或兩者發版節奏不同時，先以 `pnpm why @tanstack/router-generator` 確認只有一個版本，不同時手動對齊。
- ESLint 使用 typescript-eslint 與 `eslint-plugin-react-hooks`。這兩個是 TypeScript 與 React 規則的必要擴充，視為「ESLint」一項。元件測試以 jsdom 作為 Vitest 的 DOM 環境，視為 Vitest 的官方擴充。
