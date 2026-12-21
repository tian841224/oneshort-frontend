---
description: 延遲建立訪客、代碼＋PIN 與 Discord 登入、session 異動、401／403 與 guest_ended 的流程與業務規則；改登入或身分流程前先讀
covers:
  - src/features/identity/
  - src/shared/api/
doc_type: flow
---

# 訪客、登入與 session

## Trigger

- 使用者第一次做需要身分的操作（建房、申請、進房隊聊、大廳發言、發起私訊）。
- 使用者在 `/auth/login` 登入或註冊，或從 Discord 回到 `/auth/discord/callback`。
- 任何 API 回應帶 `X-Oneshort-Session: changed`，或回 401／403。

## Steps

- 站內：需要身分的操作 > `identity` 開啟「建立訪客或登入」對話框 > `POST /guest-sessions` 或 `POST /auth/quick-login` > `shared/api` 偵測 `X-Oneshort-Session: changed`，發出 `changed` 事件並通知其他分頁 > `identity` 讓 `/me` 失效、`RealtimeClient` 重建 > 接續原操作
- Discord：`/auth/login` > `GET /auth/discord/authorize`（整頁跳轉）> Discord > `/auth/discord/callback` > 清除網址參數 > 後端回呼端點（`credentials: 'include'`）> 依 `returnTo` 回原頁
- session 失效：401 `ACCESS_SESSION_REQUIRED` 或 WebSocket 4401 > `shared/api` 依 [architecture](../architecture.md) 的 session 事件規則分類為 `changed` 或 `expired` > `identity` 讓 `/me` 失效重讀；只有 `expired` 開啟登入對話框

## Business rules

- 〔前端〕進站、瀏覽大廳、篩選房間、看公開詳情 → 不建立訪客，也不要求身分。
- 〔前端〕未登入時進入需要 session 的頁面（例如 `/me/applications`、`/notifications`）→ 頁面顯示「建立訪客或登入」的引導，不送出需要 session 的讀取，也不自動開對話框。
- 〔前端〕第一次觸發需要身分的操作 → 在原畫面開啟「建立訪客或登入」對話框；站內完成建立訪客或代碼登入後關閉對話框，接續原操作。
- 〔前端〕以 Discord 整頁跳轉登入 → 登入後只依驗證過的 `returnTo` 回到原頁面，不自動重送原本的寫入。
- 〔前端〕`returnTo` 不是以單一 `/` 開頭的站內路徑 → 改回 `/`（規則見 [security](../conventions/security.md)）。
- 〔後端〕訪客做會員操作 → 403 `ACCESS_MEMBER_REQUIRED`；前端顯示升級引導（代碼＋PIN 註冊或綁定 Discord），不顯示一般錯誤。
- 〔後端〕session 不存在或過期 → 401 `ACCESS_SESSION_REQUIRED`（WebSocket 為 4401）。
- 〔前端〕使用者觸發的寫入（送出、建立、申請等）回 401 `ACCESS_SESSION_REQUIRED` → 開啟登入對話框；`GET /me` 回 401、其他讀取或自動送出的背景寫入回 401 `ACCESS_SESSION_REQUIRED`，或 WebSocket 以 4401 關閉 → 只把身分狀態更新為未登入，不打斷使用者；錯誤碼不是 `ACCESS_SESSION_REQUIRED` 的 401 依該錯誤碼的文案處理，不影響身分狀態。分類的實作方式見 [architecture](../architecture.md)。
- 〔後端〕登入或升級時結束了訪客身分 → 回應的 `guest_ended` 不為 `null`；前端只提示一次因此離開的隊伍與取消的申請。
- 〔後端〕PIN 連續輸入錯誤 → 429 並帶 `Retry-After`；前端倒數結束前停用送出，不自動重送。
- 〔後端〕登入的對象是帳號：代碼對應的角色已停用時，PIN 正確就照樣登入，但回應與 `/me` 的 `character` 為 `null`（Discord 帳號沒有啟用角色時同樣為 `null`）→ 前端引導重新啟用角色（`PATCH /me/characters/{characterId}`，`is_active=true`）或建立角色，不把沒有目前角色當成錯誤。快速登入不再回 `IDENTITY_CHARACTER_UNAVAILABLE`。（後端 `develop` 已於 `523dbfb` 合併，F0.9 同步契約後核對）
- 〔後端〕能否綁定、解除 Discord → 以後端回應為準。解除綁定須帳號有 PIN 且至少一個有代碼的角色（已停用的也算），否則回 409 `IDENTITY_LAST_LOGIN_METHOD`。（後端 `develop` 已於 `523dbfb` 合併，F0.9 同步契約後核對）
- 〔後端〕帳號合併已決定移除：Discord 只能綁定尚未被其他帳號綁定的帳號，或先到原帳號解除綁定；前端不做合併預覽與確認。後端移除合併路由前，前端也不串接 `POST /me/account-merges`。

## Failure modes

- 站內操作途中 session 過期 → 依 401 重新登入；站內完成後重送原操作，沿用同一把 `Idempotency-Key`。
- 另一個分頁登入、登出或合併 → 本分頁經 `BroadcastChannel` 收到通知，讓 `/me` 失效並重建 WebSocket（[backend-contract](../conventions/backend-contract.md)）。
- Discord 回呼失敗 → 以錯誤碼查文案顯示，回到登入頁；網址參數已先清除，重新整理不會重送授權碼。

## Unverified

- `guest_ended` 的完整欄位，F1.3 依契約核對。
- Discord 已被其他帳號綁定時的錯誤碼，等後端移除合併流程後於 F1.5 依契約補上。
