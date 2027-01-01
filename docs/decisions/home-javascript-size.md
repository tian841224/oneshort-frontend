---
description: 為什麼首頁 JavaScript 大小不設上限、改用哪些檢查，以及哪些情況沒有自動檢查；調整首頁大小檢查或新增首頁匯入前先讀
covers:
  - scripts/check-size.ts
  - scripts/check-size.test.ts
doc_type: decision
---

# 首頁 JavaScript 大小只供參考，不設上限

## Context

- `scripts/check-size.ts` 原本在首頁 JavaScript 經 gzip 後超過 200,000 位元組時，讓 `pnpm check` 與 CI 失敗。
- `develop` 在 `795192f` 時，首頁是 199,975 位元組，距離上限 25 位元組。
- 專案擁有者決定拿掉這個上限，只在開發時做這項檢查，並於 2027-01-02 確認以本文件記錄。

## Decision

- `pnpm check` 每次都列出首頁 JavaScript 經 gzip 後的大小，供開發時參考。不論多大都不會失敗，CI 也一樣。
- 以下檢查取代上限，不通過時 `pnpm check` 與 CI 都會失敗（[testing](../conventions/testing.md)）。
  - 首頁的檔案不得含有 DOMPurify 或 Tiptap。錯誤訊息會指出套件與檔案。
  - 辨認這兩個套件的字串在其他建置檔案裡找不到時也會失敗，避免套件改版後檢查失效卻沒有人發現。
  - 缺少必要的建置檔案，或腳本來源無法核對時失敗，列出的大小才可信。
- 效能預算指 LCP 與 CLS，由端對端測試檢查首頁，門檻不變。
- 首頁明顯變大時，在 PR 說明前後數字與原因（[ui-quality](../conventions/ui-quality.md)）。

## Alternatives

- **保留 200,000 位元組的上限，另外加上套件檢查**：任何大小的超出都會擋下合併。擁有者決定不設上限。不採用。
- **用 Vite 建置清單辨認套件**：清單只列出建置後的檔案，套件併入其他檔案時看不出來。因此改為尋找套件內部的固定字串。

## Consequences

以下情況沒有自動檢查，要靠開發時核對與 PR 審查。

- 首頁一般程式逐漸變大，只看得到列出的數字。
- DOMPurify 與 Tiptap 以外的套件進入首頁。之後安裝大型套件時，把它的辨認字串加入 `scripts/check-size.ts`，才會一併檢查。
- react-markdown 尚未安裝，`/admin/*` 也不在檢查範圍。兩者仍不得進入首頁。
- LCP 與 CLS 的測試在本機與 CI 的瀏覽器執行，不代表手機網路的實際表現，不能取代對大小的判斷。

要恢復上限時，先與擁有者確認並更新本文件。更新辨認字串不在此限。
