---
description: 為什麼 CSP 用每次請求產生的 nonce、所有頁面改為動態渲染，以及 catalog 改由瀏覽器抓取；改 CSP、渲染模式或頁面快取前先讀
covers:
  - src/app/
  - src/proxy.ts
  - next.config.ts
  - src/features/catalog/
doc_type: decision
---

# CSP 採用 nonce，所有頁面動態渲染

## Context

- 本專案規定站台至少禁止 inline script（[conventions/security](../conventions/security.md)）。
- Next.js 會在每個頁面插入 inline script。要在禁止 inline script 的同時讓它們執行，Next.js 的正式做法是每次請求產生一個 nonce，只有帶這個 nonce 的 script 能執行；nonce 只能在伺服器渲染時注入，所以所有頁面都要動態渲染，靜態產生與 ISR 都不能用。
- 另一個做法是在 CSP 加 `'unsafe-inline'`，但這會讓 CSP 擋不住注入的 script，失去最主要的 XSS 防線，也不符合上述規定。
- 本專案需要身分的資料本來就由瀏覽器抓取（[client-side-data](client-side-data.md)），伺服器端只產生頁面外殼。

## Decision

- 2026-12-17 確認：採用 nonce。每次請求在 Next.js 的請求攔截檔（`src/proxy.ts`，檔名依 F0 安裝的 Next.js 版本核對）產生 nonce，寫進 `Content-Security-Policy` 標頭；政策內容見 [conventions/security](../conventions/security.md)。
- 所有頁面動態渲染，不使用靜態產生與 ISR。
- catalog（地圖、BOSS、職業）改由瀏覽器以 TanStack Query 抓取，與其他資料走同一條路徑；後端已給 catalog `Cache-Control: public, max-age=300`，查詢設較長的 `staleTime`。

## Alternatives

- **允許 inline script（`'unsafe-inline'`）**：頁面可以靜態產生、由 CDN 快取，但 CSP 擋不住注入的 script，且不符合禁止 inline script 的規定。不採用。
- **實驗中的 SRI（雜湊式 CSP）**：可同時保留靜態產生與嚴格 CSP，但屬實驗功能，升級時可能變動。使用者決定不考慮。

## Consequences

- 每次瀏覽頁面都會在 Vercel 執行一次伺服器渲染，頁面 HTML 不能由 CDN 快取；JS、CSS 等靜態檔仍可快取。F0.5 依預估流量核對 Vercel Hobby 方案的函式額度。
- 伺服器端仍不呼叫任何後端 API（[client-side-data](client-side-data.md)）；動態渲染只產生頁面外殼與 nonce。
- 本機開發時 React 需要 `'unsafe-eval'`，只在開發環境加入，正式與 Demo 不加。
- 之後 SRI 穩定、或流量讓伺服器渲染成本變高時，可重新評估。
