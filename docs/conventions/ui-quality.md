---
description: 畫面的載入、空、錯誤與 404 狀態、無障礙標準、效能預算與瀏覽器支援；寫頁面、元件或收工驗收畫面前先讀
covers:
  - src/routes/
  - src/features/
  - src/shared/ui/
  - e2e/
doc_type: module
---

# 畫面狀態、無障礙與效能

## Responsibility

規定每個畫面都要一致處理的狀態（載入、空、錯誤、404、離線）、無障礙標準與效能預算。視覺樣式見 [ui-stack-mobile-first](../decisions/ui-stack-mobile-first.md)，錯誤碼與重試規則見 [backend-contract](backend-contract.md)。

## Entrypoints

none

## Flow

none

## Shared state

- 全站錯誤邊界與 404 頁掛在 `src/routes/__root.tsx`；離線提示由根版面依瀏覽器 `online`／`offline` 事件顯示。

## Invariants and gotchas

**畫面狀態**

- 每個讀取資料的區塊都要有載入、空與錯誤三種狀態：載入用骨架畫面，不讓版面跳動；空狀態說明目前沒有資料，有下一步時提供操作；錯誤狀態以錯誤碼查文案，提供「重試」。
- 寫入中的按鈕顯示處理中並停用，避免重複送出；完成後依各功能規則原地更新。
- 未預期的例外由路由的 `errorComponent` 接住，顯示錯誤頁與「重新載入」，並交給監控（F6 起 Faro）；不讓整頁白屏。
- 不存在的路由與查無資源（404）顯示同一個 404 頁；非管理員進入 `/admin/*` 也顯示 404。
- 離線時顯示全站提示、停用寫入按鈕；恢復後重新讀取（[backend-contract](backend-contract.md)）。

**無障礙**

- 目標 WCAG 2.2 AA：色彩對比、可見的焦點、鍵盤可操作、彈出層的焦點管理（shadcn/ui 的 Dialog、Drawer 已處理，自製元件比照）。
- 觸控目標至少 44 × 44 px（手機優先）。唯一的例外是寬度小於 360 px 時[週曆的日期按鈕](design.md#f44-公會行事曆)。
- 只有圖示的按鈕要有可讀名稱（`aria-label`）。
- 即時更新的區塊（聊天新訊息、通知數）使用適當的 `aria-live`，不打斷使用者輸入。
- 端對端測試以 `@axe-core/playwright` 檢查主要頁面，沒有嚴重（serious、critical）違規才算完成。

**效能預算**

- 開發時用 `pnpm check` 查看首頁（大廳）首次載入的 JavaScript 經 gzip 後的大小。數字只供參考，`pnpm check` 和 CI 不設上限（[home-javascript-size](../decisions/home-javascript-size.md)）。若明顯增加，核對新增的匯入及延後載入的時機，並在 PR 說明前後數字與原因。Tiptap、DOMPurify、react-markdown、`/admin/*` 不進入首頁 bundle（[tech-stack](tech-stack.md)），其中 DOMPurify 與 Tiptap 由 `pnpm check` [檢查](testing.md)。
- 以手機網路為準：Web Vitals 目標 LCP ≤ 2.5 秒、INP ≤ 200 毫秒、CLS ≤ 0.1，F6 起以 Faro 實際量測。
- 筆數沒有上限的長列表使用虛擬捲動（[tech-stack](tech-stack.md)）。

**瀏覽器支援**

- 以 [tech-stack](tech-stack.md) 的瀏覽器支援為準；手機與桌機版面都要核對。

## Unverified

none
