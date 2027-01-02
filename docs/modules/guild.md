---
description: guild 模組的定位、契約範圍、共用狀態與技術限制；實作公會、入會、公告、行事曆或 BOSS 配對前先讀（業務規則見 docs/flows/guild.md、guild-matching.md）
covers:
  - src/features/guild/
doc_type: module
---

# `features/guild` — 公會與自動配對

## Responsibility

- 負責：公會探索與列表、建立／設定／解散、入會與審核、成員與職務、會長轉讓、離會、公會公告、公會隊伍、公會行事曆、BOSS 設定、配對偏好、候選總覽、草案試算與確認生成、配對紀錄。
- 公會提供聊天室清單所需的會籍資料。聊天收發與對話切換由 [messaging](messaging.md) 的全站聊天面板負責。
- 業務規則：[guild](../flows/guild.md)、[guild-matching](../flows/guild-matching.md)。

## Entrypoints

| 類型 | 項目 | 備註 |
|---|---|---|
| 公會列表 | `/guilds` | 公開探索，會員可建立公會、查看已加入清單。透過自動訂閱的 `account:{id}` 接收入會審核結果。 |
| 公會首頁 | `/guilds/$guildId` | 確認會籍後決定初始內容。未加入者看公開介紹、主要成員與入會操作，審核結果經 `account:{id}` 通知。已加入者預設顯示「公告」，可切換「介紹」「隊伍」「行事曆」「成員」，會長另有「設定」。 |
| 公會公告 | `/guilds/$guildId/announcements` | 直接進入「公告」分頁，與首頁共用完整清單。預設展開第一則，管理操作依職務和作者身分顯示。 |
| 公會隊伍 | `/guilds/$guildId?view=parties`、`GET /parties?guild_id={guildId}` | 限該公會成員。本模組讀取清單並核對會籍，卡片、建隊與進房由[隊伍模組](party.md)的 `GuildRooms` 提供。 |
| 公會行事曆 | `/guilds/$guildId?view=calendar`、`GET /guilds/{guildId}/me/calendar` | 限該公會成員，只列本人的 BOSS 預約。房間縮圖與進房沿用[隊伍模組](party.md)。 |
| 公會成員 | `/guilds/$guildId/members` | 限該公會成員查看名單、加入時間及離會，訂閱 `guild:{id}`。會長與幹部另訂閱 `guild:{id}:officers`，可審核入會並依職務移除成員。調整職務與轉讓限會長。 |
| 公會與成員 | `GET`／`POST /guilds`、`GET`／`PATCH`／`DELETE /guilds/{guildId}`、`GET /me/guilds`、`GET /guilds/{guildId}/members`、`PATCH`／`DELETE /guilds/{guildId}/members/{accountId}`、`DELETE /guilds/{guildId}/members/me`、`POST /guilds/{guildId}/leadership-transfers` | — |
| 入會與公告 | `GET`／`POST /guilds/{guildId}/join-requests`、`PATCH /guilds/{guildId}/join-requests/{requestId}`、`GET`／`POST /guilds/{guildId}/announcements`、`PATCH`／`DELETE /guilds/{guildId}/announcements/{announcementId}` | — |
| 配對 | `GET`／`PUT /guilds/{guildId}/boss-configs`、`GET`／`PUT /guilds/{guildId}/me/preferences`、`GET /guilds/{guildId}/match-candidates`、`GET`／`POST /guilds/{guildId}/match-runs`、`GET /guilds/{guildId}/match-runs/current-draft`、`POST /guilds/{guildId}/match-runs/{runId}/generation` | — |
| 即時事件 | `guild.created`、`guild.updated`、`guild.disbanded`、`guild.member_joined`、`guild.member_left`、`guild.member_role_changed`、`guild.join_request.created`、`guild.join_request.reviewed`、`guild.announcement.created`、`guild.announcement.updated`、`guild.announcement.deleted`、`guild.match.assigned`、`guild.match.completed`、`subscription.revoked` | 訂閱 `guild:{id}`、`guild:{id}:officers` |

## Flow

