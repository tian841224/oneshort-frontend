---
description: messaging 模組的定位、契約範圍、右欄面板狀態拆層與技術限制；實作聊天、私訊或通知中心前先讀（業務規則見 docs/flows/chat.md、direct-messages.md、notifications.md）
covers:
  - src/features/messaging/
doc_type: module
---

# `features/messaging` — 聊天與站內通知

## Responsibility

- 負責：大廳、隊伍、公會聊天，在隊期間的跨頁隊聊訂閱，一對一私訊，右欄聊天容器與切換介面，站內通知清單、已讀、清除與未讀數。
- 不負責：底層 WebSocket 連線與重連（`src/shared/realtime`）、隊伍或公會的成員資格。
- 業務規則：[chat](../flows/chat.md)、[direct-messages](../flows/direct-messages.md)、[notifications](../flows/notifications.md)。

## Entrypoints

| 類型 | 項目 | 備註 |
|---|---|---|
| 路由 | `/messages`；桌機右欄與通知中心掛在 `src/routes/__root.tsx` | 通知中心沒有自己的路由 |
| 聊天歷史 | `GET /lobby/messages`、`GET /parties/{partyId}/messages`、`GET /guilds/{guildId}/messages` | 發送只走 WebSocket `chat.send` |
| 私訊 | `GET`／`POST /me/direct-rooms`、`DELETE /me/direct-rooms/{roomId}`、`GET /me/direct-rooms/{roomId}/messages`、`PATCH /me/direct-rooms/{roomId}/read` | 契約標 `x-oneshort-mounted: false` |
| 通知 | `GET`／`PATCH`／`DELETE /me/notifications`、`GET /me/notifications/unread-count`、`PATCH /me/notifications/{notificationId}` | 不使用單筆的 `DELETE` 與 `/me/notification-preferences`。閒置提醒由 [party](party.md) 自行讀取列表 |
| 即時事件 | `chat.message_created`、`direct.room_changed`、`notification.created`、`character.updated`、`subscription.revoked` | 訂閱 `lobby`、`party:{id}:chat`、`guild:{id}`、`direct:{roomId}`、`account:{id}`（自動） |
| 對其他模組 | 聊天元件 `ChatPanel` | 由 `index.ts` 匯出，`src/routes/-community.tsx` 整合大廳、隊伍、公會聊天、切換清單、未讀數與被 tag 的則數。所在隊伍由 `party` 的 `useJoinedParties` 提供，公會會籍由 `guild` 的 `useChatGuilds` 提供。私訊入口於 F5.2 加入 |
| 對其他模組 | 通知中心 `NotificationCenter` | 由 `index.ts` 匯出，`src/routes/-notifications.tsx` 使用。能否進房與前往房間由 `party` 的 `useCheckParty`、`useEnterParty` 提供 |

## Flow

- 送出：`composer.tsx` > `conversation.tsx` 檢查身分與內容 > `hooks/use-outbox.ts` > `queries.ts` 的 `useSendMessage` > `api.ts` 的 `sendMessage` > `src/shared/realtime` 的 `sendChat`。
- 回覆處理隨聊天室載入。`useSendMessage` 收到發送確認後更新聊天快取，訊息編號衝突時重讀紀錄。`useOutbox` 管理待送訊息、重送與退回草稿。`api.ts` 將錯誤轉為 `ApiError` 交回聊天室，收到 `ACCESS_SESSION_REQUIRED` 時再呼叫 `notifySessionExpired()`。
- 接收：`chat.message_created` > `events.ts` > 去重後寫入聊天查詢快取
- 角色更新：`character.updated` > `events.ts` > 紀錄中有這個角色說過或被 tag 的訊息時重讀
- 載入：`src/routes/__root.tsx` > `-community-panel.tsx` > 動態載入 `-community.tsx` > `ChatPanel` > 每個聊天室一個 `Conversation`
- 全站 `ChatPanel` 在桌機右欄及手機底部「聊天」共用同一套聊天室清單。只有在清單選取公會時才切換至該公會。瀏覽公會或切換文字分頁時，保留目前的對話與草稿。
- 公會聊天用 `body_html`，純文字先轉義並保留換行，顯示前再經 `GuildHtml` 清理。
- 大廳與隊伍的 tag：`message-list.tsx` 點選訊息 > `rules.ts` 的 `tagSender` 把「@名稱」與發言者放進草稿 > `editDraft` 在文字不再包含「@名稱」時取消 > 送出時帶 `mention_character_id`
- 通知：`src/routes/__root.tsx` > `-notifications.tsx` > `NotificationCenter`（鈴鐺、未讀數與外框）> 打開時動態載入 `notification-panel.tsx` > `notification-content.ts` 把各類通知轉成圖示、說明與房間
- 未讀與被 tag：`hooks/use-unread.ts` 比對每個聊天室的快取與看過的最大 `message_id`（訊息依抵達順序排列，最後一則不一定最新）> `chat-list.tsx` 顯示。手機分頁上的總數以 portal 放進 `AppShell` 提供的位置

