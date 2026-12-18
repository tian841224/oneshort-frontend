---
description: 前端允許使用的框架、函式庫與工具（2026-12-18 定案），以及各自的使用限制；新增依賴或選用套件前先讀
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
| 設計稿 | Penpot | F0 |
| API 型別 | openapi-typescript（從後端 `api/openapi.json` 產生） | F0 |
| API 呼叫 | openapi-fetch | F0 |
| 伺服器資料快取 | TanStack Query | F0 |
| 即時連線 | 自寫 `RealtimeClient`，使用瀏覽器原生 WebSocket | F2 |
| 多語系 | 只做 zh-TW，不用套件；錯誤碼文案集中在 `src/shared/i18n/`，功能介面文案放在各功能目錄 | F0 |
| 時間 | 不用套件，原生 `Intl.DateTimeFormat` 指定 `Asia/Taipei` | F0 |
| 表單 | React Hook Form | F1 |
| Markdown | react-markdown | F2 |
| HTML 清洗 | DOMPurify | F4 |
| 富文字編輯器 | Tiptap | F4 |
| 單元測試 | Vitest | F0 |
| 元件測試 | Testing Library | F0 |
| API mock | MSW | F0 |
| 端對端測試 | Playwright | F0 |
| 錯誤監控 | Grafana Faro 收瀏覽器錯誤與 Web Vitals，送與後端共用的 Grafana Cloud | F6 |

## Entrypoints

none

## Flow

none

## Shared state

none

## Invariants and gotchas

- **不新增表外的依賴**：狀態管理（Redux、Zustand 等）、日期函式庫、i18n 函式庫、schema 驗證函式庫都不在表內，需要時先寫決策文件。
- **表單驗證以後端為準**：React Hook Form 只管表單狀態與即時的格式提示（使用內建驗證規則，不引入 Zod 等 schema 套件）；送出後依後端錯誤碼與 `errors` 欄位標示欄位錯誤，不在前端另寫一套業務驗證規則。
- **時間**：`Asia/Taipei` 固定 UTC+8、沒有夏令時間；輸入的遊戲時間換算成 ISO 8601 時一律帶 `+08:00`，不依瀏覽器時區。
- **Markdown**：react-markdown 預設把 Markdown 中的原始 HTML 轉成純文字顯示；不加 `rehype-raw`。連結只允許 `http:`、`https:`，`urlTransform` 依 [security](security.md) 改用只放行這兩種協定的版本。
- **HTML**：公會 `body_html` 只經 `src/shared/text` 的元件以 DOMPurify 清洗後顯示，允許的標籤不超過後端白名單。
- **富文字編輯器**：Tiptap 只啟用後端 HTML 白名單內的格式，送出的內容仍以後端清洗結果為準。
- **圖示**：只用 lucide-react，不混用其他圖示套件。
- **測試**：MSW 的 mock 回應型別取自 `src/contract/`；端對端測試接本機真實後端，不以 mock 取代跨端驗收。
- **監控與個資**：Faro 不送使用者輸入內容與 cookie；所有訊號帶 `env`（`demo`、`production`）與 `service=frontend` 標籤，送進與後端共用的 Grafana Cloud stack。
- **純靜態 SPA，無前端伺服器追蹤**：前端沒有應用伺服器，不需要 `@vercel/otel` 等伺服器端追蹤工具，瀏覽器端錯誤與效能一律由 Grafana Faro 收集。

## Unverified

- 尚未建立 `package.json`，各套件的版本、相容性與設定在 F0 安裝時核對。
