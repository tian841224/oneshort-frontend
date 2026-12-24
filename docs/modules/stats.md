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
| 路由 | `/online` | — |
| REST | `GET /stats/online` | public，已開放 |
| REST（未開放） | `GET /stats/online-characters`（`name`、`job_class_id`、`min_level`、`max_level`、游標分頁）、`GET /stats/summary` | 契約標 `x-oneshort-mounted: false` |
| 即時事件 | `system.online_count`、`system.online_characters_changed` | 經 `broadcast` |

## Flow

- `system.online_count` > 事件的人數直接寫入在線人數的查詢資料，不重讀（[決策](../decisions/realtime-query-invalidation.md)）；`system.online_characters_changed` > 線上角色查詢失效

## Shared state

- 查詢鍵 `['stats', 'online']`、`['stats', 'online-characters', params]`、`['stats', 'summary']`。

## Invariants and gotchas

- 後端暫時算不出在線人數時回 0，和讀取失敗一樣不顯示人數。
- 搜尋條件放在網址搜尋參數，以 `validateSearch` 驗證（[tech-stack](../conventions/tech-stack.md)）。

## 開發內容與對照

| Roadmap | 內容 | YouTrack | 後端相依 |
|---|---|---|---|
| F2.2 | 大廳在線人數 | — | — |
| F5.2 | 線上角色名單、組合搜尋、私訊入口 | `OS-21` | `OS-26` 已完成，待後端掛載路由 |

## Unverified

- 線上角色與統計摘要尚無程式；F5 依實作核對。
