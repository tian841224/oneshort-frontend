---
description: guild 模組的定位、契約範圍、共用狀態與技術限制；實作公會、入會、公告、行事曆或 BOSS 配對前先讀（業務規則見 docs/flows/guild.md、guild-matching.md）
covers:
  - src/features/guild/
doc_type: module
---

# `features/guild` — 公會與自動配對

## Responsibility

- 負責：公會探索與列表、建立／設定／解散、入會與審核、成員與職務、會長轉讓、離會、公會公告、公會隊伍、公會行事曆、BOSS 設定、配對偏好、候選總覽、草案試算與確認生成、配對紀錄。
- 不負責：公會聊天收發與右欄面板（由 `messaging` 的公開元件提供）。
- 業務規則：[guild](../flows/guild.md)、[guild-matching](../flows/guild-matching.md)。

## Entrypoints

| 類型 | 項目 | 備註 |
|---|---|---|
| 公會列表 | `/guilds` | 公開探索，會員可建立公會、查看已加入清單。透過自動訂閱的 `account:{id}` 接收入會審核結果。 |
| 公會首頁 | `/guilds/$guildId` | 公開顯示介紹與主要成員。會員可入會，審核結果經 `account:{id}` 通知。該公會成員可進入成員頁並訂閱 `guild:{id}`。會長可開啟設定與解散公會。 |
| 公會成員 | `/guilds/$guildId/members` | 限該公會成員查看名單、加入時間及離會，訂閱 `guild:{id}`。會長與幹部另訂閱 `guild:{id}:officers`，可審核入會並依職務移除成員。調整職務與轉讓限會長。 |
| 公會與成員 | `GET`／`POST /guilds`、`GET`／`PATCH`／`DELETE /guilds/{guildId}`、`GET /me/guilds`、`GET /guilds/{guildId}/members`、`PATCH`／`DELETE /guilds/{guildId}/members/{accountId}`、`DELETE /guilds/{guildId}/members/me`、`POST /guilds/{guildId}/leadership-transfers` | — |
| 入會與公告 | `GET`／`POST /guilds/{guildId}/join-requests`、`PATCH /guilds/{guildId}/join-requests/{requestId}`、`GET`／`POST /guilds/{guildId}/announcements`、`PATCH`／`DELETE /guilds/{guildId}/announcements/{announcementId}` | — |
| 行事曆與配對 | `GET /guilds/{guildId}/me/calendar`、`GET`／`PUT /guilds/{guildId}/boss-configs`、`GET`／`PUT /guilds/{guildId}/me/preferences`、`GET /guilds/{guildId}/match-candidates`、`GET`／`POST /guilds/{guildId}/match-runs`、`GET /guilds/{guildId}/match-runs/current-draft`、`POST /guilds/{guildId}/match-runs/{runId}/generation` | — |
| 即時事件 | `guild.created`、`guild.updated`、`guild.disbanded`、`guild.member_joined`、`guild.member_left`、`guild.member_role_changed`、`guild.join_request.created`、`guild.join_request.reviewed`、`guild.announcement.created`、`guild.announcement.updated`、`guild.announcement.deleted`、`guild.match.assigned`、`guild.match.completed`、`subscription.revoked` | 訂閱 `guild:{id}`、`guild:{id}:officers` |

## Flow

- 讀取：元件 > `queries.ts` > `api.ts` > `src/shared/api`
- 建立與設定：共用同一張表單。送出前由公會查詢層透過 `shared/api` 讀取選定的同源圖檔，轉為 Base64 後放進 `POST /guilds` 或 `PATCH /guilds/{guildId}`
- 會籍與職務：進入頁面或身分恢復後，等待本次查詢完成才顯示。讀取會籍後及寫入前使用身分模組的共用查詢核對會員，沿用其失敗狀態與限流倒數。
- 離開頁面時清除會籍和職務資料。讀取遇到 429 時另按帳號和資源保留倒數，切換頁面或重讀身分不會提前解除限流。
- 權限收回：`guild.member_role_changed`／`guild.member_left`／`guild.disbanded`／`subscription.revoked` > 公會與成員查詢失效 > 幹部畫面依新資料收起