- 讀取：元件 > `queries.ts` > `api.ts` > `src/shared/api`
- 建立公會的對話框與「設定」分頁共用表單，選圖和解散確認各自使用對話框。送出前由公會查詢層透過 `shared/api` 讀取選定的同源圖檔，轉為 Base64 後放進 `POST /guilds` 或 `PATCH /guilds/{guildId}`。
- 公會各分頁共用會徽列與文字導覽。`?view=intro` 顯示介紹，`?view=parties` 與 `?view=calendar` 只對成員開放，`?view=settings` 只對會長開放，其他搜尋值回到預設內容。直接開啟公告或成員網址仍須確認會籍。公會分頁不掛載聊天面板，也不改變目前的對話或草稿。
- 會籍與職務：進入頁面或身分恢復後，等待本次查詢完成才顯示。讀取會籍後及寫入前使用身分模組的共用查詢核對會員，沿用其失敗狀態與限流倒數。公會頁和聊天室透過 `useGuildReset` 在切回前景、收到身分通知及重新連線時暫停使用舊授權。保留上次入會時間供比對，確認會籍已消失或入會時間改變就卸載舊表單。
- 列表、首頁、成員頁和社群面板透過 `memberAccount` 區分待核對、非會員與已確認的會員。身分重讀失敗後自動重試時，即使查詢仍保有前一次的成功資料，也先隱藏受限內容，等身分與會籍重新核對。
- `useMyGuilds` 處理 `guild.updated` 和本人的入會審核結果。公會頁和聊天室使用同一份已加入清單，不另外排程延遲重讀。詳情先確認非成員時，等待同時查詢的清單核對完畢。若清單也確認未入會，後續載入聊天室時的背景更新不會中斷入會申請。
- 公告以 `useGuildAnnouncements` 查詢，`guild.announcement.created`、`updated`、`deleted` 觸發重讀。首次修改、置頂或刪除前重讀職務和公告，鎖定會員寫入後再次確認身分與選取的公告，避免提交過期內容。幹部可刪除同公會的任一公告，編輯標題與內文仍限自己的公告。
- 公會隊伍：`useGuildParties` 和成員名單一樣經 `useMemberPages` 讀取，`guild:{id}` 的 `parties.changed` 與 `character.updated` 觸發重讀。分頁以 `useGuildFormOwner` 的 `key` 掛載，會籍或職務改變時連同建隊視窗一起卸載。重新核對期間只收起、不卸載，才能保留內容與冪等鍵。
- 公會行事曆：`useGuildCalendar` 的讀取、重讀事件與掛載方式和公會隊伍相同。後端回傳整份範圍，不分頁，仍經 `useMemberPages` 讀取，沿用核對帳號、遭拒與限流倒數的處理。`GuildCalendar` 依 `dataUpdatedAt` 決定今天，選取的週與日以日期保存，重讀後超出範圍就回到預設。
- 建立公會隊伍經 `useCreateGuildParty` 送出，核對方式和其他公會寫入相同（`useMemberWrite`、`useGuildWriteAccess`）。回覆說明無法確認會籍，或回 `PARTY_NOT_FOUND` 時，由 `rejectGuildRead` 收起並重新核對。
- 離開公會頁面時清除詳情與職務。社群面板透過 `useChatGuilds` 共用已加入清單，重新連線後先停止訂閱並隱藏受限內容，等會籍與職務核對完成。公會詳情或成員專屬查詢已確認離會，或讀寫回覆 `GUILD_NOT_FOUND` 時，立即移除該公會的對話與草稿。反過來，已加入清單先確認離會、職務異動或重新入會時，也先撤下公會頁原有的受限內容和訂閱，再核對詳情。只有待審清單回覆 `GUILD_FORBIDDEN` 時，保留成員聊天。讀取遇到 429 時另按帳號和資源保留倒數，切換頁面或重讀身分不會提前解除限流。
- 權限收回：`guild.member_role_changed`／`guild.member_left`／`guild.disbanded`／`subscription.revoked` > 公會與成員查詢失效 > 幹部畫面依新資料收起

## Shared state

