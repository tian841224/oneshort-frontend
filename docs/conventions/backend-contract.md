---
description: 前端必須照後端行為處理的跨功能規則：session、錯誤碼、冪等、限流、失去資格、文字渲染、時間、分頁與 WebSocket；呼叫 API 或處理即時事件前先讀
covers:
  - src/shared/api/
  - src/shared/realtime/
  - src/shared/text/
  - src/shared/time/
  - src/features/
doc_type: module
---

# 後端契約的前端處理慣例

## Responsibility

規定前端在每個功能都要一致遵守的後端行為對應方式。業務規則本身（隊伍、公會等）由後端決定，前端以 API 回應與錯誤碼為準，不在這裡重述。

## Entrypoints

- [契約來源與版本](../../src/contract/source.json)、[OpenAPI 快照](../../src/contract/openapi.json)及[同步與檢查方式](../decisions/contract-from-backend-openapi.md)。

## Flow

**串接前核對版本**

1. 先把要驗收的操作對到 [功能流程](../flows/README.md)和指定後端版本的路由。一起核對請求、成功與失敗回應、欄位限制和身分變化。例如快速登入和註冊共用同一路徑，仍須分別驗證 `intent`，並區分登入用的 `account_name` 和公開的 `player_code`。
2. 比對 `source.json` 的 `commit`、預計串接的提交和本機驗收後端的版本。`pnpm contract:check` 只查本機一致性，無法發現後端另有新版。若欄位尚未匯出或需求與契約衝突，列出受阻的操作和缺少的欄位，先驗證不受影響的部分。不要手補型別或拿舊版結果驗收新版。
3. 取得指定版本後，以 `pnpm contract:sync --commit <sha>` 同步。從契約差異回查 API 呼叫、表單預檢、測試資料、MSW 回應和錯誤畫面，再用同版後端驗證受影響的操作。標有 `x-oneshort-mounted: false` 的路由尚未開放，`x-oneshort-dev: true` 只供測試。

## Shared state

- 身分：`GET /me` 的查詢資料是全站唯一的身分來源。`src/shared/api` 依回應標頭、錯誤碼、跨分頁通知與 WebSocket 4401 發出帶原因（`changed`／`expired`／`member-required`）的 session 事件。身分可能改變時，`identity` 讓它失效，`src/shared/realtime` 換一條連線（[architecture](../architecture.md)）。
- 連線：全站唯一的 `RealtimeClient` 與它的房間訂閱表。

## Invariants and gotchas

**Session 與身分**

