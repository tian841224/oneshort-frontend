---
description: 公會探索、建立、入會審核、成員職務、公會公告、即時權限收回與公會圖示的流程與業務規則；改公會功能前先讀
covers:
  - src/features/guild/
doc_type: flow
---

# 公會與入會

## Trigger

- 使用者瀏覽 `/guilds`、進入 `/guilds/$guildId`、建立公會或申請入會。
- 幹部審核入會、調整職務；收到 `guild.*` 事件或 `subscription.revoked`。

## Steps

- 入會：公會首頁 > `POST /guilds/{guildId}/join-requests` > 幹部收到 `guild.join_request.created` > `PATCH /guilds/{guildId}/join-requests/{requestId}` > 申請人收到 `guild.join_request.reviewed`
- 職務：成員列表 > `PATCH /guilds/{guildId}/members/{accountId}` > `guild.member_role_changed` > 相關查詢失效
- 公告：公告編輯（Tiptap）> `POST`／`PATCH /guilds/{guildId}/announcements…` > `guild.announcement.*` > 列表失效

## Business rules

- 〔後端〕入會方式有三種，能否入會與是否需要審核 → 以後端回應為準。
- 〔前端〕「我的公會」右側留白；成員欄顯示加入時間；入會審核按鈕放在角色右側。
- 〔前端〕點公會公告的箭頭 → 就地展開或收合，不跳轉頁面。
- 〔後端〕公會描述、公告與聊天的 `body_html` 已由後端白名單清洗 → 前端仍只經 `src/shared/text` 的 DOMPurify 元件顯示；Tiptap 只啟用後端白名單內的格式。
- 〔後端〕被降職、離會、公會解散或訂閱被收回 → 失去幹部權限；前端收到 `guild.member_role_changed`、`guild.member_left`、`guild.disbanded` 或 `subscription.revoked` 時，立即移除幹部入口並退出受限畫面（入會審核、配對管理）。
- 〔後端〕公會圖示只接受公開 HTTPS 圖片直連，單張上限 512 KB（524,288 位元組）→ 不符時後端拒絕儲存並回錯誤碼（待 `OS-37`）。前端不自行下載圖片檢查大小。
- 〔前端〕公會圖示顯示 → 等比例填滿並置中裁切，公會首頁桌機 76 × 76 px、手機 46 × 46 px；網址只放進 `<img src>`，加 `referrerpolicy="no-referrer"`。

## Failure modes

- 幹部操作時權限已被收回 → 後端回 403，前端重讀公會與成員資料並收起幹部入口。

## Unverified

- 三種入會方式的契約值與畫面文案，F4.2 依契約核對。
