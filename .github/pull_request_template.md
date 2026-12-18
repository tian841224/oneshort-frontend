<!-- PR 標題比照 commit 格式：英文 type(scope) + 台灣繁體中文描述，例如 feat(party): 新增隊伍詳情頁。內文不加 Generated with Claude Code 或 session 連結（AGENTS.md §6） -->

## 摘要

<!-- 這個 PR 做了什麼、為什麼；對應的 Roadmap 項目 -->

## 後端配合

<!-- 無；或列出同步的後端契約 commit、需要後端開放的路由（x-oneshort-mounted: false）、發現的契約缺口 -->

## Security review

<!-- AGENTS.md §7：開 PR 前必須執行 /security-review 並處理完發現；唯一例外是變更只有 docs/ 與 README.md 時寫「純文件，未執行 /security-review」並說明自查結果；AGENTS.md、CLAUDE.md、.agents/、.github/ 不適用此例外 -->

- 審查的 commit：
- 發現數量：
- 處理方式：<!-- 每項發現：修正的 commit，或判定誤判的理由；沒有發現寫「無發現」 -->

若後續有 `oneshort-autofix[bot]` 提交：決定性掃描全部建立並設為 `develop` 必要檢查之前，合併前由人在本機補跑 `/security-review`，結果補記在本區段；之後由 CI 檢查與 Claude 重審，結果見對應的 Actions 紀錄和 PR 留言（AGENTS.md §7）。上方紀錄只適用於列出的人工送審提交。

## 驗證

<!-- 跑過的指令與結果；含畫面變更時附上手機與桌機的截圖 -->