## Shared state

- 查詢鍵 `['guild', 'list', params]`、`['guild', 'mine', accountId]`、`['guild', 'detail', guildId, accountId]`、`['guild', 'members', guildId, accountId]`、`['guild', 'requests', guildId, accountId]`、`['guild', 'match', guildId, ...]`。
- 成員與待審清單使用游標分頁和虛擬列表。只有管理者掛載待審查詢及幹部房間。本人收到職務異動、離會或房間撤銷時，先清掉詳情中的舊職務，再重新讀取。成員與待審查詢離頁即釋放，限流倒數獨立保存。
- 送出入會與成員操作前，以 `useMemberWrite` 核對身分，確認頁面與對象仍有效後才取得冪等鍵。入會密碼只留在表單，不寫入查詢鍵、網址或儲存空間。
- 生成配對後讓 `party` 匯出的查詢鍵失效（公會隊伍、個人行事曆）。
- 內建公會圖示放在 `src/features/guild/icons/`：`guild-default.png` 是預設盾徽，`guild-01.png` 到 `guild-32.png` 是可挑選的圖示，都是 160 × 160 的 PNG。

## Invariants and gotchas

- 已經使用過的內建圖示不能修改內容或刪除，重新壓縮也算修改。公會存的是圖檔的 SHA-256，內容改變後，使用該圖示的公會會變回預設盾徽。要調整就新增一個檔案，舊檔繼續保留。
- 契約只說明 `icon_version` 是版本，沒有寫明算法。前端依目前後端的行為，以圖檔內容的 SHA-256 比對。後端更改算法時，所有公會都會顯示預設盾徽，已列入 [Roadmap](../roadmap.md)「待後端定案」。
- 公會的畫面、文案與圖示只在公會路由載入，不進首頁的 JavaScript。
- `guild:{id}` 只有成員能訂閱。還沒加入的人經由自己的帳號房間收到審核結果，觸發會籍與詳情重讀，不輪詢公會資料。
- 後端的 `capacity` 與 `min_level` 保留在契約中，前端不顯示也不送出。
- `description_html` 與 `body_html` 只經 `src/shared/text` 的 DOMPurify 元件顯示；Tiptap 編輯器以動態載入的方式只在編輯公告時載入，不進主要 bundle。
- 公會行事曆的週曆元件放 `src/shared/ui/`，與個人行事曆共用。
- 轉讓或離會成功、成員或待審清單遭拒、收到本人職務異動或 `subscription.revoked` 時，先撤下受限清單並退訂幹部房間，等重新確認身分與會籍再決定是否顯示。結果不明的操作只在原頁保留，恢復後再核對帳號、職務與操作對象。
- 完整名單合併公會詳情的會長與幹部及成員分頁，以帳號去重。會長排第一，再列幹部，最後按原分頁順序顯示一般成員。

## 開發內容與對照

| Roadmap | 內容 | YouTrack |
|---|---|---|
| F4.1 | 公會列表、探索、建立、設定、解散 | `OS-14`、`OS-15`、`OS-16` |
| F4.1 | 內建公會圖示（`icon_base64`、`icon_version`） | `OS-37` |
| F4.2 | 入會與審核、成員與職務、轉讓、離會 | `OS-14`、`OS-16` |
| F4.3 | 公會公告（Tiptap）、整合 `messaging` 公會聊天 | `OS-15`、`OS-17` |
| F4.4 | 公會隊伍、公會行事曆 | `OS-15`、`OS-18` |
| F4.5 | 配對偏好、BOSS 設定、候選、試算、生成、紀錄 | `OS-19`、`OS-20` |

## Unverified

- 主要成員沒有角色 ID 或頭像版本，目前以名稱首字顯示。配對查詢鍵待對應功能開發時核對。
