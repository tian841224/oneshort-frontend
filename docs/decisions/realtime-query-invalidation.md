---
description: 為什麼 REST 資料一律經 TanStack Query、WebSocket 事件只讓查詢失效，以及單一 RealtimeClient 的責任；改資料快取或即時事件處理前先讀
covers:
  - src/shared/realtime/
  - src/features/
doc_type: decision
---

# REST 資料經 TanStack Query，WebSocket 事件只讓查詢失效

## Context

- 後端的即時事件只是提示：payload 只帶 ID 與 `revision`，加上前端不打 REST 就無法即時顯示的最少欄位；資料以 REST 為準。
- 事件可能遺失：Redis 斷線、派送者積壓超過 2 分鐘時，後端改送 `system.resync`，並先收回私密房間的訂閱。
- 聊天訊息走後端的快速通道，事件本身就帶本文、發送者與時間。
- 每帳號 WebSocket 上限 10 條；送出緩衝滿時以 4429 關閉連線。

## Decision

- 所有 REST 資料由 TanStack Query 管理，查詢鍵依資源命名（例如 `['party', id]`、`['parties', filters]`）；寫入成功後讓相關查詢失效。
- 全站只有一個 `RealtimeClient`（`src/shared/realtime`），負責連線、房間引用計數訂閱、`ref` 與 ack 對應、退避重連、依關閉碼處理，以及重連或收到 `system.resync` 後重新訂閱私密房間並讓所有查詢失效。
- 各功能在 `events.ts` 宣告「事件類型 → 要失效的查詢鍵」；`RealtimeClient` 只負責分派，不認得業務事件。
- 例外：`chat.message_created` 直接附加到聊天列表的查詢資料，不重讀 REST；斷線或 resync 後才以 REST 補回歷史。

## Alternatives

- **把事件 payload 直接寫進前端狀態（Redux、Zustand 等）**：事件只帶 ID 與 revision，資料不完整；事件遺失時狀態無法自我修復。不採用。
- **各頁面各自開 WebSocket**：容易超過每帳號 10 條的上限，訂閱與重連邏輯重複。不採用。

## Consequences

- 每個事件會多一次 REST 讀取；高頻事件（例如 `parties.changed`）要依 `revision` 跳過已是最新的資料，並對列表重讀做節流。
- 隊伍聊天要在帳號仍在隊期間持續訂閱 `party:{id}:chat`，不論使用者在哪個頁面：後端每則隊聊只發布一次，不會另外送房外提示。
- 收到 `subscription.revoked` 時，`RealtimeClient` 移除該房間訂閱，相關頁面重讀詳情以反映失去的資格。
