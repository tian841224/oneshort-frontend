---
description: messaging 模組的定位、契約範圍、開發內容與商業邏輯；實作大廳聊天、隊聊、公會聊天、一對一私訊或站內通知中心前先讀
covers:
  - src/features/messaging/
doc_type: module
---

# `features/messaging` — 聊天與站內通知

## 定位與邊界

- **負責**：大廳聊天、隊伍聊天（含在隊跨頁持續訂閱與房外提示）、公會聊天（`body_html`）、一對一私訊（歷史、未讀、右欄切換、主動離開與對方已離開狀態）、右欄聊天室切換容器、站內通知列表／已讀／刪除／未讀徽章。
- **不負責**：底層 WebSocket 連線與重連機制（由 `src/shared/realtime` 負責）、隊伍成員資格或公會成員管理。

## 契約範圍

| 類型 | 項目 | 備註 |
|---|---|---|
| 聊天歷史 | `GET /lobby/messages`、`GET /parties/{partyId}/messages`、`GET /guilds/{guildId}/messages` | 聊天發送一律走 WebSocket `chat.send` |
| 一對一私訊 | `GET /me/direct-rooms`、`POST /me/direct-rooms`、`DELETE /me/direct-rooms/{roomId}`、`GET /me/direct-rooms/{roomId}/messages`、`PATCH /me/direct-rooms/{roomId}/read` | 契約目前標 `x-oneshort-mounted: false`，待後端開放掛載 |
| 站內通知 | `GET /me/notifications`、`PATCH /me/notifications`、`DELETE /me/notifications`、`GET /me/notifications/unread-count`、`PATCH /me/notifications/{notificationId}`、`DELETE /me/notifications/{notificationId}` | `GET/PUT /me/notification-preferences` 依 `OS-34` 不做偏好頁 |
| 即時事件 | `chat.message_created`、`direct.room_changed`、`notification.created`、`subscription.revoked` | 訂閱 `lobby`、`party:{id}:chat`、`guild:{id}`、`direct:{roomId}`、`account:{id}`（自動） |

## 開發內容與對照

| Roadmap | 內容 | YouTrack | 後端相依 |
|---|---|---|---|
| F2.3 | 通知中心、已讀、刪除、未讀徽章（全部接收，不做通知偏好頁） | `OS-13` | `OS-34`（待後端） |
| F2.4 | 大廳聊天：`chat.send`、`client_msg_id` 樂觀送出與重送去重、歷史游標分頁、訪客發言規則 | `OS-12` | — |
| F3.7 | 隊聊、右欄聊天室切換、在隊期間 `__root.tsx` 跨頁持續訂閱與房外提示 | `OS-12` | `OS-30`（待後端） |
| F4.3 | 公會聊天（`body_html` 經 `src/shared/text` 清洗渲染）與歷史訊息 | `OS-17` | — |
| F5.2 | 一對一私訊、右欄直接切換、主動離開與「對方已離開」唯讀狀態 | `OS-23`、`OS-24` | `OS-27`／`OS-28` 已完成，待後端掛載路由 |

## 商業邏輯與互動規則

### 右欄聊天切換與狀態保留（`OS-12`、`OS-23`）

- 桌機版右欄為掛載於 `src/routes/__root.tsx` 的持久面板；左側點選頻道、進入隊伍房間、或在隊員列／線上成員列點選「私訊」時，右欄直接切換目標對話。面板切換狀態（Context）與各房間草稿／捲動位置（模組內輕量外部 store，如 `useSyncExternalStore`／`Map`）分開管理，避免輸入草稿或 hover 預覽觸發整頁外框重繪。
- 在後端私訊路由掛載（F5.2）前，於 F3 先由 `index.ts` 匯出一致的右欄切換與私訊入口插槽介面，讓 `party` 在 F3 即可對齊 Penpot 版面，F5 僅補接實作不重改隊伍房。
- 在隊伍房內切換空位招募開關或調整空位條件時，**必須全程保留目前右欄對話、未送出草稿與捲動位置**。
- 聊天發送一律帶 UUID `client_msg_id`：送出時立即顯示待確認訊息，斷線重送沿用同一個 `client_msg_id`，收到 `chat.message_created` 時以 `client_msg_id` 去重並直接寫入查詢快取；斷線重連或收到 `system.resync` 後再以 REST 補齊歷史。

### 看房隊聊與跨頁訂閱（`OS-12`，待後端 `OS-30`）

| 房間類型 | 未入隊時的隊聊權限 |
|---|---|
| 開放房 | 有角色者進房後即可收發 |
| 密碼房 | 通過密碼驗證進房後即可收發 |
| 審核房 | 通過審核且入隊後才可讀寫 |
| 隱藏房 | 須先符合房間可見性與入隊資格 |

- 預覽卡片不占位、不開啟隊聊；未入隊者自本次進房起收發，離房即停止。
- 帳號仍在隊期間，透過掛在 `src/routes/__root.tsx` 的跨頁訂閱元件持續訂閱 `party:{id}:chat`，提供房外新訊息提示。

### 一對一私訊與離開狀態（`OS-23`、`OS-24`）

- 會員與已有角色的訪客可發起私訊；匿名使用者點擊私訊時先觸發 `identity` 建角流程再返回原頁。
- 主動離開私訊後，本人清單立即移除該對話；對方看到「對方已離開」提示，雙方停止傳送，對方僅能選擇離開。跨裝置即時同步並處理 `subscription.revoked`。

### 站內通知中心（`OS-13`，待後端 `OS-34`）

- 不提供通知偏好設定頁，帳號與訪客應收的站內通知皆送達。
- 收到 `notification.created` 時讓通知列表與未讀數查詢失效，保持未讀徽章與後端一致。