- `useMyGuilds` 負責重驗會籍與接收撤銷通知。公會頁和聊天室各自訂閱同一份查詢，任一處未載入時，另一處仍可核對或重試。`useGuild` 記住開始讀取詳情時的清單版本。較新的清單與詳情職務不同，先收起受限內容，再以新請求核對詳情。連續兩份清單的 `joined_at` 不同也重讀。若詳情已確認本人是成員，清單卻缺少這次入會，僅自動補讀一次清單，再失敗就顯示重試。
- `useGuildFormOwner` 將表單綁定帳號、公會、職務與入會時間。首次進入時等已加入清單核對完成才開放編輯，並比對詳情中本人的入會時間。重讀身分失敗或會籍未明時暫存原草稿，確認是同一次入會才可恢復。收到本人離會、房間撤銷或確認會籍已更換時卸載表單。寫入回應與離會導向都比對原會籍。新會籍仍待確認時，原離會結果不會取消清單查詢。
- `useGuildRevoked` 共用會籍、職務與訂閱撤銷的判斷。主動離會、解散和清單或詳情確認資格變動時，公會模組先核對會籍版本與入會時間，再將帳號、範圍與來源交給[隊伍模組](party.md)的 `revokeGuildParties`。來源區分首次完整清單、後續清單與會籍失效。尚無會籍清單時，詳情確認失權也會通知隊伍模組。降職不論由推播、幹部房撤銷或訂閱遭拒、詳情或清單先得知，都交給隊伍模組的 `loseGuildRole`，由它判斷這次降職是否已處理過。幹部專屬讀取因登入或帳號狀態被拒時也當成降職，重讀確認仍是幹部就清除紀錄。公會模組的 `demote` 另外更新會籍清單的職務，並作廢降職前送出的清單。清單或詳情確認仍是幹部時呼叫 `regainGuildRole`。
- 會籍清單經 `src/shared/api` 的 `readCurrent` 讀取。清單還沒有某個公會、詳情先確認不是成員時，`removeMembership` 以 `outdateReads` 記下這個公會，讀取中的清單若仍列出它就整份重讀。只去除一家會被當成確認離會，因此不逐項去除。反過來，公會詳情回 404，或公告與成員分頁遭拒時，`confirmedSince` 核對讀取期間清單是否已重新確認會籍，已確認就只重讀詳情，不撤下會籍。
- 重驗時即使公會訂閱已卸載，`useGuildFormOwner` 仍接收本人的職務變更與幹部房撤銷。失去管理權時清除舊操作，保留同一次會籍的聊天。`useGuildWriteAccess` 在身分核對後確認公會詳情和已加入清單已讀取成功且有效，兩者都沒有進行中的重讀，職務和入會時間仍符合原操作。
- `membershipCheck` 讓公會頁、表單和聊天共用每輪核對結果。`membershipReads` 以查詢物件為鍵，記住本輪的取消訊號、開始時的更新次數和前後兩版識別。收到新結果且本輪未取消才採用新版。取消時還原的快取不會恢復發送。查詢重建後即使更新次數與舊查詢相同，兩份清單也能分辨。
- 表單記住開放編輯時的清單版本。後續清單否定原職務，或詳情先確認降職時，立即卸載舊表單。待審資料、幹部房或寫入明確拒絕授權時，`['guild', 'denied', guildId, accountId]` 記錄拒絕次數，讓原操作失效。離頁即釋放，這個值不能授予任何權限。原本在設定頁的會長仍能重試讀取，不必保留舊表單。
- 查詢鍵 `['guild', 'list', params]`、`['guild', 'mine', accountId]`、`['guild', 'detail', guildId, accountId]`、`['guild', 'members', guildId, accountId]`、`['guild', 'requests', guildId, accountId]`、`['guild', 'announcements', guildId, accountId]`、`['guild', 'match', guildId, ...]`。公會隊伍使用隊伍模組的 `partyKeys.guild(guildId)`，後面加上入會時間與帳號。公會行事曆是 `['guild', 'calendar', guildId, joinedAt, accountId]`。
- 成員與待審清單使用游標分頁和虛擬列表。只有管理者掛載待審查詢及幹部房間。本人收到職務異動、離會或房間撤銷時，先清掉詳情中的舊職務，再重新讀取。成員與待審查詢離頁即釋放，限流倒數獨立保存。
- 送出入會、成員與公告操作前，以 `useMemberWrite` 核對身分，確認頁面與對象仍有效後才取得冪等鍵。入會密碼只留在表單，不寫入查詢鍵、網址或儲存空間。
- 生成配對後讓 `party` 匯出的查詢鍵失效（公會隊伍、個人行事曆）。
- 內建公會圖示放在 `src/features/guild/icons/`：`guild-default.png` 是預設盾徽，`guild-01.png` 到 `guild-32.png` 是可挑選的圖示，都是 160 × 160 的 PNG。