- 未登入：互動前已知未登入時，在 UI 層先開啟登入或建立訪客對話框，站內完成後繼續原操作；若操作途中 session 過期而回 401 `ACCESS_SESSION_REQUIRED` → 依 [architecture](../architecture.md) 的 session 事件規則處理（只有使用者觸發的操作會開登入對話框），僅站內建立訪客或快速登入完成後視情況重送原操作，Discord 整頁跳轉後不自動重送原寫入。
- 訪客做會員操作：403 `ACCESS_MEMBER_REQUIRED` → `src/shared/api` 發出 `member-required`，由 `identity` 開啟快速登入並說明原因，不顯示一般錯誤。
- token 換發或清除：回應帶 `X-Oneshort-Session: changed`（登入、建立訪客、升級、登出，以及變更既有 PIN）→ 重抓 `/me` 並重建 WebSocket。首次設定 PIN、滑動延展與切換目前角色都不帶這個標頭，也不需要重建 WebSocket。
- 多分頁：cookie 由所有分頁共用，但每個分頁各有自己的 `/me` 快取與 WebSocket。任一分頁偵測到 `X-Oneshort-Session: changed` 時，經 `BroadcastChannel`（頻道名固定，例如 `oneshort-session`）通知其他分頁；收到通知的分頁讓 `/me` 失效並重建 WebSocket。訊息只帶「已變更」，不帶任何資料。
- 跨來源標頭與 cookie 前提：前後端為同站跨來源（含本機 `localhost:3000` ↔ `localhost:8080`），後端 CORS 須於 `Access-Control-Expose-Headers` 暴露 `X-Oneshort-Session`、`Retry-After` 與 `Idempotent-Replayed`，前端才讀得到這些標頭；cookie 的 `SameSite` 須容許跨子網域與本機跨埠攜帶。
- 本機 session 驗收使用 HTTPS。API 與 WSS 握手只允許 `https://localhost:3000` 來源。瀏覽器必須能儲存及送出後端核發的 `Secure`、`HttpOnly` cookie，前端不改寫 cookie。
- 快速登入與 Discord 登入的 `guest_ended` 可為 `null`，有值時只包含是否離隊 `left_party` 與取消申請筆數 `cancelled_applications`。前端依[身分流程](../flows/identity-session.md)在登入其他帳號前告知影響，不以回應觸發事後提示。
- 不在進站時就建立訪客；第一次需要身分的操作才走「建立訪客或登入」流程。
- 快速登入與註冊共用 `POST /auth/quick-login`，不帶 `Idempotency-Key`。`intent`、`account_name` 和 `pin` 必填。登入送 `intent=login`，註冊送 `intent=register`。未登入者註冊只建立帳號。只有訪客原地升級附加 `name`、`player_code`、`job_class_id` 與 `level`。只有註冊時使用 `GET /auth/quick-login/status`，查詢參數與回應皆以 `account_name` 表示登入帳號。狀態為 `AVAILABLE` 或 `REQUIRES_PIN`。格式錯誤與帳號占用分別回 `IDENTITY_ACCOUNT_NAME_INVALID`、`IDENTITY_ACCOUNT_NAME_TAKEN`。狀態不保證送出時可用，依後端回應處理。
- 快速登入和 Discord 登入的 `character` 可為 `null`。登入帳號 `account_name` 僅本人可透過 `GET /me` 讀取，不用於角色顯示。角色名稱搭配遊戲角色代碼 `player_code`，沒有代碼則只顯示名稱。
- 會員建角以 `POST /me/characters` 傳送 `name`、`player_code`、`job_class_id`、`level` 及 `Idempotency-Key`。首隻角色建立成功後重讀 `/me` 及 `GET /me/characters`，不另呼叫 `PATCH /me/session`。
- Discord 登入回呼若回 202，尚未完成升級。`upgrade_id` 與 `upgrade_expires_at` 用於確認流程，須在有效期內以原訪客 session 和授權 cookie 呼叫 `POST /auth/discord/upgrade`，送出 `upgrade_id` 和四個角色資料欄位。一般代碼重複可更正後重送，封禁例外見[身分流程](../flows/identity-session.md)。
- Discord 回呼頁讀取並清除網址上的 `code`、`state` 後，以 `credentials: 'include'` 完成授權。登入時將兩欄放在 `GET /auth/discord/callback` 的查詢參數，綁定時則放在 `POST /me/identities/discord` 的 JSON 本文。state 與 PKCE 的 cookie 在後端網域，前端不讀寫。成功後依驗證過的 `returnTo` 返回。登入失敗回登入頁，綁定失敗回原頁面說明，詳見[登入與綁定流程](../flows/identity-session.md)。

**錯誤與重試**

