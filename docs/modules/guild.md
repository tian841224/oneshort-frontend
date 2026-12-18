---
description: guild 模組的定位、契約範圍、開發內容與商業邏輯；實作公會管理、入會審核、公告、行事曆或 BOSS 自動配對前先讀
covers:
  - src/features/guild/
doc_type: module
---

# `features/guild` — 公會與自動配對

## 定位與邊界

- **負責**：公會探索與列表、建立／設定／解散公會、三種入會方式與審核、成員列表與職務管理、會長轉讓、離會、公會公告（富文字編輯與原地展開）、公會隊伍、公會行事曆、BOSS 設定、成員配對偏好與週期確認、幹部候選總覽／草案試算／確認生成與配對紀錄。
- **不負責**：公會聊天訊息收發與右欄面板（由 `messaging` 提供公開元件）。

## 契約範圍

| 類型 | 項目 | 備註 |
|---|---|---|
| 公會與成員 | `GET /guilds`、`POST /guilds`、`GET /guilds/{guildId}`、`PATCH /guilds/{guildId}`、`DELETE /guilds/{guildId}`、`GET /me/guilds`、`GET /guilds/{guildId}/members`、`PATCH /guilds/{guildId}/members/{accountId}`、`DELETE /guilds/{guildId}/members/{accountId}`、`DELETE /guilds/{guildId}/members/me`、`POST /guilds/{guildId}/leadership-transfers` | — |
| 入會與公告 | `GET /guilds/{guildId}/join-requests`、`POST /guilds/{guildId}/join-requests`、`PATCH /guilds/{guildId}/join-requests/{requestId}`、`GET /guilds/{guildId}/announcements`、`POST /guilds/{guildId}/announcements`、`PATCH /guilds/{guildId}/announcements/{announcementId}`、`DELETE /guilds/{guildId}/announcements/{announcementId}` | — |
| 行事曆與配對 | `GET /guilds/{guildId}/me/calendar`、`GET /guilds/{guildId}/boss-configs`、`PUT /guilds/{guildId}/boss-configs`、`GET /guilds/{guildId}/me/preferences`、`PUT /guilds/{guildId}/me/preferences`、`GET /guilds/{guildId}/match-candidates`、`GET /guilds/{guildId}/match-runs`、`POST /guilds/{guildId}/match-runs`、`GET /guilds/{guildId}/match-runs/current-draft`、`POST /guilds/{guildId}/match-runs/{runId}/generation` | — |
| 即時事件 | `guild.created`、`guild.updated`、`guild.disbanded`、`guild.member_joined`、`guild.member_left`、`guild.member_role_changed`、`guild.join_request.created`、`guild.join_request.reviewed`、`guild.announcement.created`、`guild.announcement.updated`、`guild.announcement.deleted`、`guild.match.assigned`、`guild.match.completed`、`subscription.revoked` | 訂閱 `guild:{id}`、`guild:{id}:officers` |

## 開發內容與對照

| Roadmap | 內容 | YouTrack |
|---|---|---|
| F4.1 | 公會列表、探索、建立視窗、設定、解散 | `OS-14`、`OS-15` |
| F4.2 | 三種入會方式與審核（按鈕靠角色右側）、成員列表（含加入時間）與職務、轉讓、離會 | `OS-14`、`OS-16` |
| F4.3 | 公會公告（原地展開／收合、Tiptap 僅開白名單格式）、整合 `messaging` 公會聊天 | `OS-15`、`OS-17` |
| F4.4 | 公會隊伍、公會行事曆（共用週曆元件） | `OS-15`、`OS-18` |
| F4.5 | 配對偏好視窗與週期確認、BOSS 設定、候選總覽、草案試算與確認生成、配對紀錄 | `OS-19`、`OS-20` |
| 待後端定案 | 公會圖示自訂網址與容量驗證 | `OS-37` |

## 商業邏輯與互動規則

### 公會瀏覽、入會與即時權限（`OS-14`、`OS-15`、`OS-16`）

- 「我的公會」右側留白；成員欄顯示加入時間；公會入會審核按鈕靠角色右側。
- 點擊公會公告箭頭就地展開或收合，不跳轉頁面。
- 公會描述與公會公告為後端清洗後的 `body_html`：顯示一律經 `src/shared/text` 的 DOMPurify 元件；編輯（Tiptap）只啟用後端 HTML 白名單內的格式。
- **即時權限收回**：收到 `guild.member_role_changed`（降職）、`guild.member_left`、`guild.disbanded` 或 `subscription.revoked` 時，立即移除幹部管理入口並退出受限畫面（如入會審核、配對管理），避免殘留無權限操作。

### 行事曆與 BOSS 自動配對（`OS-18`、`OS-19`、`OS-20`）

- 公會行事曆以 `Asia/Taipei` 歸日，顯示該公會的 BOSS 預約場次；與 `features/party` 的個人行事曆共用無業務依賴的週曆元件（放 `src/shared/ui/`）。
- **配對偏好**：於原畫面開啟設定視窗（不新增路由）填寫角色偏好與下週確認，儲存後原地更新。
- **幹部試算與生成**：公會自動配對須滿足必要職業與最低成團人數；幹部可調整 BOSS 設定、試算、儲存草案並確認生成隊伍。生成完成後成員收到 `guild.match.assigned`，查詢自動失效更新。

### 公會圖示（`OS-37`，待後端定案）

- 僅接受公開 HTTPS 圖片直連，單張上限 512 KB（524,288 位元組），超限拒絕儲存；等比例填滿並置中裁切（公會首頁桌機 76 × 76 px、手機 46 × 46 px），網址只能放入 `<img src>`。
