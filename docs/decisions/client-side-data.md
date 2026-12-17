---
description: 為什麼所有後端資料只在瀏覽器抓、不經 Next.js 伺服器端或代理；新增伺服器端抓資料或 Route Handler 前先讀
covers:
  - src/app/
  - src/shared/api/
doc_type: decision
---

# 所有後端資料只在瀏覽器抓

## Context

- 後端的 session 是 HttpOnly cookie `oneshort_session`，不設 `Domain`，只會送回發出它的後端主機（例如 `oneshort-api.tian1224.com`）。Vercel 上的 Next.js 伺服器端收不到這顆 cookie，也讀不到 token。
- 後端的限流與 PIN 錯誤節流依來源 IP 計算。若由 Next.js 伺服器端代打 API，所有使用者會共用 Vercel 的出口 IP，互相觸發限流。
- 寫入請求要帶後端白名單內的 `Origin`；每個環境只允許自己的前端網域，Vercel preview 網域不在白名單。
- 後端已給 catalog 回應 `Cache-Control: public, max-age=300`，其餘含個人資料的回應都是 `no-store`。

## Decision

- 瀏覽器直連 `https://<後端網域>/api/v3` 與 `wss://<後端網域>/ws`，`fetch` 一律 `credentials: 'include'`。
- 頁面以 Client Component 抓資料；Server Component、Route Handler、Server Action 不呼叫任何後端 API（含公開資料），也不代理後端請求。
- catalog（地圖、BOSS、職業）也由瀏覽器抓取。原本規劃在建置時或以 ISR 從伺服器端抓取，2026-12-17 因 CSP 採用 nonce、所有頁面改為動態渲染而取消（[csp-nonce](csp-nonce.md)）。

## Alternatives

- **由 Next.js 伺服器端代理全部 API（BFF）**：前端網域與 API 同源，但 session cookie 要改成前端網域持有或轉發，與後端 host-only cookie 的設計衝突；所有請求共用 Vercel IP，破壞後端依 IP 的限流與 PIN 節流。不採用。
- **Server Component 轉送使用者 cookie 做 SSR**：伺服器端拿不到後端主機的 cookie，做不到；改設 `Domain` 讓前後端共用 cookie 又會讓 Demo 與正式的 cookie 互相混用。不採用。

## Consequences

- 需要身分的頁面首屏由瀏覽器載入資料，要有載入狀態；公開頁面的 SEO 預覽目前不做，需要時只為公開隊伍詳情加 metadata。
- Vercel preview 部署無法登入，只能驗證公開頁面；登入流程在 Demo 環境驗證。
- 本機前端必須跑在 `http://localhost:3000`，這是後端本機設定唯一允許的來源。