## Shared state

- 聊天查詢鍵以 `['messaging', 'chat', room]` 為起點，隊伍另加讀取的帳號，公會另加帳號和入會時間（`['messaging', 'chat', room, accountId, joinedAt]`）。這兩類聊天沒有畫面使用後立即丟棄（`gcTime: 0`）。私訊 `['messaging', 'direct', ...]`。
- `notification-list/queries.ts` 定義清單 `['messaging', 'notifications', 'list', accountId]`，`notifications.ts` 定義未讀數 `['messaging', 'notifications', 'unread-count', accountId]`，寫入結束或收到事件時一起失效。兩者沒有畫面使用後立即丟棄（`gcTime: 0`）。清單被限流時另外記住這次的錯誤與時間（`['messaging', 'notification-list-limit', accountId]`），重新展開時繼續倒數，不提早重讀。不以延長 `gcTime` 保留清單：同一個查詢的 `gcTime` 只能延長，限流結束後也不會恢復，而且重新展開時會在確認帳號前就顯示。
- 草稿、還沒有結果的訊息與捲動位置都是 `Conversation` 的元件狀態。切換聊天室，或 `AppShell` 切換頁面、預覽房間卡、手機切換分頁時都只隱藏，不卸載，因此都會保留。
- 隊聊的歷史與訂閱使用[隊伍模組](party.md)的 `readPartyMessages` 與 `PartySubscription`，遭拒時由隊伍模組撤下對話並核對在隊資格，不在這裡判斷。公會聊天的歷史或訂閱遭拒時，由 `onGuildAccessLost` 通知公會模組。卸載時 `useChatHistory` 依帳號和房間清除聊天紀錄。發言遭拒則由 `useOutbox` 依頻道種類處理。
- 隊聊和公會聊天在身分核對失敗時取消歷史讀取，暫停接收新訊息。隊聊依帳號和房間保留歷史讀取期限，清除訊息或重新訂閱不會重設倒數，期限屆滿後自動補讀一次。
- 目前的聊天室與看過的最後一則是 `ChatPanel` 的元件狀態，只在這個分頁有效。隊伍與公會聊天在會籍有效期間持續掛載，因此同時負責跨頁訂閱。重新確認身分期間 `/me` 沒有資料，`-community.tsx` 沿用上一個帳號，`ChatPanel` 隱藏隊伍與公會聊天，也不讀取，確認換人或登出後才卸載。

## Invariants and gotchas

