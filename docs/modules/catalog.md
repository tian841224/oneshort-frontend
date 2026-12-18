---
description: catalog 模組的定位、契約範圍、查詢快取與顯示 fallback；查詢或顯示職業、地圖、副本／BOSS 主檔前先讀
covers:
  - src/features/catalog/
doc_type: module
---

# `features/catalog` — 遊戲主檔

## Responsibility

- 負責：讀取與快取職業、地圖、副本／BOSS 目標主檔，提供查詢 hook 與 ID→名稱／顯示屬性的對照 helper。
- 不負責：任何寫入、權限判斷或篩選邏輯。

## Entrypoints

| 類型 | 項目 | 存取 |
|---|---|---|
| REST | `GET /catalog/job-classes`、`GET /catalog/maps`、`GET /catalog/raid-targets` | public |
| 即時事件 | 無 | — |

## Flow

- 元件 > `queries.ts` 的 hook > `api.ts` > `src/shared/api`

## Shared state

- 查詢鍵 `['catalog', 'job-classes']`、`['catalog', 'maps']`、`['catalog', 'raid-targets']`，被 `identity`、`party`、`guild`、`stats` 引用。

## Invariants and gotchas

- 主檔一律由瀏覽器以 TanStack Query 向後端抓取，不寫死在前端程式（[client-side-data](../decisions/client-side-data.md)）。
- 後端回應 `Cache-Control: public, max-age=300`，查詢設較長的 `staleTime`，避免切換頁面或視窗時重複請求。
- ID 在對照資料中查不到（載入中或後端新增項目）→ 顯示原始值或安全 fallback，畫面不報錯。

## 開發內容與對照

- F0：作為 Demo 自訂網域跨來源公開讀取的驗證項目；之後供 F1（建角職業）、F3（建房與篩選）、F4（BOSS 設定）、F5（線上成員職業篩選）使用。
- YouTrack：無獨立議題。

## Unverified

- 尚無程式；F0 依實作核對查詢鍵。