- 錯誤格式是 problem+json：`ApiError` 保留 `status`、`code`、`detail` 與欄位級驗證錯誤 `errors`（型別取自 `src/contract/`）；文案以 `code` 查 `src/shared/i18n`，查無時顯示 `detail`。不以 HTTP 狀態碼或 `detail` 文字做業務判斷。`src/shared/api` 的 client 對非 2xx 回應丟出 `ApiError`、對網路失敗丟出 `NetworkError`（請求被取消時保留原本的 `AbortError`）；顯示文字一律經 `errorMessage()`。
- 409 版本衝突（例如整隊編輯 `PUT /parties/{id}`）→ 重讀詳情，保留使用者的編輯內容並標示衝突處，讓使用者重送。
- 429 → 依 `Retry-After`（WebSocket 錯誤為 `retry_after`）倒數後才可重試，不自動連續重送。聊天訊息例外，等待後以同一個 `client_msg_id` 自動重送，見 [chat](../flows/chat.md)。隊伍與隊聊的讀取在倒數結束後自動補讀一次，見 [party-join](../flows/party-join.md)。
- 404 `PARTY_IDLE_ACTION_EXPIRED` → 靜默關閉閒置提醒。
- 有 session 的寫入帶 `Idempotency-Key`（UUID），契約沒有宣告這個參數的路由不帶（例如登出、`PUT /me/pin` 與 `POST /dev/sessions`）：每次使用者意圖產生一把（`useIdempotencyKey()`，同一個元件能送出多種操作時用 `useIntentKey()`，以操作內容分辨是否為同一次意圖），請求結束後呼叫 `settle()`（成功不帶參數，失敗帶錯誤）決定下一次送出用哪一把。後端處理完的請求不論成功或錯誤，24 小時內同一把鍵重送都只會重放第一次的結果，所以只有後端沒記錄結果，或前端沒取得結果時沿用：網路失敗（沒收到回應，含請求被取消）、收到成功的標頭但讀不到需要的內容、不是重放的 5xx 與 429、401 `ACCESS_SESSION_REQUIRED`（重新登入後重送）、409 `REQUEST_IN_PROGRESS`；成功（指已讀到需要的內容）、其他 4xx（驗證失敗、業務衝突、`IDEMPOTENCY_KEY_MISMATCH`）與帶 `Idempotent-Replayed: true` 的錯誤換新。例如建房回 409 `PARTY_ACTIVITY_CONFLICT` 後，排除衝突再送用新的鍵；建房時網路斷線，重送沿用同一把，後端若已建立會回同一個結果。回 409 `REQUEST_IN_PROGRESS` 時改為重讀資源現況，隊伍的三種編輯視窗例外，見[房間管理](../flows/party-room.md)。
- 契約宣告（`OS-38`）：支援冪等的寫入操作有選填的 header parameter `Idempotency-Key`（UUID）；冪等重放的回應帶 `Idempotent-Replayed: true`；登入、登出、建立訪客、Discord 回呼與升級，以及 `PUT /me/pin` 的回應宣告 `X-Oneshort-Session: changed`，冪等重放的回應不帶；429 與 503 回應宣告 `Retry-After`（秒數，伺服器能估計時才附上）。`X-Oneshort-Session`、`Retry-After` 與 `Idempotent-Replayed` 由 `src/shared/api` 的 middleware 統一讀取，各功能不自己讀；`Idempotency-Key` 由各功能以 `useIdempotencyKey()` 取得後放進請求的 `params.header`，middleware 不自動加上。
- 4xx 不重試：讀取遇到 4xx（含 401、403、404、409、429）不自動重試，依各錯誤碼的規則處理；429 依上述規則倒數。
- 5xx 與網路失敗：503 帶有效 `Retry-After` 時和 429 一樣倒數，期限內不重送。其餘 5xx 與網路錯誤的讀取由 TanStack Query 重試，最後顯示可重試的錯誤狀態。寫入不自動重試，在原視窗顯示錯誤，視窗仍開著時保留已輸入的內容，讓使用者手動重送（見下方「沒收到結果不當成沒送出」）。畫面呈現方式見 [ui-quality](ui-quality.md)。
- 離線：瀏覽器 `offline` 時顯示全站離線提示並暫停寫入按鈕；恢復連線後讓查詢失效並重建 WebSocket。

**失去資格、舊回覆與沒收到結果**

各功能的細節寫在 [flows](../flows/README.md)。每條最後列出要測的兩面。

- **失去資格就撤下**：前端得知本人失去某項資格時，立即撤下需要這項資格的資料與操作，不等重讀完成。
  - 範圍：資格指登入、公會會籍與職務，以及房間的在隊、管理與看房。得知的時機只有四種：後端以失去資格為由拒絕、收到撤銷或職務變動的推播、重讀結果已沒有這項資格，以及本人的操作成功（例如離隊）。在這之前畫面留著舊內容不算違規，後端每次呼叫都會驗證。斷線、429 與 503 不代表失去資格，顯示錯誤或倒數即可。已送出的操作不中斷，照後端的結果說明。
  - 例子：幹部正在填寫婉拒原因時被降職 → 待審清單、「接受」「婉拒」與視窗立即消失，即使重讀失敗也不恢復。
  - 測試：得知失去資格後，重讀還沒回覆就已撤下。對照只有斷線或 429 時，不當成離會、降職或離隊。
