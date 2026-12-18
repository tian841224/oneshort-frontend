---
name: youtrack-sync
description: "同步本 repo 文件／進度與 YouTrack OS 專案（https://tian.youtrack.cloud/issues/OS）時使用：開始 Roadmap 項目時核對業務規則與前置卡、docs/flows/ 業務規則或需求變更時同步、完成項目時更新議題進度。"
---

# YouTrack `OS` 同步流程

確保本 repo 的 `docs/`（架構、慣例、決策、Roadmap、工作紀錄）與 YouTrack `OS` 專案在**商業邏輯、需求規格與開發進度**上保持一致。

## 專案與欄位對照

| 項目 | 值 |
|---|---|
| YouTrack 網址 | `https://tian.youtrack.cloud/issues/OS` |
| Project Key | `OS`（OneShort） |
| 知識庫總覽文章 | `OS-A-1`（前後端需求、商業邏輯與 Penpot 畫板對照） |
| 議題前綴 | `[F-*]` 前端需求、`[UI-*]` UI 規格、`[B-*]` 後端需求 |
| `State` 欄位值 | `To Do`、`Pending`、`Processing`、`Complete` |
| `Subsystem` 欄位值 | `前端`、`後端`、`UI` |

> 使用 `youtrack` MCP 工具操作（讀取用 `search_issues`、`get_issue`、`search_articles`、`get_article`；寫入用 `update_issue`、`add_issue_comment`、`update_article`、`create_issue`）。查詢議題或文章時注意分頁（`hasNextPage`／`nextPageOffset`），未讀完不推定不存在。

## 權威分工與衝突處理

- **業務規則與互動規格**：以本 repo `docs/flows/` 為單一來源；模組定位以 `docs/modules/` 為準，範圍與順序以 `docs/roadmap.md` 為準；後端授權與 API 型別以 `src/contract/openapi.json` 為準。
- **前端開發進度**：本地 `docs/roadmap.md`、`docs/progress/log.md` 與 YouTrack 對應 `OS-*` 議題的 `State` 保持同步。
- **衝突原則**：若本 repo `docs/` 與 YouTrack `OS`（`OS-A-1` 與對應 `OS-*` 議題）在商業邏輯、互動規格或需求範圍上不一致，**以本 repo 為準，並將本 repo 的內容同步更新回 YouTrack**（不以 YouTrack 覆蓋本 repo；寫入前依下方寫入授權規則列清單確認，或依使用者指示直接同步）。若發現 YouTrack 有本 repo 尚未收錄的新需求或後端狀態更新，先整理差異請使用者確認是否納入本 repo。

## 操作流程

### 1. 開始 Roadmap 項目時核對（唯讀，可自動執行）

只在開始一個新的 Roadmap 項目時執行；同一項目的後續工作階段與只改文件的工作略過。

1. 查詢本次 Roadmap 項目對應的 `OS-*` 議題（含關聯的 `[B-*]` 後端前置議題），需要時再查 `OS-A-1`。
2. 比對商業邏輯、設計稿連結、前置狀態與本地 `docs/` 是否一致；若有差異，依衝突原則回報。
3. 若確認開工且對應議題仍為 `To Do`，向使用者確認後改為 `Processing`。

### 2. 商業邏輯或需求變更（雙向同步）

討論或開發過程中確認商業邏輯、互動規則或需求範圍異動時：

1. 列出受影響的本地文件（`docs/flows/`、`docs/roadmap.md`、`docs/conventions/`、`docs/decisions/`）與 YouTrack 目標（`OS-A-1` 及對應 `OS-*` 議題）。
2. 同步更新兩邊，確保規則描述、邊界條件與狀態結論一致。
3. 不將後端內部實作細節寫進前端文件，維持契約層級描述（依 `AGENTS.md` §3）。

### 3. 收工進度同步

完成一個 Roadmap 項目（含完成檢查與收工紀錄）後：

1. 核對本地 `docs/roadmap.md` 勾選狀態與 `docs/progress/log.md` 新增紀錄。
2. 將對應的 YouTrack `OS-*` 議題更新 `State`（完成且對應 PR 合併後改為 `Complete`；仍在審核或受阻時留 `Processing` 或 `Pending` 並註明原因）。
3. 在議題補上一則簡短留言，記錄分支／PR、完成摘要與已知限制。

## 寫入授權與讀回驗證

- **唯讀與比對**：可自動執行。
- **寫入 YouTrack**：一般開發流程中，寫入前先向使用者列出「目標 ID、欄位原值 → 預期值、預計更新摘要／留言」並取得確認；若使用者明確下達「同步 YouTrack」，可直接執行。
- **寫入後必讀回**：每次呼叫寫入工具後，以 `get_issue` 或 `get_article` 讀回確認變更已生效。

## 失敗處理

若 YouTrack MCP 無法連線、驗證失敗、權限不足或查無目標：

1. 立即停止對 YouTrack 的寫入與相依操作，不猜測遠端狀態。
2. 保留本地已完成的工作，向使用者回報失敗原因與待補同步清單（議題／文章 ID、原值 → 預期值、預計留言或內文差異）。
