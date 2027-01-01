---
description: 前端 7 個功能模組（src/features/*）與 src/shared/ 的定位、分類邊界、跨模組依賴，以及 Roadmap、YouTrack 與業務規則文件的總對照；規劃功能或判斷程式歸屬前先讀
covers:
  - src/features/
  - src/shared/
doc_type: module
---

# 功能模組總覽

## Responsibility

說明每個功能模組負責什麼、彼此怎麼依賴。模組文件只記定位、契約範圍、共用狀態與技術限制；**業務規則與功能流程寫在 [docs/flows/](../flows/README.md)**，不寫在模組文件。後端授權與 API 型別以 [openapi.json](../../src/contract/openapi.json) 為準。

`src/features/` 的 7 個模組與 openapi.json 的 7 個 tag 一一對應；跨功能且不含業務語意的基礎設施放 `src/shared/`。

| 層／模組 | 定位 | 對應里程碑 | 對應 YouTrack | 模組文件 | 業務規則 |
|---|---|---|---|---|---|
| `src/shared/` | 全站技術底座（API、WebSocket、UI 與主題、安全文字、時區、監控、錯誤碼文案） | F0、F2、F6 | `OS-36` | [architecture](../architecture.md) | [theme-preference](../flows/theme-preference.md) |
| `features/catalog` | 遊戲主檔（職業、地圖、副本／BOSS）唯讀查詢與對照 | F0 | — | [catalog](catalog.md) | — |
| `features/identity` | 身分、訪客、帳號＋PIN、Discord、多角色與頭像 | F1、F2.5 | `OS-3`、`OS-37` | [identity](identity.md) | [identity-session](../flows/identity-session.md)、[characters](../flows/characters.md) |
| `features/party` | 大廳房間、快速加入、建房與空位、申請審核、房內操作、我的隊伍、個人行事曆 | F3、F4.6 | `OS-1`、`OS-2`、`OS-4`～`OS-11`、`OS-22`、`OS-35` | [party](party.md) | [party-join](../flows/party-join.md)、[party-room](../flows/party-room.md)、[personal-calendar](../flows/personal-calendar.md) |
| `features/guild` | 公會、入會、成員職務、公告、公會隊伍與行事曆、BOSS 配對 | F4 | `OS-14`～`OS-16`、`OS-18`～`OS-20`、`OS-37` | [guild](guild.md) | [guild](../flows/guild.md)、[guild-matching](../flows/guild-matching.md) |
| `features/messaging` | 大廳／隊伍／公會聊天、私訊、右欄聊天容器、站內通知 | F2、F3、F4、F5 | `OS-12`、`OS-13`、`OS-17`、`OS-23`、`OS-24` | [messaging](messaging.md) | [chat](../flows/chat.md)、[direct-messages](../flows/direct-messages.md)、[notifications](../flows/notifications.md) |
| `features/moderation` | 系統公告、跑馬燈、問題回報、管理後台 | F2、F5 | — | [moderation](moderation.md) | [system-announcements](../flows/system-announcements.md) |
| `features/stats` | 在線人數、線上角色搜尋、統計摘要 | F2、F5 | `OS-21` | [stats](stats.md) | [direct-messages](../flows/direct-messages.md) |

## Entrypoints

- 各模組的 `index.ts` 是唯一對外入口（[feature-module](../conventions/feature-module.md)）。

## Flow

none

## Shared state

- 查詢鍵格式 `[功能, 資源, ...參數]`，由各模組 `index.ts` 匯出查詢鍵工廠供其他模組讓快取失效。
- 跨模組協作：
  - `catalog` 被 `identity`、`party`、`guild`、`messaging`、`stats` 唯讀引用。
  - `identity` 提供目前帳號與角色的查詢，以及開啟登入對話框的介面。
  - `messaging` 提供大廳與隊伍聊天的元件，由 `src/routes/-community.tsx` 組合 `party` 提供的在隊房間。私訊切換介面於 F5.2 加入，供 `party`、`guild`、`stats` 組合使用。
  - `party` 提供等級的格式檢查，由 `stats` 的線上成員搜尋引用。
  - `guild` 得知會籍或職務改變時，呼叫 `party` 的 `revokeGuildParties` 撤下該會的房間，並以 `useGuildRevoked` 共用撤銷的判斷。
  - `messaging` 使用 `party` 的 `PartySubscription` 訂閱隊聊，並以 `readPartyMessages` 讀取隊聊歷史，資格與讀取期限由 `party` 處理。`party` 不引用 `guild` 與 `messaging`。
  - `party` 的個人行事曆與 `guild` 的公會行事曆共用無業務依賴的週曆元件（`src/shared/ui/`）。

## Invariants and gotchas

- 模組之間只透過對方 `index.ts` 互動，不深入內部目錄。
- 模組文件不寫業務規則；新增或變更業務規則時改 `docs/flows/`，模組文件只在契約範圍或技術限制改變時更新。

## Unverified

- 已建立 `src/features/catalog/` 的唯讀查詢與對照功能，以及 `src/features/identity/` 的身分查詢與訪客建角流程。正式視窗接入情形見 [identity](identity.md)。
