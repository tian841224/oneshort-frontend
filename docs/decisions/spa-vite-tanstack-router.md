---
description: 為什麼選 Vite + React + TanStack Router（純 SPA）與靜態嚴格 CSP；改建置工具、路由架構或 CSP 策略前先讀
covers:
  - src/routes/
  - src/routeTree.gen.ts
  - vite.config.ts
  - vercel.json
  - src/features/catalog/
doc_type: decision
---

# Vite + React + TanStack Router（純 SPA）與靜態嚴格 CSP

## Context

- 本專案已有獨立的 Go 後端負責所有商業規則、認證、限流、REST 與 WebSocket；前端不代理 API、也不在伺服器端呼叫任何後端路由（[client-side-data](client-side-data.md)）。
- 攻略不在 Roadmap 內，公開頁面 SEO 目前也不做。
- 本專案規定站台至少禁止 inline script（[conventions/security](../conventions/security.md)）。若使用會自動注入 inline script 的全端 SSR 框架（如 Next.js），為了不加 `'unsafe-inline'` 必須把所有頁面改為每次請求動態渲染並注入 nonce，導致 HTML 無法由 CDN 快取且消耗伺服器函式額度。
- 需要型別安全的路由參數與搜尋參數管理，並與 TanStack Query 順暢整合。

## Decision

- 2026-12-18 定案：採用 **Vite + React + TypeScript（strict）+ TanStack Router** 建置為**純靜態 SPA**，部署於 Vercel 靜態託管（HTML、JS、CSS 全由 CDN 提供）。
- 路由採用 TanStack Router 的 **File-based Routing**（`@tanstack/router-plugin`）：路由檔置於 `src/routes/`，外掛自動產生型別安全的 `src/routeTree.gen.ts`（禁止手改，與 `src/contract/` 同原則）。根路由 `src/routes/__root.tsx` 負責全站外框、Provider、跨頁持續訂閱與監控初始化。
- 本機開發於 `vite.config.ts` 固定 `server.port = 3000`、`server.strictPort = true`。前後端同時啟用本機 TLS 時使用 `https://localhost:3000`，未設定時使用 `http://localhost:3000`，後端每次只允許其中一個來源。
- Vercel 透過 `vercel.json` 設定 SPA fallback rewrite（非靜態資源導向 `/index.html`）與靜態安全標頭。
- **靜態嚴格 CSP**：純靜態 SPA 不會產生框架 inline script，不需動態 nonce。`script-src` 設為 `'self'`（正式與 Demo 不含 `'unsafe-inline'` 與 `'unsafe-eval'`）。
- catalog（地圖、BOSS、職業）由瀏覽器以 TanStack Query 抓取；後端已提供 `Cache-Control: public, max-age=300`，查詢設較長的 `staleTime`。

## Alternatives

- **Next.js（App Router）+ 動態渲染 nonce CSP**：可內建 SSR／OG metadata，但在所有資料均由瀏覽器抓取、公開頁 SEO 暫不做的情況下，會為了處理框架自身 inline script 而讓全部頁面失去 CDN HTML 快取並消耗 Serverless Function 額度，同時增加 Server／Client 邊界維護成本。不採用。
- **TanStack Router Code-based Routing**：所有路由集中手寫成樹狀設定，檔案增多時較不易對照網址結構；File-based Routing 同時保留目錄直覺與自動型別安全。不採用。

## Consequences

- 前端沒有應用伺服器，HTML 與靜態資源全走 CDN，無伺服器冷啟動，也不消耗 Vercel Hobby 函式額度。
- 環境變數改用 Vite 的 `VITE_*` 前綴（打包進瀏覽器，僅放公開網址）。
- 若未來需要為公開隊伍頁（`/parties/$partyId`）提供 Discord／LINE 動態 OG 預覽卡片，於邊緣層（如 Vercel Edge／Cloudflare Worker）僅針對爬蟲 User-Agent 導向後端輕量 OG 端點，不需為此換回 SSR 框架。
