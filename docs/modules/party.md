---
description: party 模組的定位、契約範圍、共用狀態與技術限制；實作大廳、建房、席位、申請審核、房內操作或個人行事曆前先讀（業務規則見 docs/flows/party-*.md、personal-calendar.md）
covers:
  - src/features/party/
doc_type: module
---

# `features/party` — 隊伍與個人行事曆

## Responsibility

- 負責：大廳房間列表與篩選、房間卡預覽、跨房快速加入、建立與編輯房間、空位條件、招募開關、密碼驗證、看房／進房／離房、申請與審核、成員管理、閒置確認、隱藏與關團、我的隊伍／申請／參與歷史、個人行事曆。
- 不負責：聊天收發與私訊面板（由 `messaging` 的公開元件提供）。
- 業務規則：[party-join](../flows/party-join.md)、[party-room](../flows/party-room.md)、[personal-calendar](../flows/personal-calendar.md)。

## Entrypoints

| 類型 | 項目 | 備註 |
|---|---|---|
| 路由 | `/`、`/parties/$partyId`、`/me/applications`、`/me/parties`、`/calendar` | — |
| 列表與詳情 | `GET`／`POST /parties`、`GET`／`PATCH`／`PUT`／`DELETE /parties/{partyId}`、`GET /activity/recent` | `GET /parties` 支援 `mine`、`status`、`time_scope` 等參數 |
| 跨房快速加入 | `POST /parties/quick-join`（`partyQuickJoin`） | `PartyLobbyFilters` → `PartyQuickJoinResult`，後端已合併，待前端同步契約與型別 |
| 席位 | `POST /parties/{partyId}/slots`、`PATCH`／`DELETE /parties/{partyId}/slots/{slotId}` | — |
| 密碼與看房 | `POST /parties/{partyId}/password-checks`、`PUT`／`DELETE /parties/{partyId}/visitors/me` | 進房的 operationId 仍為 `partyEnterQuickParty`，適用範圍見 [party-join](../flows/party-join.md) |
| 申請與成員 | `GET`／`POST /parties/{partyId}/applications`、`PATCH`／`DELETE /parties/{partyId}/applications/{applicationId}`、`POST /parties/{partyId}/members`、`DELETE /parties/{partyId}/members/me`、`DELETE /parties/{partyId}/members/{memberId}` | — |
| 狀態與個人 | `POST /parties/{partyId}/liveness`、`GET /me/applications`、`GET /me/party-history` | — |
| 即時事件 | `parties.changed`、`party.updated`、`party.status_changed`、`party.closed`、`party.member_joined`、`party.member_left`、`party.application_created`、`party.application_cancelled`、`party.idle_warning`、`subscription.revoked` | 訂閱 `parties:public`、`party:{id}` |

## Flow

- 讀取：元件 > `queries.ts` > `api.ts` > `src/shared/api`
- 即時：`parties.changed` > 節流讓列表失效；`party.*` > 依 `revision` 判斷是否讓詳情失效

## Shared state

- 查詢鍵 `['party', 'list', filters]`、`['party', 'detail', partyId]`、`['party', 'mine', params]`；`guild` 生成配對後讓 `['party', ...]` 失效。
- 帳號在隊期間由 `messaging` 的跨頁訂閱元件持續訂閱 `party:{id}:chat`。

## Invariants and gotchas

- `parties.changed` 只帶 `party_id` 與 `revision`，列表快取可能同時含多組篩選與游標分頁，因此以節流讓列表失效為主；詳情查詢的 `revision` 已不舊於事件時跳過重讀（[realtime-query-invalidation](../decisions/realtime-query-invalidation.md)）。
- 隊員列的「私訊」在 F3 先使用 `messaging` 匯出的插槽，F5.2 後端開放私訊路由後只補實作，不改隊伍房版面。
- 個人行事曆的週曆元件放 `src/shared/ui/`，不依賴 party 的資料型別。

## 開發內容與對照

| Roadmap | 內容 | YouTrack | 後端相依 |
|---|---|---|---|
| F3.1 | 大廳列表、篩選、預覽、`parties.changed` 節流、跨房快速加入 | `OS-1`、`OS-2`、`OS-22` | `OS-25`（已完成）、`OS-32`（後端已合併，待前端同步契約） |
| F3.2 | 詳情與 viewer 遮罩、密碼驗證、看房進房與離房 | `OS-5`、`OS-6` | `OS-30`（已實作）、`OS-31`（已實作） |
| F3.3 | 建房視窗（含設定空位、放入分身） | `OS-4` | `OS-29`（已完成）、`OS-31`（已實作） |
| F3.4 | 選角入席、申請、審核、取消、直接加入、離隊與踢人 | `OS-5`～`OS-9` | `OS-33`（已實作）、`OS-40`（待補席位條件語意） |
| F3.5 | 招募開關、單席／批次條件、整隊編輯與 409 | `OS-8`、`OS-10` | `OS-33`（已實作） |
| F3.6 | 閒置確認、隱藏、關團、72 小時唯讀詳情 | `OS-11`、`OS-13` | — |
| F3.7 | 隊聊整合（串接 `messaging`） | `OS-12` | `OS-30`（已實作） |
| F3.8 | 我的隊伍、我的申請、參與歷史 | `OS-7`、`OS-11` | — |
| F4.6 | 個人行事曆 | `OS-35` | — |

## Unverified

- 尚無程式；F3 依實作核對查詢鍵與 `revision` 跳過邏輯。
