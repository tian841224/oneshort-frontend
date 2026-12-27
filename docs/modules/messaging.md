---
description: messaging 模組的定位、契約範圍、右欄面板狀態拆層與技術限制；實作聊天、私訊或通知中心前先讀（業務規則見 docs/flows/chat.md、direct-messages.md、notifications.md）
covers:
  - src/features/messaging/
doc_type: module
---

# `features/messaging` — 聊天與站內通知

## Responsibility

- 負責：大廳、隊伍、公會聊天，在隊期間的跨頁隊聊訂閱，一對一私訊，右欄聊天容器與切換介面，站內通知列表、已讀、刪除與未讀徽章。
- 不負責：底層 WebSocket 連線與重連（`src/shared/realtime`）、隊伍或公會的成員資格。
- 業務規則：[chat](../flows/chat.md)、[direct-messages](../flows/direct-messages.md)、[notifications](../flows/notifications.md)。

## Entrypoints

| 類型 | 項目 | 備註 |
|---|---|---|
| 路由 | `/messages`、`/notifications`；桌機右欄掛在 `src/routes/__root.tsx` | — |
| 聊天歷史 | `GET /lobby/messages`、`GET /parties/{partyId}/messages`、`GET /guilds/{guildId}/messages` | 發送只走 WebSocket `chat.send` |
| 私訊 | `GET`／`POST /me/direct-rooms`、`DELETE /me/direct-rooms/{roomId}`、`GET /me/direct-rooms/{roomId}/messages`、`PATCH /me/direct-rooms/{roomId}/read` | 契約標 `x-oneshort-mounted: false` |
| 通知 | `GET`／`PATCH`／`DELETE /me/notifications`、`GET /me/notifications/unread-count`、`PATCH`／`DELETE /me/notifications/{notificationId}` | 不使用 `/me/notification-preferences`。閒置提醒目前由 [party](party.md) 自行讀取列表 |
| 即時事件 | `chat.message_created`、`direct.room_changed`、`notification.created`、`subscription.revoked` | 訂閱 `lobby`、`party:{id}:chat`、`guild:{id}`、`direct:{roomId}`、`account:{id}`（自動） |
| 對其他模組 | 聊天面板元件、右欄切換介面、私訊入口插槽、在隊跨頁訂閱元件 | 由 `index.ts` 匯出 |

## Flow

- 送出：輸入框 > `RealtimeClient` 的 `chat.send` > `ack`／`error`
- 接收：`chat.message_created` > `events.ts` > 去重後寫入聊天查詢快取

## Shared state

- 聊天查詢鍵 `['messaging', 'chat', room]`、私訊 `['messaging', 'direct', ...]`、通知 `['messaging', 'notifications', ...]`、未讀數 `['messaging', 'unread-count']`。
- 右欄狀態分兩層：目前面板與頻道選擇放 React Context；各聊天室的未送出草稿與捲動位置放本模組內的輕量外部 store（`useSyncExternalStore` 搭配 `Map`），避免打字或預覽房間卡造成整個外框重繪。

## Invariants and gotchas

- 不引入全域狀態套件；右欄狀態只用 Context 與模組內的外部 store。
- 在後端私訊路由開放前，`index.ts` 先匯出固定的右欄切換與私訊入口插槽介面，`party`、`stats` 從 F3 就依此介面排版。
- 聊天列表使用虛擬捲動（[tech-stack](../conventions/tech-stack.md)），歷史以游標分頁往上載入。

## 開發內容與對照

| Roadmap | 內容 | YouTrack | 後端相依 |
|---|---|---|---|
| F2.3 | 通知中心、已讀、刪除、未讀徽章 | `OS-13` | `OS-34`（已完成） |
| F2.4 | 大廳聊天、`client_msg_id` 重送與去重、歷史分頁、訪客發言 | `OS-12` | — |
| F3.7 | 隊聊、右欄切換、在隊跨頁訂閱與房外提示 | `OS-12` | `OS-30`（已實作） |
| F4.3 | 公會聊天（`body_html`） | `OS-17` | — |
| F5.2 | 一對一私訊、右欄切換、離開狀態 | `OS-23`、`OS-24` | `OS-27`／`OS-28` 已完成，待後端掛載路由 |

## Unverified

- 尚無程式；F2 依實作核對查詢鍵與右欄 store 的介面。
