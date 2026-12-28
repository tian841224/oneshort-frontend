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

- 〔後端〕依事件與參與身分決定收件人（`OS-34`），新舊會員與訪客均收到自己應收的通知。例如，曾關閉申請結果通知的會員仍會收到往後的審核結果，無關帳號不會收到。
- 〔後端〕聊天中的 tag 不建立站內通知，被 tag 的則數顯示在聊天室旁，見[聊天](chat.md)。
- 〔後端〕`party.status_changed` 只用於即時事件，站內通知清單沒有這個類型。
- 〔後端〕後端契約已移除 `GET`／`PUT /me/notification-preferences`，不再依偏好篩選站內通知。保留既有通知、已讀狀態、去重及保留期限。Discord 私訊與行銷通知不在本次調整範圍。
- 〔前端〕不提供通知偏好頁或入口，不呼叫偏好 API，也不讀寫或套用訪客瀏覽器裡的舊偏好。重新登入或換裝置後仍以後端通知清單為準。
- 〔前端〕收到 `notification.created` → 讓通知列表與未讀數查詢失效，未讀徽章以後端的未讀數為準，不在前端自行加減。
- 〔前端〕閒置確認通知 → 依[房內管理](party-room.md)的規則詢問是否還在，不受已讀影響。單筆或全部已讀、刪除仍只更新站內通知，私訊未讀維持原狀。

## Failure modes

- 標記已讀失敗 → 重讀未讀數，以後端為準。

## Unverified

- F2.3 實作通知中心後，再以曾關閉通知的會員、訪客與無關帳號驗收清單及未讀數。
