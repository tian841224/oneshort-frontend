---
description: 延遲建立訪客、代碼＋PIN 與 Discord 登入、session 異動、401／403 與退出訪客身分的流程與業務規則；改登入或身分流程前先讀
covers:
  - src/features/identity/
  - src/shared/api/
doc_type: flow
---

# 訪客、登入與 session

## Trigger

- 使用者第一次做需要身分的操作（建房、申請、進房隊聊、大廳發言、發起私訊）。
- 使用者在 `/auth/login` 登入或註冊，或從 Discord 回到 `/auth/discord/callback`。
- 訪客選擇退出，或準備登入另一個帳號。
- 任何 API 回應帶 `X-Oneshort-Session: changed`，或回 401／403。

## Steps

- 站內：需要身分的操作 > `identity` 開啟「建立訪客或登入」對話框 > `POST /guest-sessions` 或 `POST /auth/quick-login` > `shared/api` 偵測 `X-Oneshort-Session: changed`，發出 `changed` 事件並通知其他分頁 > `identity` 讓 `/me` 失效、`RealtimeClient` 重建 > 接續原操作
- Discord 登入或綁定 > `GET /auth/discord/authorize` 帶 `intent=login` 或 `intent=link` > 整頁前往回應中的 `authorize_url` > 回到 `/auth/discord/callback` > 讀取 `code`、`state` 並立即清除網址參數 > 依發起授權時的用途完成[後端請求](../conventions/backend-contract.md)。
  - 登入（`intent=login`）> `GET /auth/discord/callback` 成功 > 依驗證過的 `returnTo` 回到原頁面。
  - 綁定（`intent=link`）> `POST /me/identities/discord` 成功 > 依驗證過的 `returnTo` 回到原綁定入口，顯示更新後的綁定狀態。
- 退出訪客 > 確認影響 > `POST /auth/logout` > 重新讀取 `/me`，更新為未登入
- session 失效：401 `ACCESS_SESSION_REQUIRED` 或 WebSocket 4401 > `shared/api` 依 [architecture](../architecture.md) 的 session 事件規則分類為 `changed` 或 `expired` > `identity` 讓 `/me` 失效重讀；只有 `expired` 開啟登入對話框

## Business rules

