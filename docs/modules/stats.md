---
description: stats 模組的定位、契約範圍與技術限制；實作在線人數、線上成員搜尋或統計摘要前先讀（業務規則見 docs/flows/direct-messages.md）
covers:
  - src/features/stats/
doc_type: module
---

# `features/stats` — 在線統計與線上成員

## Responsibility

- 負責：在線人數、線上角色列表與組合搜尋（含私訊入口）、公開統計摘要。
- 不負責：私訊對話本體（經 `messaging` 的公開介面切換右欄）。
- 業務規則：[direct-messages](../flows/direct-messages.md)。

## Entrypoints

| 類型 | 項目 | 備註 |
|---|---|---|
| 路由 | `/online` | 手機的線上成員頁，F5.2 開發 |
| REST | `GET /stats/online`、`GET /stats/online-characters`（`q`、`job_class_id`、`min_level`、`max_level`、游標分頁） | public，已開放 |
| REST（未開放） | `GET /stats/summary` | 契約標 `x-oneshort-mounted: false` |
| 對其他模組 | 線上成員 `OnlineMembers` | 由 `index.ts` 匯出，`src/routes/-community.tsx` 在桌機以 portal 放進左側選單下方 |
| 即時事件 | `system.online_count`、`system.online_characters_changed` | 經 `broadcast` |

## Flow

- `system.online_count` > 事件的人數直接寫入在線人數的查詢資料，不重讀（[決策](../decisions/realtime-query-invalidation.md)）；`system.online_characters_changed` > `events.ts` 以 `src/shared/realtime` 的 `useThrottledReread` 錯開並合併 > 線上角色查詢失效
- 名單：`online-members.tsx` 停止輸入後才套用條件 > `rules.ts` 的 `onlineFilters` 檢查等級並轉成查詢參數 > 分頁讀取，捲到最後時讀下一頁

## Shared state

- 查詢鍵 `['stats', 'online']`、`['stats', 'online-characters', params]`、`['stats', 'summary']`。

## Invariants and gotchas

- 後端暫時算不出在線人數時回 0，和讀取失敗一樣不顯示人數。
- 手機的人數在頂列，桌機的人數在「線上成員」標題旁。桌機仍掛載頂列的 `OnlineCount` 只是不顯示，因為由它接收 `system.online_count`。
- 桌機的名單在每一頁都顯示，搜尋條件只是元件狀態，不放進網址。`/online` 的條件放在網址搜尋參數，以 `validateSearch` 驗證（[tech-stack](../conventions/tech-stack.md)）。
- 名單可能上千列，以虛擬捲動只繪製看得見的列。
- `OnlineMembers` 和聊天一起動態下載，不計入[首頁 JavaScript 上限](../conventions/ui-quality.md)。

## 開發內容與對照

| Roadmap | 內容 | YouTrack | 後端相依 |
|---|---|---|---|
| F2.2 | 大廳在線人數 | — | — |
| F5.2 | 桌機左側的線上成員與組合搜尋（提前開發） | `OS-21` | `OS-76`（已完成） |
| F5.2 | 手機的 `/online`、私訊入口 | `OS-21` | 私訊待後端掛載路由 |

## Unverified

- 手機的 `/online` 與統計摘要尚無程式；F5 依實作核對。