- 不引入全域狀態套件。
- 聊天的程式不能靜態匯入 `src/routes/__root.tsx`，否則會計入[首頁 JavaScript 大小](../conventions/ui-quality.md)。身分由 `-community-panel.tsx` 讀取後傳入，等下載完才讀取會多送一次 `/me`。手機登入後就下載，才能在開啟聊天前訂閱大廳、隊伍與公會聊天，並顯示未讀數與被 tag 的則數。未登入時第一次開啟聊天才下載。
- 通知中心只有鈴鐺、未讀數與外框隨首頁下載，清單在打開時才下載。`notification-copy.ts` 只放外框用到的文案，其餘放在 `copy.ts`，兩者不能合併，否則聊天的文案也會進首頁。
- 契約依通知的 `type` 定義 `data`。`notification-content.ts` 合併各類型用得到的欄位，格式不符時當作沒有，不影響整份清單。隊伍與公會名稱取自選填的 `party_title`、`guild_name`。
- 後端的 `DELETE /me/notifications` 只接受 `status=read`，因此全部清除要先標為已讀。
- 重送由兩層負責，都沿用同一個 `client_msg_id`。第一次送出就被限流時，由 `hooks/use-outbox.ts` 鎖定輸入框並倒數後重送。斷線重連、後端暫時無法確認身分，以及重送時又被限流，由 `src/shared/realtime` 等待後重送，不通知畫面。後端先扣發言額度才辨識重送，因此重送會被自己上一次的額度擋下。
- 重連及 `system.resync` 時，`useRealtimeReset` 會先暫停公會訊息重送。即時連線保留實際送出狀態和 `retry_after` 期限，移除舊回應的處理函式。核對帳號、`joined_at` 和目前角色都相同後，等重送期限到了才繼續。公會歷史及訂閱成功時的補讀都等到共用的隨機延遲結束。失去會籍或重新入會就卸載舊的 `Conversation`，移除選取狀態、歷史、草稿、未讀與待送訊息。
- 一般背景更新期間，`useChatGuilds` 依公會查詢的最新核對結果判斷能否發送。既有訂閱、對話及輸入焦點不變，畫面和即時連線都先暫停重送。同一條連線已送出的訊息仍接收確認或限流回覆。若已成功就不重送，若需等候則沿用新期限。收到本人入會審核結果時，`useMyGuilds` 立即重新查詢。取消或重建查詢時，舊清單不能恢復發送。
- 後端以收到訊息當下的目前角色發言。身分變更到連線換新之間，`sendChat` 不送出訊息。切換角色的請求進行中，`useIsSwitchingCharacter` 讓畫面停止送出與重送。沒收到切換結果或其他分頁切換角色時，前端不知道後端的目前角色，因此每則都帶畫面顯示的角色（`sender_character_id`）。後端回 `MESSAGING_CHAT_SENDER_MISMATCH` 時，`hooks/use-outbox.ts` 把還沒有結果的訊息全部交回輸入框，並重讀 `/me`。隊伍聊天的目前角色不在隊時，後端先回 `ACCESS_FORBIDDEN`，處理方式相同。
- 大廳與隊伍訊框上限為 8 KiB，公會為 128 KiB，超過時後端直接關閉連線。`rules.ts` 的 `isTooLong` 以整個請求的 JSON 計算，tag 與角色 ID 也算在內。
- 大廳與隊聊的歷史最多 100 則，不能往前翻頁，畫面最多保留 300 則，因此不使用虛擬捲動（[決策](../decisions/supplementary-dependencies.md)）。通知只保留 7 天，捲到底才多讀一頁，同樣不使用。公會聊天按游標往前讀取近 7 天內最新 100 則，`queries.ts` 依 `message_id` 去重並排序，`message-list.tsx` 在補入較早訊息後保留閱讀位置。私訊的游標分頁在實作時評估。
- 公會歷史重讀與往前翻頁重疊時，`refreshGuild` 在回應抵達後比對清單最早一筆和下一頁游標。新訊息讓分頁切點移動時，以已載入的最早一筆為界，保留使用者的翻頁進度。
- 公會會籍查詢的通知可能早於社群面板重新渲染。`useOutbox` 同步監聽身分查詢，暫停兩層重送計時器，恢復前先核對帳號與角色。首批歷史還沒讀完時，訊息列表也能單獨顯示待送內容。比對本人發言時排除首批中未收到推播的舊訊息。
- 訂閱補讀時若收到首批歷史已有的推播，合併時保留最新的 `initial.live`，讓未讀數與待送列使用相同的來源紀錄。
- 同分頁同帳號的通知寫入共用 TanStack Query 的 `scope`。輪到每筆操作時檢查最新等待期限，再於跨分頁鎖內核對帳號。限流期間排到的操作直接中止，倒數結束後由使用者重新操作。

## 開發內容與對照

| Roadmap | 內容 | YouTrack | 後端相依 |
|---|---|---|---|
| F2.3 | 通知中心、已讀、清除、未讀數 | `OS-13` | `OS-34`（已完成） |
| F2.4 | 大廳聊天、`client_msg_id` 重送、訊息去重、訪客發言 | `OS-12` | — |
| F3.7 | 隊伍聊天、聊天室切換、在隊跨頁訂閱與未讀數 | `OS-12` | `OS-30`（已實作） |
| F4.3 | 公會聊天（`body_html`） | `OS-17` | — |
| F5.2 | tag 發言人、核對發言角色（提前開發） | `OS-12` | `OS-80`（已完成） |
| F5.2 | 一對一私訊、右欄切換、離開狀態 | `OS-23`、`OS-24` | `OS-27`／`OS-28` 已完成，待後端掛載路由 |

## Unverified

- 大廳、隊伍、公會聊天與通知中心已完成。私訊尚無程式。
