---
description: 站內通知列表、已讀、刪除與未讀徽章的流程與業務規則；改通知中心前先讀
covers:
  - src/features/messaging/
doc_type: flow
---

# 站內通知

## Trigger

- 使用者進入 `/notifications` 或開啟通知面板。
- 收到 `notification.created`（`account:{id}` 自動訂閱）。

## Steps

- 讀取：`GET /me/notifications`（游標分頁）、`GET /me/notifications/unread-count`
- 已讀與刪除：`PATCH`／`DELETE /me/notifications…` > 列表與未讀數失效
- 即時：`notification.created` > 列表與未讀數失效

## Business rules

- 〔後端〕帳號與訪客應收的站內通知一律送達，不提供通知偏好設定（`OS-34`）→ 前端不做通知偏好頁，也不使用 `/me/notification-preferences`。
- 〔前端〕收到 `notification.created` → 讓通知列表與未讀數查詢失效，未讀徽章以後端的未讀數為準，不在前端自行加減。
- 〔前端〕閒置確認通知 → 依 [party-room](party-room.md) 的閒置規則處理。

## Failure modes

- 標記已讀失敗 → 重讀未讀數，以後端為準。

## Unverified

- none
