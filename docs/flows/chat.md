---
description: 大廳、隊伍與公會聊天的發送、去重、歷史補齊、看房隊聊權限、在隊跨頁訂閱與右欄狀態保留的流程與業務規則；改聊天功能前先讀
covers:
  - src/features/messaging/
  - src/shared/realtime/
doc_type: flow
---

# 大廳、隊伍與公會聊天

## Trigger

- 使用者在大廳、隊伍房或公會首頁送出聊天訊息。
- 收到 `chat.message_created`、`system.resync`，或 WebSocket 重連。
- 帳號加入隊伍（開始跨頁訂閱隊聊）。

## Steps

- 送出：輸入框 > 產生 `client_msg_id` > 列表先顯示待確認訊息 > `RealtimeClient` 送 `chat.send` > `ack` 或 `error`
- 接收：`chat.message_created` > `messaging` 的 `events.ts` > 以 `client_msg_id` 去重 > 直接寫入聊天查詢快取
- 補齊：重連或 `system.resync` > 以 `GET /lobby/messages`、`GET /parties/{partyId}/messages`、`GET /guilds/{guildId}/messages` 補回歷史

## Business rules

- 〔前端〕聊天只用 WebSocket `chat.send` 送出，帶 UUID `client_msg_id` → 送出時先顯示待確認訊息；斷線重送沿用同一個 `client_msg_id`。
- 〔前端〕收到 `chat.message_created` → 以 `client_msg_id` 去重並直接寫入查詢快取，不重讀 REST；重連或 `system.resync` 後，在隨機延遲 0–5 秒後才以 REST 補齊歷史，避免所有連線同一秒重讀。
- 〔後端〕大廳、隊伍與私訊的純文字訊息只有空白時，不儲存、不廣播，也不計入發言頻率。收到不含 `data` 的 `ack` 時，前端移除該則待確認訊息。公會聊天使用 `body_html`，清理後沒有可見文字會回 `REQUEST_VALIDATION_FAILED`，例如 `<p>&nbsp;</p>`。
- 〔後端〕公會聊天歷史只回傳近 7 天的訊息，前端依後端游標分頁。
- 〔共用〕純文字訊息去掉前後空白後為空字串 → 不送出，也不顯示待確認訊息；有其他文字時送出原文。例子：`"   "` → 不送出；`" 嗨 "` → 送出 `" 嗨 "`。
- 〔後端〕訪客能否在大廳發言 → 以後端錯誤碼為準；前端依錯誤碼引導建立訪客或登入。
- 〔後端〕[主動進房](party-join.md)後，公開的一般及快速隊伍都支援看房隊聊。開放房或進房時通過密碼驗證 → 有資格的會員與訪客可收發。審核房、隱藏房及公會隊伍僅限在隊者。
- 〔前端〕`viewer.is_visitor` 只代表看房身分。預覽、單獨驗密碼或送出申請都不開啟隊聊，讀取歷史、訂閱 `party:{id}:chat` 和發言依後端各自的授權結果處理。
- 〔後端〕看房者從進房時最新訊息的下一則開始讀取。例如進房時最新編號為 10，歷史與即時訊息都從 11 開始。轉為隊員時沿用原起點，不補發進房前的訊息。
- 〔前端〕還沒入隊時，房間頁不顯示隊伍聊天，桌機右欄維持大廳聊天。看房不新增永久隊聊入口。同頁切換對話保留看房資格，看房者離房時送出離房請求。轉為正式隊員時接續既有訂閱，不重複收訊。
- 〔後端〕離房、換密碼、改審核、隱藏、關團或身分失效 → 看房者停止收發。改審核僅撤銷隊聊，隱藏時也撤銷狀態訂閱。兩者均保留看房紀錄，恢復開放後須重新進房才取得新的隊聊起點。
- 〔前端〕收到 `subscription.revoked` → 依 [撤銷範圍](../conventions/backend-contract.md)移除訂閱，清除失去資格的隊聊內容並重讀詳情。重連或 `system.resync` 後重新確認訂閱資格，不補回失去資格期間的訊息。
- 〔前端〕帳號仍在隊期間 → 由掛在 `src/routes/__root.tsx` 的跨頁訂閱元件持續訂閱 `party:{id}:chat`，不論在哪個頁面；不在該房頁面時顯示房外新訊息提示（後端每則隊聊只發布一次，不另送房外提示）。
- 〔前端〕左側點選頻道、進入隊伍房、在隊員列或線上成員列點「私訊」→ 桌機右欄直接切換到目標對話。
- 〔前端〕在隊伍房切換空位招募開關、調整條件或切換視圖 → 保留目前右欄對話、未送出草稿與捲動位置；手機版透過抽屜或對應視圖切換，共用同一份草稿。

## Failure modes

- 送出後未收到 `ack` 就斷線 → 重連並確認仍有發言資格後，以同一個 `client_msg_id` 重送；後端回 `MESSAGING_CHAT_CLIENT_ID_CONFLICT` 時以已存在的訊息為準。
- 訊息內容超過字數限制時回 `MESSAGING_CHAT_MESSAGE_TOO_LONG`，WebSocket 訊框過大才會以 1009 關閉。兩者都提示內容過長並保留草稿。
- 發言過於頻繁 → WebSocket 錯誤帶 `retry_after`，倒數後才可再送。

## Unverified

- 訪客在大廳發言的具體限制，F2.4 依契約與錯誤碼核對。