- **只撤受影響的**：撤下的範圍限於失去資格的那間房、那個公會或那個帳號，其他房間、公會與對話維持原樣。
  - 範圍：同一間房分不出還能看哪些內容時，先收起整間再依重讀結果恢復。公開資料照常顯示。分不出屬於哪個公會的資料與尚未送出的進房，可以一併撤下，見[找房與加入](../flows/party-join.md)。
  - 例子：同時在甲、乙兩會，被移出甲會 → 甲會的隊伍、行事曆與聊天撤下，乙會的聊天草稿與已確認的公開房不變。只是降職時，甲會的成員聊天也保留。
  - 測試：甲會的內容已撤下。對照乙會與公開房的內容、輸入中的文字都還在。
- **舊回覆不蓋掉新狀態**：確認較新的狀態後，較早送出的請求即使較晚回覆，也不能讓畫面回到舊狀態。分不出先後時重讀。
  - 範圍：較新的狀態包含失去資格、重新入會、換帳號、寫入成功與較新的讀取。隊伍與公會會籍的讀取經 `readCurrent()` 或 `readCurrentItems()`，得知失去資格時呼叫 `outdateReads()`，回覆含有失去的資格就不採用並重讀。新增同類讀取時沿用這三個函式，不自行判斷先後。
  - 例子：甲會的房間詳情還在讀取時得知已離會 → 詳情之後才到也不顯示。
  - 測試：先確認新狀態，再放行舊回覆，畫面不變。對照期間沒有變動時，較慢的回覆照常採用。
- **倒數不因清除資料或重開畫面消失**：429 或 503 指定的等待期限和內容分開保存，撤下內容、關閉視窗或離開頁面後再回來，仍倒數剩餘的秒數。
  - 範圍：同一個分頁內的所有 REST 寫入（登出除外），以及目前身分、遊戲主檔、房間詳情與隊伍的私人資料、隊聊紀錄、公會的會籍與各分頁、通知清單的讀取。重新整理網頁，或離會後重新入會，可以重新計算。大廳與公會列表、角色清單、公會聊天紀錄與未讀數的期限只跟著查詢快取，快取清除後不保留。聊天發言的倒數見[聊天](../flows/chat.md)。
  - 倒數只限制後端限制的那一類操作或那一份資料，共用範圍依各流程。通知的清單、寫入與其他讀取各自計算，不共用。
  - 例子：房間詳情要求等 600 秒，離開六分鐘後再開 → 仍須等 240 秒，其他房間照常讀取。
  - 測試：撤下內容或重開後仍繼續倒數，期限內沒有送出請求。對照不共用期限的資料與操作照常使用。
- **沒收到結果不當成沒送出**：帶 `Idempotency-Key` 的寫入沒收到結果時，後端可能已經完成。原視窗還開著且內容沒變時，再按一次沿用同一把鍵，不會重複建立。
  - 範圍：沒收到結果指網路失敗、請求被取消、不是重放的 5xx、409 `REQUEST_IN_PROGRESS`，以及收到成功的標頭但讀不到需要的內容。畫面說明連線失敗或沒有收到結果，不說成沒有送出，也不自動重送。429 與其他 4xx 是確定的結果，鍵是否沿用依上方的冪等鍵規則。
  - 不要求保留草稿：關閉視窗、離開頁面、重新整理或重新核對身分後，內容可以消失。重新填寫就是新的操作，先前那次其實已完成時可能多一筆。流程另外寫明要保留的，依該流程。
  - 例子：房間已建好但回應中斷 → 留在視窗說明連線失敗，再按一次「建立房間」就進入同一間。後端其實沒收到時，這一次直接建立。
  - 測試：後端完成後中斷回應，或回傳成功的標頭但內容讀不到，原視窗的輸入維持原樣，再按一次送出相同的內容與鍵，只有一筆結果。對照後端明確拒絕（例如 409 `PARTY_ACTIVITY_CONFLICT`）後再按，換新的鍵。

**文字與資料格式**

