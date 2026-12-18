---
description: catalog 模組的定位、契約範圍、開發內容與快取規則；查詢或顯示遊戲職業、地圖、副本／BOSS 主檔資料前先讀
covers:
  - src/features/catalog/
doc_type: module
---

# `features/catalog` — 遊戲主檔

## 定位與邊界

- **負責**：讀取與快取全站共用的遊戲靜態主檔資料（職業、地圖、副本／BOSS 目標），提供查詢 hook 與 ID→名稱／顯示屬性對照 helper。
- **不負責**：任何寫入操作、業務權限判斷或篩選邏輯。

## 契約範圍

| 類型 | 項目 | 備註 |
|---|---|---|
| REST | `GET /catalog/job-classes` | 公開 |
| REST | `GET /catalog/maps` | 公開 |
| REST | `GET /catalog/raid-targets` | 公開 |
| 即時事件 | 無 | 靜態主檔無推播事件 |

## 開發內容與對照

- **Roadmap**：F0（作為 Demo 自訂網域跨來源公開讀取的驗證項目），後續供 F1（建角職業）、F3（建房／篩選地圖與目標）、F4（公會 BOSS 設定與配對）、F5（線上成員職業篩選）使用。
- **YouTrack**：無獨立議題，為所有功能的前置資料來源。

## 商業邏輯與互動規則

- 所有主檔一律由瀏覽器透過 TanStack Query 直接向後端抓取，不寫死在前端程式碼中（見 [client-side-data.md](../decisions/client-side-data.md)）。
- 主檔變動頻率極低，查詢設定較長 `staleTime`，避免切換頁面或彈窗時重複發送請求。
- 若契約回傳的列舉或 ID 在前端尚未查到對照資料（例如主檔載入中或後端新增項目），顯示原始值或安全 fallback，不得讓畫面報錯。