- 〔前端〕進站、瀏覽大廳、篩選房間、看公開詳情 → 不建立訪客，也不要求身分。
- 〔前端〕未登入時進入需要 session 的頁面（例如 `/me/applications`、`/notifications`）→ 頁面顯示「建立訪客或登入」的引導，不送出需要 session 的讀取，也不自動開對話框。
- 〔前端〕匿名使用者按大廳右上角的「登入」，或第一次觸發需要身分的操作時，在原畫面開啟「選擇加入方式」視窗。保留 Discord 登入、快速登入與訪客體驗入口，尚未提供的方式先停用。匿名使用者按「私訊」時直接開啟共用建角視窗。
- 〔共用〕建立訪客只需暱稱、職業與等級，免填登入用的角色代碼與遊戲用的[玩家代碼](characters.md)。暱稱原文為 1 至 20 個 Unicode 碼位，去掉前後空白後不能為空。20 個「🌙」可以送出，在 20 字前加一個空白則超長。職業須從主檔選取，編號 `0` 的初心者有效，尚未選取或主檔沒有該職業時不能送出。等級限 1 至 200 的整數，1 和 200 有效，0、1.5 及 201 無效。
- 〔前端〕建角期間保留原畫面、篩選條件、捲動位置與操作對象。取消就回到原處，不接續操作。建立成功後重讀 `/me`，確認訪客的帳號及角色與建立回應一致後，交由來源重讀原目標並接續操作。身分未確認時只重試讀取，不重送建立。若已切換至其他帳號或角色，停止接續原操作。
- 〔前端〕站內代碼登入完成後關閉對話框，接續原操作。
- 〔前端〕訪客用快速註冊或 Discord 原地升級時，都先帶入原角色的名稱、職業與等級，讓本人確認或修改，補齊缺少的[玩家代碼](characters.md)。登入既有會員時不把訪客角色資料帶到另一個帳號。
- 〔後端〕Discord 先辨認帳號。需要升級時短暫保留本次授權，完成前仍為訪客。〔前端〕確定需要升級才要求補填，玩家代碼重複時可在有效期限內直接修正重送，不重走 Discord 授權。授權過期則引導重新授權。玩家代碼不放入網址、OAuth 參數或公開資料。升級步驟待同步後端契約。
- 〔前端〕發起 Discord 登入時，`returnTo` 指向原頁面。發起綁定時，`returnTo` 指向原綁定入口。完成授權後不自動重送原本的寫入。
- 〔前端〕依 `returnTo` 返回時，先依[返回位置規則](../conventions/security.md)驗證站內路徑。缺少或不合法時回首頁 `/`，例如 `//example.com` 不可作為返回位置。
- 〔後端〕訪客做會員操作 → 403 `ACCESS_MEMBER_REQUIRED`；前端顯示升級引導（代碼＋PIN 註冊或綁定 Discord），不顯示一般錯誤。
- 〔後端〕session 不存在或過期 → 401 `ACCESS_SESSION_REQUIRED`（WebSocket 為 4401）。
- 〔前端〕使用者觸發的寫入（送出、建立、申請等）回 401 `ACCESS_SESSION_REQUIRED` → 開啟登入對話框；`GET /me` 回 401、其他讀取或自動送出的背景寫入回 401 `ACCESS_SESSION_REQUIRED`，或 WebSocket 以 4401 關閉 → 只把身分狀態更新為未登入，不打斷使用者；錯誤碼不是 `ACCESS_SESSION_REQUIRED` 的 401 依該錯誤碼的文案處理，不影響身分狀態。分類的實作方式見 [architecture](../architecture.md)。
- 〔前端〕退出訪客身分前顯示確認視窗，告知「退出訪客身分後，你會離開目前的隊伍，訪客資料也不會保留。」取消就留在原畫面，不送出請求。確認退出後不再顯示完成提示、離隊明細或取消申請筆數。
- 〔前端〕訪客要登入其他帳號時，在登入前告知相同影響。若登入前還無法判斷會登入既有帳號或原地升級，提示以「若登入其他帳號」開頭。確定為原地升級時保留訪客資料，不顯示退出確認。
- 〔後端〕PIN 連續輸入錯誤 → 429 並帶 `Retry-After`；前端倒數結束前停用送出，不自動重送。
- 〔後端〕登入的對象是帳號：代碼對應的角色已停用時，PIN 正確就照樣登入，但回應與 `/me` 的 `character` 為 `null`（Discord 帳號沒有啟用角色時同樣為 `null`）→ 前端引導重新啟用角色（`PATCH /me/characters/{characterId}`，`is_active=true`）後再切換到該角色，或建立角色，不把沒有目前角色當成錯誤。快速登入不再回 `IDENTITY_CHARACTER_UNAVAILABLE`。
- 〔後端〕能否綁定、解除 Discord → 以後端回應為準。解除綁定須帳號有 PIN 且至少一個有代碼的角色（已停用的也算），否則回 409 `IDENTITY_LAST_LOGIN_METHOD`。
- 〔後端〕綁定 Discord 回 409 `IDENTITY_DISCORD_TAKEN` 時，提示「這個 Discord 已綁定其他帳號，請先到原帳號解除綁定」。409 `IDENTITY_DISCORD_ALREADY_LINKED` 則代表目前帳號已綁定其他 Discord。兩者都按錯誤碼顯示文案，尚無對應文案時使用 `detail`。不提供帳號合併或預覽。

## Failure modes

- 站內操作途中 session 過期 → 依 401 重新登入；站內完成後若重送原操作，只有宣告 `Idempotency-Key` 的路由才沿用原鍵。
- 另一個分頁登入、登出或變更既有 PIN → 本分頁經 `BroadcastChannel` 收到通知，讓 `/me` 失效並重建 WebSocket（[backend-contract](../conventions/backend-contract.md)）。
- Discord 登入回呼失敗（`intent=login`）→ 回到登入頁 `/auth/login`，顯示錯誤碼對應的文案。
- Discord 綁定回呼失敗（`intent=link`）→ 依驗證過的 `returnTo` 回到原綁定入口，顯示錯誤碼對應的文案。返回位置無效時在首頁顯示錯誤。
- 兩種回呼都在送出請求前清除網址參數，重新整理不會再次送出授權碼。

## Unverified

none