- 純文字欄位不做 HTML 跳脫，前後空白依各欄位規格處理（大廳與隊伍聊天保留原文），以 React 文字節點顯示；前端不做 HTML 反跳脫。
- 公會的 `description_html` 和 `body_html` 已由後端白名單清洗，仍只經 `src/shared/text` 的 HTML 元件顯示。
- 系統公告是最多 4000 字的 Markdown：以不允許原始 HTML 的方式渲染，圖片不渲染、只顯示替代文字；列表依回傳順序顯示，不依 `pinned` 重新分組。
- Discord ID 等大數字 ID 以字串回傳，一律當字串處理。
- 列表回應格式為 `{items, next_cursor}`。支援分頁的列表使用共用的無限捲動 hook，將非空的 `next_cursor` 原樣帶入下一頁的 `cursor` 參數，不解析其內容。[遊戲主檔](../modules/catalog.md)不分頁，`next_cursor` 固定為 `null`。
- 時間是 ISO 8601（UTC）；顯示、輸入與「每日／每週」都換算成 `Asia/Taipei`。

**WebSocket**

- 伺服器訊息格式 `{id, room, type, data, ts}`；客戶端操作 `subscribe`、`unsubscribe`、`chat.send`，以 `ref` 對應 `ack` 或 `error`。
- 連線後伺服器自動訂閱 `broadcast` 與本人的 `account:{id}`；其他房間依頁面訂閱，重連後要重送。
- 關閉碼：4401 視同 session 失效，`shared/realtime` 呼叫 `shared/api` 的通知函式發出 `changed` 事件（[architecture](../architecture.md)）；4429、1013 退避重連。session 失效後重連會以匿名身分連上，不會再次收到 4401。1009 表示訊息過大，提示內容過長。
- 錯誤 `SYSTEM_SESSION_VERIFYING`（`retry_after: 1`）不是登出，稍後重送訂閱。
- 已登入者訂閱私密房間有頻率限制（同帳號所有連線共用，每秒 10 次、可突發 30 次）；超過時該筆 `subscribe` 回錯誤 `REQUEST_RATE_LIMITED` 並帶 `retry_after`，依秒數等待後只重送被拒的訂閱，不斷線重連。重連後一次重送的私密房間應遠少於 30 個；公開房間與匿名連線不受此限。
- 頁面第一次訂閱房間成功後，補讀一次該房間對應的資料：資料與連線同時開始載入，訂閱成功前的變動收不到事件（`useRealtimeRoom` 的 `onJoined`）。
- 收到 `system.resync` 或重連後：立即重新訂閱私密房間，再隨機延遲 0–5 秒後讓查詢失效重讀，避免所有連線同一秒重讀。
- 收到 `subscription.revoked`：資料可能帶 `room`、`rooms` 或 `room_prefixes`，三者都要處理；移除符合的房間訂閱（`room_prefixes` 以前綴比對），相關頁面重讀詳情以反映失去的資格。
- 每個帳號最多 10 條 WebSocket，每個分頁一條。超過時後端在握手回 HTTP 429，瀏覽器讀不到狀態碼，只收到關閉碼 1006，無法和網路失敗區分。連線被拒或以 4429 關閉時退避重連；連續失敗 5 次時顯示「開啟的分頁過多，即時更新已暫停」，分頁回到前景（`visibilitychange`）時再嘗試，背景分頁不持續重連。
- 聊天只能用 `chat.send` 發送，帶 `client_msg_id`（UUID）；送出時先顯示待確認訊息，斷線重送時沿用同一個 ID。`chat.message_created` 不帶 `client_msg_id`，列表以 `message_id` 去重。大廳與隊伍訊框上限 8 KiB，公會為 128 KiB，超過時後端以 1009 關閉連線，送出前先檢查。公會訊息送出前去除前後空白，將一般文字轉成 `body_html`，不送出只有空白的內容。大廳與隊伍只有空白的訊息，後端回不含 `data` 的 `ack`，前端移除該則待確認訊息（[chat](../flows/chat.md)）。
- 站內通知類型 `party.status_changed` 已從契約移除（後端從未寫入這種通知），通知列表不需處理；同名的即時事件 `party.status_changed` 不受影響。
- 帳號仍在隊期間持續訂閱 `party:{id}:chat`，不論在哪個頁面。

## Unverified

- `src/shared/api` 的單元測試涵蓋錯誤、session 事件、冪等鍵與重試。F0.6 已在三種裝置以本機 HTTPS 驗證建立測試 session 與讀取 `/me`。其餘操作仍須在各功能實作時做端對端驗收。
