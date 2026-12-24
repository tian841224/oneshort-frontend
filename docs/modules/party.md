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
| 跨房快速加入 | `POST /parties/quick-join`（`partyQuickJoin`） | `PartyLobbyFilters` → `PartyQuickJoinResult` |
| 席位 | `POST /parties/{partyId}/slots`、`PATCH`／`DELETE /parties/{partyId}/slots/{slotId}` | — |
| 密碼與看房 | `POST /parties/{partyId}/password-checks`、`PUT`／`DELETE /parties/{partyId}/visitors/me` | 進房的 operationId 仍為 `partyEnterQuickParty`，適用範圍見 [party-join](../flows/party-join.md) |
| 申請與成員 | `GET`／`POST /parties/{partyId}/applications`、`PATCH`／`DELETE /parties/{partyId}/applications/{applicationId}`、`POST /parties/{partyId}/members`、`DELETE /parties/{partyId}/members/me`、`DELETE /parties/{partyId}/members/{memberId}` | — |
| 狀態與個人 | `POST /parties/{partyId}/liveness`、`GET /me/applications`、`GET /me/party-history` | — |
| 即時事件 | `parties.changed`、`party.updated`、`party.status_changed`、`party.closed`、`party.member_joined`、`party.member_left`、`party.application_created`、`party.application_cancelled`、`party.idle_warning`、`subscription.revoked` | 訂閱 `parties:public`、`party:{id}` |

## Flow

- 讀取：元件 > `queries.ts` > `api.ts` > `src/shared/api`
- 即時：`parties:public` 第一次訂閱成功、`parties.changed` > 節流讓列表失效，最多每 2 秒一次；`party.*` > 依 `revision` 判斷是否讓詳情失效

## Shared state

- 大廳的篩選條件放在 `/` 的搜尋參數，欄位名稱與契約相同，由 `rules.ts` 的 `lobbySearch` 驗證。手機開啟中的預覽以瀏覽紀錄的 `partyPreview` 記錄房間 ID，不放網址。
- 查詢鍵 `['party', 'list', filters]`、`['party', 'detail', partyId]`、`['party', 'mine', params]`；`guild` 生成配對後讓 `['party', ...]` 失效。
- 帳號在隊期間由 `messaging` 的跨頁訂閱元件持續訂閱 `party:{id}:chat`。

## Invariants and gotchas

- `parties.changed` 只帶 `party_id` 與 `revision`，列表快取可能同時含多組篩選與游標分頁，因此以節流讓列表失效為主；詳情查詢的 `revision` 已不舊於事件時跳過重讀（[realtime-query-invalidation](../decisions/realtime-query-invalidation.md)）。
- 隊員列的「私訊」在 F3 先使用 `messaging` 匯出的插槽，F5.2 後端開放私訊路由後只補實作，不改隊伍房版面。
- 個人行事曆的週曆元件放 `src/shared/ui/`，不依賴 party 的資料型別。

- 列表和即時連線同時開始載入，訂閱成功前的變動收不到事件，因此第一次訂閱成功時補讀一次。
- 列表節流：第一個事件立即重讀，之後 2 秒內的事件合併成一次。上一次還沒讀完就等下一輪，不取消重來，否則慢速網路會一直讀不完。分頁在背景時只標記過期，回到前景再重讀。
- 重讀會依序重讀已載入的每一頁。每頁取契約上限 100 筆，減少請求次數，避免用完每分鐘 100 次的讀取額度。匿名使用者依 IP 共用額度，同一個 IP 開很多分頁時仍可能被限流，畫面會保留已有的房間並倒數。
- 下一頁讀取失敗時不立即重送。使用者按「重新載入」，或列表重讀成功（即時事件、回到前景、恢復連線）後再試一次。
- 房間卡高度固定（桌機 108 px、手機 88 px），虛擬捲動依此計算位置，改樣式時兩處要一起改。

## 開發內容與對照

| Roadmap | 內容 | YouTrack | 後端相依 |
|---|---|---|---|
| F3.1 | 大廳列表、篩選、預覽、`parties.changed` 節流、跨房快速加入 | `OS-1`、`OS-2`、`OS-22` | `OS-25`（已完成）、`OS-32`（已完成）、`OS-41`（已完成） |
| F3.2 | 詳情與 viewer 遮罩、密碼驗證、看房進房與離房 | `OS-5`、`OS-6` | `OS-30`（已實作）、`OS-31`（已實作） |
| F3.3 | 建房視窗（含設定空位、放入分身） | `OS-4` | `OS-29`（已完成）、`OS-31`（已實作） |
| F3.4 | 選角入席、申請、審核、取消、直接加入、離隊與踢人 | `OS-5`～`OS-9` | `OS-33`（已實作）、`OS-40`（已完成） |
| F3.5 | 招募開關、單席／批次條件、整隊編輯與 409 | `OS-8`、`OS-10` | `OS-33`（已實作） |
| F3.6 | 閒置確認、隱藏、關團、72 小時唯讀詳情 | `OS-11`、`OS-13` | — |
| F3.7 | 隊聊整合（串接 `messaging`） | `OS-12` | `OS-30`（已實作） |
| F3.8 | 我的隊伍、我的申請、參與歷史 | `OS-7`、`OS-11` | — |
| F4.6 | 個人行事曆 | `OS-35` | — |

## Unverified

- F3.1 已完成大廳列表、篩選與預覽。跨房快速加入等房間頁完成後再做。
- 詳情的查詢鍵與 `revision` 跳過邏輯待 F3.2 核對。
