---
description: 前端各功能模組（src/features/*）與基礎層（src/shared/*）的定位、分類邊界、Roadmap 與 YouTrack 總對照表；規劃功能或查詢商業邏輯歸屬前先讀
covers:
  - src/features/
  - src/shared/
doc_type: module
---

# 功能模組總覽與商業邏輯索引

本目錄是 OneShort 前端**模組定位、開發內容與前端商業邏輯的單一來源**。若與 YouTrack `OS`（`OS-A-1` 與 `OS-*` 議題）有差異，以本 repo 為準並同步至 YouTrack（見 [youtrack-sync](../../.agents/skills/youtrack-sync/SKILL.md)）。

後端授權、名額計算與 API 型別仍以 [openapi.json](../../src/contract/openapi.json) 為準；前端不在程式內自行實作業務判斷，本目錄記錄的是使用者互動流程、畫面呈現規則、狀態邊界與驗收條件。

## 模組分類總表

`src/features/` 的 7 個模組與 [openapi.json](../../src/contract/openapi.json) 的 7 個 tag 一一對應；跨功能且不含業務語意的基礎設施放 `src/shared/`。

| 層／模組 | 定位 | 關鍵歸屬 | 對應里程碑 | 對應 YouTrack | 文件 |
|---|---|---|---|---|---|
| `src/shared/` | 全站技術底座（API、WS、UI 與主題、安全文字、時區、監控、錯誤碼文案） | 全站五款主題切換（`OS-36`）歸 `shared/ui` | F0、F2、F6 | `OS-36` | [architecture.md](../architecture.md)、[tech-stack.md](../conventions/tech-stack.md) |
| `features/catalog` | 遊戲靜態主檔（職業、地圖、副本／BOSS）唯讀查詢與對照 | 全站共用選項來源 | F0 | — | [catalog.md](catalog.md) |
| `features/identity` | 帳號身分、訪客、代碼＋PIN、Discord 登入／綁定、合併、多角色管理 | 角色頭像設定（`OS-37`）歸此模組 | F1、F2.5 | `OS-3`、`OS-37` | [identity.md](identity.md) |
| `features/party` | 組隊核心：大廳房間列表／篩選／預覽、快速加入、建房與空位、申請審核、隊伍房內操作、我的隊伍與個人行事曆 | 個人行事曆（`OS-35`）歸此模組，共用週曆元件 | F3、F4（個人行事曆） | `OS-1`、`OS-2`、`OS-4`～`OS-11`、`OS-22`、`OS-35` | [party.md](party.md) |
| `features/guild` | 公會探索、建立管理、入會審核、成員職務、公會公告、公會隊伍、公會行事曆、BOSS 自動配對 | 公會圖示設定（`OS-37`）歸此模組 | F4 | `OS-14`～`OS-16`、`OS-18`～`OS-20`、`OS-37` | [guild.md](guild.md) |
| `features/messaging` | 所有即時訊息與站內通知：大廳聊天、隊聊、公會聊天、一對一私訊、通知中心 | 通知中心（`OS-13`）與右欄聊天／私訊切換（`OS-12`、`OS-23`、`OS-24`）歸此模組 | F2、F3、F4、F5 | `OS-12`、`OS-13`、`OS-17`、`OS-23`、`OS-24` | [messaging.md](messaging.md) |
| `features/moderation` | 系統公告、跑馬燈、問題回報與管理後台（`/admin/*`） | 系統公告、跑馬燈、問題回報歸此模組 | F2、F5 | — | [moderation.md](moderation.md) |
| `features/stats` | 在線人數、線上角色搜尋（含私訊入口）與全站統計摘要 | 線上成員搜尋（`OS-21`）歸此模組 | F2、F5 | `OS-21` | [stats.md](stats.md) |

## 全站共用互動原則（Penpot A.4）

- **設定與表單一律原畫面彈窗**：建立與編輯房間、單席與批次空位條件、角色管理、公會配對偏好、房間篩選、房間密碼驗證、主題設定，皆在原畫面以彈窗開啟，不新增路由，完成時不跳轉成功頁，儲存成功後原地更新畫面。桌機統一用 Dialog；手機依複雜度分流——單層操作用底部 Drawer，多步驟或巢狀操作（建房、配對偏好）用全螢幕覆蓋層（Full-screen Sheet）搭配內部步驟切換，不疊兩層底部 Drawer。
- **桌機右欄持久面板與狀態拆層**：桌機版右側面板統一承載聊天室（大廳／隊聊／公會／私訊）與房間卡即時預覽，掛載於 `src/routes/__root.tsx`；在房內切換空位開關、調整條件或切換視圖時，全程保留目前對話、未送出草稿與捲動位置。實作時不引入全域狀態套件，但將「目前面板／頻道選擇（Context）」與「各聊天室草稿及捲動位置（`features/messaging` 內的輕量外部 store，如 `useSyncExternalStore`／`Map`）」拆開，避免打字或 hover 房間卡觸發整個外框重繪。
- **全站五款主題切換（`OS-36`，F0.4）**：
  - 入口位於「設定 → 偏好 → 主題」（頂列不另設按鈕），提供 5 款配色（預設深灰橘、星夜藍紫、弓箭手村、魔法森林、天空之城）。
  - 點選立即全站預覽、不重整頁面、不寫入儲存；按「儲存」才寫入 `localStorage` 並關閉視窗；按「取消」或關閉鈕還原開啟前主題。
  - 切換時保留所在頁面、捲動位置、篩選條件、配對試算結果與未送出草稿。
  - 因本站採靜態嚴格 CSP（`script-src 'self'`），避免載入閃爍的初始化須以同源外部靜態腳本（例如 `public/theme-init.js`，非 inline script）於 `<head>` 同步套用 `data-theme`，並以 `try/catch` 包覆 `localStorage` 讀取與主題白名單驗證，無紀錄、值無效或停用儲存時靜默退回預設配色。

## 跨模組依賴規則

- 各功能模組之間只能透過對方的 `index.ts` 互動，禁止深入內部目錄（見 [feature-module.md](../conventions/feature-module.md)）。
- 常見跨模組協作：
  - `catalog`：被 `identity`、`party`、`guild`、`stats` 唯讀引用。
  - `identity`：提供目前帳號／角色查詢與登入對話框觸發介面，被需要身分的操作呼叫。
  - `messaging`：提供右欄聊天／私訊切換介面與聊天面板元件，由 `party`（隊聊／成員列私訊）、`guild`（公會聊天）、`stats`（線上成員私訊）組合使用。
  - `party` 與 `guild`：公會行事曆與個人行事曆共用無業務依賴的週曆展示元件（放 `src/shared/ui/`）。