## Invariants and gotchas

- 已經使用過的內建圖示不能修改內容或刪除，重新壓縮也算修改。公會存的是圖檔的 SHA-256，內容改變後，使用該圖示的公會會變回預設盾徽。要調整就新增一個檔案，舊檔繼續保留。
- 契約只說明 `icon_version` 是版本，沒有寫明算法。前端依目前後端的行為，以圖檔內容的 SHA-256 比對。後端更改算法時，所有公會都會顯示預設盾徽，已列入 [Roadmap](../roadmap.md)「待後端定案」。
- 公會的畫面、文案與圖示只在公會路由載入，不進首頁的 JavaScript。
- `guild:{id}` 只有成員能訂閱。還沒加入的人經由自己的帳號房間收到審核結果，觸發會籍與詳情重讀，不輪詢公會資料。
- 後端的 `capacity` 與 `min_level` 保留在契約中，前端不顯示也不送出。
- `description_html` 與 `body_html` 只經 `src/shared/text` 的 DOMPurify 元件顯示；Tiptap 編輯器以動態載入的方式只在編輯公告時載入，不進主要 bundle。
- 公會行事曆的週曆元件是 `src/shared/ui/week-calendar.tsx`，日期運算在 `src/shared/time/week.ts`，與個人行事曆共用，不含公會的資料型別。日期以臺灣的 `YYYY-MM-DD` 字串傳遞。
- 轉讓或離會成功、成員或待審清單遭拒、收到本人職務異動或 `subscription.revoked` 時，先撤下受限清單並退訂幹部房間，等重新確認身分與會籍再決定是否顯示。結果不明的操作只在原頁保留，恢復後再核對帳號、職務與操作對象。
- 會長升降其他成員職務或收到他人職務變更推播時，只重讀公會詳情和成員名單。這些變動不影響本人的會籍、待審清單和公告。
- 離會成功、寫入回覆 `GUILD_NOT_FOUND` 或詳情已確認本人有更新的入會時間時，`retireMembership` 立即移除對應的原會籍。同步撤下對話和待送訊息，保留進行中的查詢，排除該查詢回覆的舊會籍。即使撤銷與非成員詳情都先到，也要等正在讀取的清單確認是否已重新入會，再決定是否離開成員頁。解散時由 `forgetGuilds` 移除該公會。兩者都保留其他會籍的核對狀態，不能把本機篩選當成伺服器確認。解散成功由仍在原帳號與公會的頁面處理導向，無須等待設定表單或詳情恢復。
- 完整名單合併公會詳情的會長與幹部及成員分頁，以帳號去重。會長排第一，再列幹部，最後按原分頁順序顯示一般成員。

## 開發內容與對照

| Roadmap | 內容 | YouTrack |
|---|---|---|
| F4.1 | 公會列表、探索、建立、設定、解散 | `OS-14`、`OS-15`、`OS-16` |
| F4.1 | 內建公會圖示（`icon_base64`、`icon_version`） | `OS-37` |
| F4.2 | 入會與審核、成員與職務、轉讓、離會 | `OS-14`、`OS-16` |
| F4.3 | 公會文字分頁、公告（Tiptap）、整合 `messaging` 公會聊天 | `OS-15`、`OS-17` |
| F4.4 | 公會隊伍、公會行事曆 | `OS-15`、`OS-18` |
| F4.5 | 配對偏好、BOSS 設定、候選、試算、生成、紀錄 | `OS-19`、`OS-20` |

## Unverified

- 主要成員沒有角色 ID 或頭像版本，目前以名稱首字顯示。配對查詢鍵待對應功能開發時核對。
