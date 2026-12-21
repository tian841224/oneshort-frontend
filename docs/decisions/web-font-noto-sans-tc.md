---
description: 為什麼全站字型用自架的 Noto Sans TC、怎麼載入，以及 Penpot 設計稿字型與實作不同時以哪個為準；加字型、改字重或調整字型載入前先讀
covers:
  - src/main.tsx
  - src/shared/ui/
  - package.json
doc_type: decision
---

# 全站字型使用自架的 Noto Sans TC

## Context

- 2026-12-20 擁有者決定全站統一使用 Noto Sans TC，讓 iOS、Android、Windows 看到的中文字形一致。
- 站台 CSP 是 `font-src 'self'`（[security](../conventions/security.md)），不能從 Google Fonts 等第三方載入字型。
- 繁體中文字型完整一個字重有數 MB，整檔載入會拖慢手機首次載入（[ui-quality](../conventions/ui-quality.md) 的 LCP ≤ 2.5 秒）。
- Penpot 設計稿多數畫板仍以 Source Sans Pro 繪製；擁有者決定不逐張改設計稿字型，以本文件為準。

## Decision

- 全站字型為 Noto Sans TC，CSS 字型堆疊為 `'Noto Sans TC', system-ui, -apple-system, 'PingFang TC', 'Microsoft JhengHei', sans-serif`；字型尚未載入或缺字時退回系統字型。
- 以 `@fontsource/noto-sans-tc`（OFL-1.1）自架：字型檔隨建置產物從本站同源提供，符合 `font-src 'self'`。
- 只載入字重 400 與 700（分別匯入 `400.css`、`700.css`）；需要其他字重時先改本文件。
- 依 Unicode 範圍拆成多個 woff2 子集（`unicode-range`），瀏覽器只下載畫面實際用到的字元所在的檔案；`font-display: swap`，字型載入前先以系統字型顯示文字，不留白。
- 字型在 `src/main.tsx` 匯入一次，主題 token 的字型變數（`font.family.base`）指向上述字型堆疊。
- Penpot 設計稿的字型與本文件不同時，實作一律用 Noto Sans TC；字級、字重、行高與間距仍照設計稿與設計 token。驗收比對截圖時，字形差異不算不符，換行或溢出才算。

## Alternatives

- **系統字型**：不需下載、最快，但各平台中文字形不同（PingFang、Noto Sans CJK、微軟正黑體），擁有者要求統一外觀。不採用。
- **從 Google Fonts 載入**：違反 `font-src 'self'`，且會讓使用者的 IP 被第三方看到。不採用。
- **自行用工具產生子集檔**：要維護子集清單與產生流程；Fontsource 已提供拆好的子集與 `@font-face`。不採用。
- **把 Penpot 所有畫板改成 Noto Sans TC**：檔案近千張畫板，以外掛逐張修改每張要存檔一分鐘以上，估計要十小時以上。擁有者決定不改，以本文件為準。

## Consequences

- F0.4 已安裝 `@fontsource/noto-sans-tc` 並寫入 [tech-stack](../conventions/tech-stack.md)。
- 首次載入多出字型下載；字型檔不計入首頁 JavaScript 的 200 KB 預算，但 F0.6 的效能檢查與 F6 的 Web Vitals 要涵蓋字型載入後的 LCP 與 CLS。
- 字型換上時字寬改變可能造成版面位移（CLS）；有固定寬度的元件（按鈕、篩選鈕、底部導覽）要在實作時以 Noto Sans TC 實測，不能照 Source Sans Pro 的設計稿尺寸寫死。
- Penpot 的手機、桌機與 `03  設計系統` 頁面使用的字型包含 Noto Sans TC 與 Source Sans Pro。實作統一使用 Noto Sans TC。
- F0.4 實測 5.3.2 的 400、700 字重共輸出 216 個 woff2 子集，合計約 4.64 MB，依頁面用字按需載入。`vite.config.ts` 對 woff、woff2 關閉內嵌，以符合 `font-src 'self'`。

## Unverified

- 手機頁改成 Noto Sans TC 後，篩選鈕「所有職業 ⌄」、「主教 ⌄」等文字在原尺寸下會換行；實作時依實測調整元件寬度。
