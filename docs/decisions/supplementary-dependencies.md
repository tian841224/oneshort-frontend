---
description: 表單、網址搜尋參數、長列表與無障礙檢查的套件分工，調整這些工具前先讀
covers:
  - src/routes/
  - src/features/identity/
  - src/features/messaging/
  - src/features/party/
  - src/features/stats/
  - e2e/
doc_type: decision
---

# 表單、搜尋參數、長列表與無障礙檢查的依賴選擇

## Context

- 2026-12-19 架構審查發現三個缺口：
  - 技術棧禁止 schema 驗證函式庫，但大廳篩選、線上成員搜尋都把條件放在網址搜尋參數，這是使用者可任意改寫的不可信輸入。
  - 聊天紀錄、大廳房間列表、線上成員都可能有大量項目，手機上一次渲染全部會卡頓。
  - Roadmap F6 要做無障礙檢查，但沒有指定工具，等到上線前才檢查會累積大量返工。
- 訪客表單需要保留輸入、處理欄位錯誤，並依職業主檔及後端契約做格式預檢。相同欄位也會用在角色管理。

## Decision

- **React Hook Form** 沿用技術棧選定的表單工具，負責欄位狀態、驗證提示及送出流程。型別取自契約，預檢呼叫功能的 `rules.ts`，請求與重試交給 TanStack Query。
- **Valibot**：只用在 TanStack Router 的 `validateSearch`，無效值改用預設值。Valibot 1.x 實作 Standard Schema，可直接傳給 `validateSearch`，體積小且可 tree-shake。
- **TanStack Virtual**：用於筆數沒有上限的列表，與 TanStack Query 的游標分頁搭配。
- **@axe-core/playwright**：在端對端測試中檢查主要頁面，從 F0 起每個里程碑都跑。

## Alternatives

- **另外維護表單 schema** 會重複定義契約的限制，且仍須另外處理主檔選項與後端欄位錯誤。
- **手寫搜尋參數驗證函式**：每個路由各寫一套，容易漏掉型別轉換與預設值，且沒有型別推導。不採用。
- **Zod**：同樣支援 Standard Schema，但完整版體積較大；本專案只用來驗證搜尋參數，選較小的 Valibot。
- **不做虛擬捲動、只靠分頁**：房間列表與線上成員分頁載入越多，DOM 越大，仍會卡頓。不採用。
- **只在 F6 以人工檢查無障礙**：問題發現得太晚。不採用。

## Consequences

- Valibot 的用途限定在搜尋參數。表單使用 React Hook Form 內建規則，遇到 Unicode 字數等特殊限制時由 `validate` 呼叫共用預檢函式。
- 大廳與隊伍聊天不使用虛擬捲動。後端的歷史最多 100 則且不能翻頁，前端最多保留 300 則，DOM 不會持續變大。訊息高度不固定，還要維持在最下方，使用虛擬捲動反而要處理測量高度後的位移。公會聊天與私訊能翻頁，實作時再評估。
- 通知清單不使用虛擬捲動。後端只保留 7 天，前端捲到底才多讀 20 則，一般只會顯示幾十列。
- 端對端測試多一項 axe 檢查；違規項目在該里程碑內修正，不累積到 F6。
