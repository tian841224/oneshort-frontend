---
description: 為什麼所有後端資料只在瀏覽器抓、不設前端伺服器或代理；修改資料取得方式前先讀
covers:
  - src/routes/
  - src/shared/api/
doc_type: decision
---

# 所有後端資料只在瀏覽器抓

## Context

- 後端的 session 是 HttpOnly cookie `oneshort_session`，不設 `Domain`，只會送回發出它的後端主機（例如 `oneshort-api.tian1224.com`）。前端不設應用伺服器，也不持有或轉發這顆 cookie。
- 後端的限流與 PIN 錯誤節流依來源 IP 計算。若由前端伺服器代打 API，所有使用者會共用同一組出口 IP，互相觸發限流。
- 寫入請求要帶後端白名單內的 `Origin`；每個環境只允許自己的前端網域，Vercel preview 網域不在白名單。
- 後端已給 catalog 回應 `Cache-Control: public, max-age=300`，其餘含個人資料的回應都是 `no-store`。

## Decision

- 瀏覽器直連 `https://<後端網域>/api/v3` 與 `wss://<後端網域>/ws`，`fetch` 一律 `credentials: 'include'`。
- 前端為純靜態 SPA（[spa-vite-tanstack-router](spa-vite-tanstack-router.md)），不設前端應用伺服器，也不代理任何後端請求。
- catalog（地圖、BOSS、職業）同樣由瀏覽器以 TanStack Query 抓取，搭配較長 `staleTime`。

## Alternatives

- **由前端伺服器代理全部 API（BFF）**：前端網域與 API 同源，但 session cookie 要改成前端網域持有或轉發，與後端 host-only cookie 的設計衝突；所有請求共用伺服器出口 IP，破壞後端依 IP 的限流與 PIN 節流。不採用。
- **前端伺服器端轉送使用者 cookie 做 SSR**：伺服器端拿不到後端主機的 cookie，做不到；改設 `Domain` 讓前後端共用 cookie 又會讓 Demo 與正式的 cookie 互相混用。不採用。

## Consequences

- 需要身分的頁面首屏由瀏覽器載入資料，要有載入狀態；公開頁面的 SEO 預覽目前不做，未來需要時由邊緣層針對爬蟲導向後端輕量 OG 端點，不換回 SSR 框架。
- Vercel preview 部署無法登入，只能驗證公開頁面；登入流程在 Demo 環境驗證。
- 本機前端固定在 `localhost:3000`，瀏覽器直接向 `localhost:8080` 發出跨來源請求。依 [FQ11](../roadmap.md#待確認事項)，session 驗收時兩端各自提供 HTTPS，WebSocket 同步使用 WSS。這樣能在 WebKit 實際驗證 `Secure` cookie 的儲存與傳送。使用代理會遮蔽跨來源行為，移除 `Secure` 會改變驗收條件，兩者均不採用。未指定憑證時保留 HTTP 供一般開發。
