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

- 查詢鍵 `['catalog', 'job-classes']`、`['catalog', 'maps']`、`['catalog', 'raid-targets']`，被 `identity`、`party`、`guild`、`messaging`、`stats` 引用。

## Invariants and gotchas

- 主檔一律由瀏覽器以 TanStack Query 向後端抓取，不寫死在前端程式（[client-side-data](../decisions/client-side-data.md)）。
- 職業、地圖、副本／BOSS 三個主檔 API 都不分頁，查詢契約沒有 `cursor` 參數。每次查詢都會在 `items` 一次回傳所有符合條件的資料，`next_cursor` 固定為 `null`。前端直接讀取 `data.items`，無須請求下一頁。
- 查詢的 `staleTime` 為 5 分鐘，與後端的 `Cache-Control: public, max-age=300` 一致。依各功能需要分開查詢，保留後端回傳的欄位與順序。副本與 BOSS 共用未指定 `kind` 的完整清單。地圖有八百多筆，只在需要時讀取，例如篩選視窗選了「練功」才傳入 `enabled`。
- 依 ID 查名稱時，職業與地圖使用數字，副本與 BOSS 使用 UUID。找不到時（例如尚未載入）回傳原始 ID 的字串。職業 ID `0` 也是有效值。
- 收到 429 且有 `Retry-After` 時，該主檔在期限內不因重新掛載、視窗聚焦或恢復連線而自動重抓。三個固定查詢在同一個 QueryClient 中保留（`gcTime: Infinity`），卸載超過 5 分鐘後仍保有限流期限。資料是否要重讀仍由 `staleTime` 決定。其他主檔可獨立讀取。畫面提供手動重試時也須依[後端契約](../conventions/backend-contract.md)等待倒數結束。

## 開發內容與對照

- F0 僅建立資料層，以測試專用頁面驗證匿名跨來源讀取三類主檔。測試頁不進入部署產物。F3.1 起大廳會讀取職業主檔，用來顯示房間的職業條件。
- 畫面隨各功能實作，包括 F1（建角職業）、F3（建房與篩選）、F4（BOSS 設定）、F5（線上成員職業篩選）。
- YouTrack：無獨立議題。

## Unverified

- `src/features/catalog/index.ts` 匯出 `useJobClasses`、`useMaps`、`useRaidTargets`、`catalogKeys` 與 `catalogName`。建角使用職業主檔，大廳的房間卡、篩選與預覽使用三種主檔。Demo 環境驗證留待部署後進行。
