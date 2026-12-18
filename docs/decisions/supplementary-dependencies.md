---
description: 為什麼在技術棧補上 Valibot（只驗證網址搜尋參數）、TanStack Virtual 與 @axe-core/playwright；改搜尋參數驗證、長列表或無障礙檢查方式前先讀
covers:
  - src/routes/
  - src/features/messaging/
  - src/features/party/
  - src/features/stats/
  - e2e/
doc_type: decision
---

# 補充依賴：Valibot、TanStack Virtual、@axe-core/playwright

## Context

- 2026-12-19 架構審查發現三個缺口：
  - 技術棧禁止 schema 驗證函式庫，但大廳篩選、線上成員搜尋都把條件放在網址搜尋參數，這是使用者可任意改寫的不可信輸入。
  - 聊天紀錄、大廳房間列表、線上成員都可能有大量項目，手機上一次渲染全部會卡頓。
  - Roadmap F6 要做無障礙檢查，但沒有指定工具，等到上線前才檢查會累積大量返工。

## Decision

- **Valibot**：只用在 TanStack Router 的 `validateSearch`，無效值改用預設值。Valibot 1.x 實作 Standard Schema，可直接傳給 `validateSearch`，體積小且可 tree-shake。
- **TanStack Virtual**：用於可能超過一百筆的列表，與 TanStack Query 的游標分頁搭配。
- **@axe-core/playwright**：在端對端測試中檢查主要頁面，從 F0 起每個里程碑都跑。

## Alternatives

- **手寫搜尋參數驗證函式**：每個路由各寫一套，容易漏掉型別轉換與預設值，且沒有型別推導。不採用。
- **Zod**：同樣支援 Standard Schema，但完整版體積較大；本專案只用來驗證搜尋參數，選較小的 Valibot。
- **不做虛擬捲動、只靠分頁**：聊天要保留往上捲的歷史，分頁載入越多 DOM 越大，仍會卡頓。不採用。
- **只在 F6 以人工檢查無障礙**：問題發現得太晚。不採用。

## Consequences

- Valibot 的用途限定在搜尋參數；API 型別仍只來自 `src/contract/`，表單仍只用 React Hook Form 內建規則。
- 虛擬捲動的列表要處理動態高度與「新訊息時保持在底部」的捲動行為，F2.4 實作時一併測試。
- 端對端測試多一項 axe 檢查；違規項目在該里程碑內修正，不累積到 F6。
