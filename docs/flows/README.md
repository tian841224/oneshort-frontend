# 業務規則與功能流程

本目錄是前端**業務規則與功能流程的單一來源**，以功能為單位，可跨模組。模組文件（`docs/modules/`）只記模組定位、契約範圍與技術限制，不放業務規則。與 YouTrack `OS` 有差異時以本目錄為準，並依 [youtrack-sync](../../.agents/skills/youtrack-sync/SKILL.md) 同步回 YouTrack。

## 規則標記

每條業務規則寫成「條件 → 結果」，並標明由誰判斷：

- **〔後端〕**：後端判斷與執行的規則。前端程式不實作這個判斷，只呈現後端的回應、錯誤碼與事件；寫在這裡是讓前端知道該怎麼呈現、怎麼驗收。
- **〔共用〕**：後端驗證，前端也預檢，用來提早提示或停用操作。只用於簡單穩定、可由契約資料直接判斷的條件（例如欄位格式、等級是否在範圍內）。每條要附具體例子（輸入 → 預期結果），前端在該功能的 `rules.ts` 以純函式實作並以這些例子測試；與後端結果不同時以後端為準，並修正規則與文件。後端行為尚未確認的部分，預檢只能放寬、不能多擋：寧可讓使用者送出後由後端拒絕，也不讓後端允許的操作在前端無法送出。
- **〔前端〕**：前端自己的互動與呈現規則，例如視窗開在哪裡、狀態要保留什麼、怎麼顯示，由前端程式實作與測試。

複雜或常變的規則（排他、排序、配對、名額）一律標〔後端〕；前端需要事前提示時，請後端在回應中提供能力欄位（例如 `is_leader`、`viewer`），不在前端重寫規則。

標「待 `OS-*`」的規則依賴後端尚未完成的議題，後端完成前不上線。

## 文件

| 功能 | 文件 |
|---|---|
| 訪客、登入與 session | [identity-session](identity-session.md) |
| 角色管理與頭像 | [characters](characters.md) |
| 大廳找房與加入隊伍 | [party-join](party-join.md) |
| 建房與房內管理 | [party-room](party-room.md) |
| 個人行事曆 | [personal-calendar](personal-calendar.md) |
| 公會與入會 | [guild](guild.md) |
| 公會 BOSS 配對與公會行事曆 | [guild-matching](guild-matching.md) |
| 大廳、隊伍與公會聊天 | [chat](chat.md) |
| 私訊與線上成員 | [direct-messages](direct-messages.md) |
| 站內通知 | [notifications](notifications.md) |
| 系統公告、跑馬燈、問題回報與管理後台 | [system-announcements](system-announcements.md) |
| 主題偏好 | [theme-preference](theme-preference.md) |
