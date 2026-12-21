---
name: open-pr
description: "開 PR 或對已開的 PR 推送新提交前使用：合併最新 develop、跑完檢查、執行 /security-review、照 PR 範本寫內文並建立或更新 PR。"
---

# 開 PR

規則以 `AGENTS.md` §6、§7 與 [PR 範本](../../../.github/pull_request_template.md) 為準。

## 開 PR 前

1. 確認同一時間沒有其他開著的 PR（Dependabot 等機器人的 PR 除外）；有的話，新修改加在那個 PR 上。
2. 把最新的 `develop` 合併進分支並解決衝突（hotfix 用 `master`）。
3. 依 [testing](../../../docs/conventions/testing.md) 的改動對照表跑完指令。
4. 資安審查：在 Claude Code 對本分支相對目標分支的全部變更執行 `/security-review`；變更只有 `docs/`、`README.md` 時改為自查。真正的問題先修正；牽涉業務規則或安全取捨、無法自行判斷時停下來問使用者，不開 PR。

## 建立

- 標題比照 commit 格式（英文 type(scope) + 台灣繁體中文描述），內文用台灣繁體中文，照 PR 範本填寫，`## Security review` 寫明審查的 commit、發現數量與處理方式。
- 不加 `Co-Authored-By`、`Generated with Claude Code` 或任何 AI 標記。
- 以 UTF-8 檔案交給 `gh pr create --base develop --title "<標題>" --body-file <檔案>`。

## 開 PR 後

- AI PR 審查會自動執行；審查通過且 `develop` 的必要檢查全部通過後，自動合併並刪除來源分支。
- 再推送程式、設定或 workflow 的變更前，重跑 `/security-review` 並更新 `## Security review`；只改 `docs/`、`README.md` 可以不重跑，但要在區段註明。
- `oneshort-autofix[bot]` 的提交依 `AGENTS.md` §7 第 4 點處理。
