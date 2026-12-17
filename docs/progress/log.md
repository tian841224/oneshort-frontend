# 工作紀錄（只能在檔尾追加，不得修改既有紀錄）

每個工作階段（session）結束前追加一筆。新的 session 開工時讀**最後 3 筆**，就知道做到哪裡、留下什麼決定、下一步是什麼。

格式：

```markdown
## YYYY-MM-DD — <Roadmap 項目編號與名稱>
- 分支／PR：
- 完成：
- 未完成／已知限制：
- 做了哪些小型決定（已寫進哪份文件）：
- 下一步：
```

## 2026-12-17 — 建立 repo 與規劃文件
- 分支／PR：尚未建立遠端，本機 `master`
- 完成：建立 `AGENTS.md`、`CLAUDE.md`、`README.md`、`docs/architecture.md`、`docs/roadmap.md`、四份決策文件，以及技術棧、後端契約、資安、測試、部署、功能模組六份慣例文件與 PR 範本
- 未完成／已知限制：沒有任何程式；F0 等待後端 roadmap 7.2（契約匯出）；CSP 採用 nonce 或允許 inline script 尚待確認
- 做了哪些小型決定（已寫進哪份文件）：新 repo 重寫、Penpot、手機優先（README、decisions/ui-stack-mobile-first）；22 項技術棧、不使用 `@vercel/otel`（conventions/tech-stack）；Git 與 PR 規則沿用後端（AGENTS.md §6、§7）
- 下一步：確認 CSP 方案；後端完成 7.2 後開始 F0.1

## 2026-12-17 — CSP 方案定案
- 分支／PR：尚未建立遠端，本機 `master`
- 完成：CSP 確認採用 nonce，新增 `docs/decisions/csp-nonce.md`；架構改為每次請求動態渲染，catalog 改由瀏覽器抓取；Roadmap FQ10 結案
- 未完成／已知限制：Radix 的 `style` 屬性與 `style-src` 的關係、Vercel Hobby 函式額度，F0 實測
- 做了哪些小型決定（已寫進哪份文件）：catalog 改由瀏覽器以 TanStack Query 抓取（decisions/csp-nonce、decisions/client-side-data）
- 下一步：後端完成 7.2 後開始 F0.1

## 2026-12-17 — 前後端文件分離與首次提交
- 分支／PR：本機 `master`，尚未建立遠端
- 完成：本 repo 的文件改為獨立，不再引用後端的文件、章節、編號或指令，需要的後端行為直接寫成契約事實；Roadmap 改列各里程碑需要的後端能力
- 未完成／已知限制：沒有任何程式；尚未設定 remote
- 做了哪些小型決定（已寫進哪份文件）：前後端文件各自獨立（AGENTS.md §3）
- 下一步：後端提供 `api/openapi.json` 後開始 F0.1

## 2026-12-17 — F0.2 契約同步（先放入契約快照）
- 分支／PR：`feat/F0.2-contract-snapshot` → `develop`
- 完成：放入後端契約 `src/contract/openapi.json`（OpenAPI 3.1），來源記錄在 `src/contract/source.json`（後端 repo、分支、commit、檔案路徑）
- 未完成／已知限制：來源 commit 在後端分支 `feat/contract-export`，後端合併後要改記 `develop` 上的 commit；同步腳本、openapi-typescript 產生型別與 CI 一致性檢查仍待 F0.1 建好專案骨架後完成，F0.2 尚未勾選。契約中有些列舉性欄位仍是一般字串，`opt.Optional` 類的可選欄位一律標可為 null，實際以後端回應為準
- 做了哪些小型決定（已寫進哪份文件）：契約快照與來源紀錄放在 `src/contract/`，之後同步腳本以 `source.json` 指定的 commit 取檔
- 下一步：F0.1 專案骨架
