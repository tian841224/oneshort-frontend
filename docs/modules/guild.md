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
| 路由 | `/guilds`、`/guilds/$guildId` | — |
| 公會與成員 | `GET`／`POST /guilds`、`GET`／`PATCH`／`DELETE /guilds/{guildId}`、`GET /me/guilds`、`GET /guilds/{guildId}/members`、`PATCH`／`DELETE /guilds/{guildId}/members/{accountId}`、`DELETE /guilds/{guildId}/members/me`、`POST /guilds/{guildId}/leadership-transfers` | — |
| 入會與公告 | `GET`／`POST /guilds/{guildId}/join-requests`、`PATCH /guilds/{guildId}/join-requests/{requestId}`、`GET`／`POST /guilds/{guildId}/announcements`、`PATCH`／`DELETE /guilds/{guildId}/announcements/{announcementId}` | — |
| 行事曆與配對 | `GET /guilds/{guildId}/me/calendar`、`GET`／`PUT /guilds/{guildId}/boss-configs`、`GET`／`PUT /guilds/{guildId}/me/preferences`、`GET /guilds/{guildId}/match-candidates`、`GET`／`POST /guilds/{guildId}/match-runs`、`GET /guilds/{guildId}/match-runs/current-draft`、`POST /guilds/{guildId}/match-runs/{runId}/generation` | — |
| 即時事件 | `guild.created`、`guild.updated`、`guild.disbanded`、`guild.member_joined`、`guild.member_left`、`guild.member_role_changed`、`guild.join_request.created`、`guild.join_request.reviewed`、`guild.announcement.created`、`guild.announcement.updated`、`guild.announcement.deleted`、`guild.match.assigned`、`guild.match.completed`、`subscription.revoked` | 訂閱 `guild:{id}`、`guild:{id}:officers` |

## Flow

- 讀取：元件 > `queries.ts` > `api.ts` > `src/shared/api`
- 建立與設定：共用同一張表單。選擇圖示時把同源的圖檔讀成 Base64，再放進 `POST /guilds` 或 `PATCH /guilds/{guildId}`
- 權限收回：`guild.member_role_changed`／`guild.member_left`／`guild.disbanded`／`subscription.revoked` > 公會與成員查詢失效 > 幹部畫面依新資料收起

## Shared state

- 查詢鍵 `['guild', 'list', params]`、`['guild', 'detail', guildId]`、`['guild', 'members', guildId]`、`['guild', 'match', guildId, ...]`。
- 生成配對後讓 `party` 匯出的查詢鍵失效（公會隊伍、個人行事曆）。
- 內建公會圖示放在 `src/features/guild/icons/`：`guild-default.png` 是預設盾徽，`guild-01.png` 到 `guild-32.png` 是可挑選的圖示，都是 160 × 160 的 PNG。

## Invariants and gotchas

- 已經使用過的內建圖示不能修改內容或刪除，重新壓縮也算修改。公會存的是圖檔的 SHA-256，內容改變後，使用該圖示的公會會變回預設盾徽。要調整就新增一個檔案，舊檔繼續保留。
- 契約只說明 `icon_version` 是版本，沒有寫明算法。前端依目前後端的行為，以圖檔內容的 SHA-256 比對。後端更改算法時，所有公會都會顯示預設盾徽，已列入 [Roadmap](../roadmap.md)「待後端定案」。
- 公會的畫面、文案與圖示只在公會路由載入，不進首頁的 JavaScript。
- `guild:{id}` 只有成員能訂閱。還沒加入的人看公會首頁時沒有即時更新，不要為此改成輪詢。
- 後端的 `capacity` 與 `min_level` 保留在契約中，前端不顯示也不送出。
- `description_html` 與 `body_html` 只經 `src/shared/text` 的 DOMPurify 元件顯示；Tiptap 編輯器以動態載入的方式只在編輯公告時載入，不進主要 bundle。
- 公會行事曆的週曆元件放 `src/shared/ui/`，與個人行事曆共用。
- 幹部房間 `guild:{id}:officers` 在失去幹部權限時會被後端收回，前端不自行判斷是否仍是幹部，只依查詢資料與 `subscription.revoked` 收起畫面。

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

- 尚無程式，只有內建圖示的圖檔；F4 依實作核對查詢鍵。
