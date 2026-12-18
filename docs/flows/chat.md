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
- 〔前端〕收到 `chat.message_created` → 以 `client_msg_id` 去重並直接寫入查詢快取，不重讀 REST；重連或 `system.resync` 後再以 REST 補齊歷史。
- 〔後端〕訪客能否在大廳發言 → 以後端錯誤碼為準；前端依錯誤碼引導建立訪客或登入。
- 〔後端〕未入隊時的隊聊權限依房間類型（待 `OS-30`）：
  - 開放房 → 有角色者進房後即可收發。
  - 密碼房 → 通過密碼驗證並進房後即可收發。
  - 審核房 → 通過審核且入隊後才可讀寫。
  - 隱藏房 → 須先符合房間可見性與入隊資格。
- 〔後端〕未入隊者 → 自本次進房起收發，離房即停止。
- 〔前端〕預覽房間 → 不開啟隊聊。
- 〔前端〕帳號仍在隊期間 → 由掛在 `src/routes/__root.tsx` 的跨頁訂閱元件持續訂閱 `party:{id}:chat`，不論在哪個頁面；不在該房頁面時顯示房外新訊息提示（後端每則隊聊只發布一次，不另送房外提示）。
- 〔前端〕左側點選頻道、進入隊伍房、在隊員列或線上成員列點「私訊」→ 桌機右欄直接切換到目標對話。
- 〔前端〕在隊伍房切換空位招募開關、調整條件或切換視圖 → 保留目前右欄對話、未送出草稿與捲動位置；手機版透過抽屜或對應視圖切換，共用同一份草稿。

## Failure modes

- 送出後未收到 `ack` 就斷線 → 重連後以同一個 `client_msg_id` 重送；後端回 `MESSAGING_CHAT_CLIENT_ID_CONFLICT` 時以已存在的訊息為準。
- 訊息過長 → WebSocket 以 1009 關閉，提示內容過長，保留草稿。
- 發言過於頻繁 → WebSocket 錯誤帶 `retry_after`，倒數後才可再送。

## Unverified

- 訪客在大廳發言的具體限制，F2.4 依契約與錯誤碼核對。
