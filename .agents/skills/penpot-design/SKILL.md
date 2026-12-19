---
name: penpot-design
description: "查詢 OneShort 的 Penpot 畫板、元件或樣式，新增或調整 UI、版面與互動狀態，或用 Playwright 對照設計稿驗收時使用。"
---

# OneShort 設計稿

## 選畫板

依[設計稿索引](../../../docs/conventions/design.md)確認需求、畫面狀態、主題及核准版本。先看手機，再看同編號桌機，例如「所有房間」用 `UI-001-M`、`UI-001-D`。只查單一裝置時讀指定版本即可。

查詢可以讀草稿。實作與驗收只用已核准的畫板，排除舊版與比較稿。缺圖、未核准或無法辨別版本時，列出受影響的畫面，待擁有者確認後再實作。畫面與 [flows](../../../docs/flows/README.md) 衝突時依流程規則並回報差異。

## 唯讀連線

- 只連 Penpot 官方雲端（`design.penpot.app`）。Codex 用 `penpot-cloud`，Claude Code 的 `penpot` 也須指向雲端。不可啟動或改連本機 MCP。含權杖的網址只存於使用者個人設定，勿輸出或寫入 repo；Claude Code 以 `claude mcp add --transport http -s user penpot "<含個人權杖的網址>"` 設定，改過設定後以 `/mcp` 重新連線。
- 每個對話首次使用前讀一次 `high_level_overview`。若有多個工作階段，依使用者選擇傳入 `sessionId`。已允許任選時，可在同一檔案 ID 的分頁間重試。每次用 `execute_code` 讀畫板前先核對 `penpot.currentFile` 是 `OneShort`，檔案不符就停止。勿將工作階段 ID 寫死。
- 連線失敗時先確認雲端設定。若外掛未連線或分頁暫停，請使用者切回 `OneShort`、連線並保持 MCP 外掛開啟。無法讀取時回報卡在哪一步，不以索引代替實測。

## 讀取與驗收

1. 從 `currentFile.pages` 的 `page.root.children` 找出符合編號、裝置和主題的 `board`。只讀目標畫板與相關圖層，依需要取得尺寸、相對位置、間距、字型、色彩與圓角。查詢到此即可回報畫板名稱與實測值。
2. 比對外觀時，在同一工作階段用 `export_shape` 傳入畫板的 `shapeId` 匯出 PNG。若回傳空資料，核對 `penpot.currentPage`。若停在其他頁，請使用者切到目標頁後再試。不要自行切頁、變更選取或修改設計稿。
3. 實作後依 `OS-A-1` 與對應議題重現狀態，用 Playwright 在本機依畫板尺寸截取手機、桌機畫面。對照 PNG 檢查排版、樣式與互動狀態，記錄畫板編號與差異。缺少對照圖的項目列為未驗證。依[測試規範](../../../docs/conventions/testing.md)執行裝置測試並附截圖。
