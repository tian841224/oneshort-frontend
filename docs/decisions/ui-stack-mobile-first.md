---
description: 為什麼選 Tailwind CSS v4 + shadcn/ui、手機優先，以及 Penpot 設計 token 的對應方式；加元件、改樣式或主題前先讀
covers:
  - src/shared/ui/
  - src/routes/
doc_type: decision
---

# Tailwind CSS v4 + shadcn/ui，手機優先

## Context

- 2026-12-17 確認：手機優先（玩家常在遊戲中用手機看隊伍），設計稿用 Penpot。
- 畫面需要貼合自訂設計，且要有可存取的彈出層、選單、對話框等基礎元件。

## Decision

- 樣式用 Tailwind CSS v4，元件用 shadcn/ui：元件原始碼複製進 `src/shared/ui`，可直接照 Penpot 設計修改。
- 主題以 CSS 變數定義，Penpot 的設計 token 對應成這些變數；不在元件內寫死顏色、間距與字級。
- 手機優先：先寫手機樣式，再用斷點加桌機樣式。單層操作（篩選、密碼輸入、單席條件調整）在手機用底部抽屜（Drawer）、桌機用對話框（Dialog），兩者共用同一份開關狀態；多步驟或巢狀操作（例如公會配對偏好）在手機改用全螢幕覆蓋層（Full-screen Sheet）搭配內部步驟切換，避免疊兩層底部 Drawer。
- 每個里程碑先在 Penpot 定手機版主要畫面與狀態，再實作。

## Alternatives

- **MUI、Mantine 等完整元件庫**：自帶的視覺風格與樣式較重，要貼合自訂設計得持續覆寫。不採用。
- **CSS Modules 自建全部元件**：要自己處理彈出層、焦點管理與鍵盤操作的無障礙細節，成本高。不採用。

## Consequences

- shadcn/ui 的元件複製進 repo 後由本 repo 維護，上游更新不會自動套用。
- `src/shared/ui/theme.css` 依 DS-01 的語意定義五組色票，`global.css` 將 `--canvas`、`--primary`、`--on-primary` 等對應到同名 Tailwind 色彩，並統一間距、圓角、字級與版面尺寸。以 1024px 為斷點，桌機左右欄固定 246px、392px，中欄使用剩餘寬度。
- 站內保留 shadcn/ui Button 的變體寫法。彈出層以原生 `<dialog>` 配合靜態 CSS 實作，瀏覽器負責模態焦點限制與取消事件。單層操作使用 `drawer`，多步驟使用 `sheet`。設定、快速登入、註冊、角色表單、確認提醒、房間密碼與建房依核准畫面使用 `compact`，建房的席位條件與選角取代原本的視窗，不疊兩層，兩種裝置皆以原頁置中視窗顯示，最寬 360 px，內容超出可用高度時在視窗內捲動。
- 全站字型使用自架的 Noto Sans TC，載入方式與設計稿字型不同時的處理見 [web-font-noto-sans-tc](web-font-noto-sans-tc.md)。
- 畫面狀態、無障礙與效能預算見 [ui-quality](../conventions/ui-quality.md)。
