---
description: 前端的測試分層、什麼可以 mock、本機驗證範圍、CI 關卡與完成的定義；寫測試、收工或開 PR 前先讀
covers:
  - src/
  - e2e/
  - .github/workflows/
doc_type: module
---

# 測試、CI 與完成的定義

## Responsibility

規定前端各層測什麼、怎麼驗證、CI 擋什麼，以及一個 Roadmap 項目做到哪裡才算完成。工具選擇見 [tech-stack](tech-stack.md)。

| 層 | 工具 | 測什麼 | 不測什麼 |
|---|---|---|---|
| 單元 | Vitest | 純函式與無畫面邏輯：錯誤碼對照、時間換算、`RealtimeClient` 的訂閱、重連與關閉碼處理、session 事件分類（多個讀取同時回 401 `ACCESS_SESSION_REQUIRED` 只讓 `/me` 失效一次、只重建一次 WebSocket；讀取回 401 但錯誤碼不同時不發事件；使用者觸發的寫入回 401 `ACCESS_SESSION_REQUIRED` 才開登入對話框；寫入回 401 但錯誤碼不同（例如登入失敗）時不發事件、不開對話框；帶背景選項的寫入回 401 `ACCESS_SESSION_REQUIRED` 只發 `changed`，錯誤碼不同時不發事件；`GET /me` 回 401 轉為 `null` 不發事件）、讀取重試（4xx 不重試，只有 5xx 與網路錯誤重試）、事件 → 查詢失效對照、返回網址檢查、各功能 `rules.ts` 的〔共用〕規則（以 flows 文件的例子為測試案例） | 畫面 |
| 元件 | Vitest + Testing Library + MSW | 表單、權限狀態（訪客、會員、隊長）、載入與錯誤狀態、401／403／409／429 的處理 | 真實後端行為 |
| 端對端 | Playwright + `@axe-core/playwright` | 跨端流程：接本機真實後端，驗證 Roadmap 各里程碑的完成標準；即時事件用兩個瀏覽器情境，跨分頁 session 同步用同一情境的兩個分頁；主要頁面的無障礙檢查 | 細部樣式 |

## Entrypoints

none

## Flow

none

## Shared state

- 端對端測試共用本機後端與資料庫：每個測試以 `POST /dev/sessions` 建立自己的身分與資料，不依賴其他測試留下的狀態，不呼叫種子資料初始化以外的全域重置。

## Invariants and gotchas

**撰寫規則**

- 新增或修改行為時先寫測試並確認會失敗，再實作讓它通過。
- 預期值寫成具體值，或取自後端契約與文件，不用正式程式的邏輯算出來。
- MSW 只用在元件測試；mock 回應的型別取自 `src/contract/`，不手寫回應型別。
- 端對端測試不 mock 後端；跨端驗收一律以本機真實後端為準。
- 不 mock TanStack Query 與 React；需要替身時用手寫 fake（例如 `RealtimeClient` 測試用的假 WebSocket），不引入 mock 產生工具。
- 測試名稱描述行為，例如「訪客按申請時先要求建立身分」。

**本機驗證範圍**（收工與推送前）

| 本次變更 | 本機驗證 |
|---|---|
| 只有文件 | 免跑檢查 |
| 只有測試，或測試與文件 | 只需確認新增或修改的測試通過 |
| 包含其他變更 | 跑完整檢查（`AGENTS.md` §5）；改到跨端流程時另跑對應的端對端測試 |

**CI 關卡**（F0 建立，全部通過才能合併；所有 PR 與 push 到 `develop`、`master` 時執行）

1. ESLint 與 Prettier 檢查。
2. TypeScript 型別檢查。
3. 契約一致性：`src/contract/openapi.json` 的 SHA-256 與 `source.json` 記錄的值相同，且以它重新產生的型別與提交的型別沒有差異（不需要後端 repo 權杖，見 [contract-from-backend-openapi](../decisions/contract-from-backend-openapi.md)）。
4. Vitest 單元與元件測試。
5. `vite build`（`pnpm build`）。
6. Playwright 端對端測試：在 CI 以後端 repo 指定 commit 的 Docker Compose 起本機後端（做法在 F0.6 定案）。
7. 資安檢查見 [security](security.md) 的「供應鏈與 CI 檢查」。

另有 AI PR 審查：`.github/workflows/ai-pr.yml` 呼叫共用流程 `tian841224/ai-pr-workflow`（固定完整 SHA），負責 Claude PR 審查、自動修正、逐項開 Issue、自動合併與分支清理。它**不是**必過檢查，不列入分支保護；只以審查 verdict 決定是否啟用 auto-merge，也不取代本機 `/security-review`。自動修正由 `oneshort-autofix[bot]` 推送，例外規則見 `AGENTS.md` §6、§7。

AI PR 分階段啟用（以 repo 的 Actions 變數控制，不改 workflow）：

| 階段 | 啟用 | 前提 |
|---|---|---|
| F0.0 | 審查留言、合併後刪除來源分支（`develop`、`demo`、`master` 一律保留） | Secrets `ANTHROPIC_API_KEY`；repo 的「Automatically delete head branches」關閉，只由 AI PR 依保留清單刪分支 |
| F0.1 之後 | 自動修正：變數 `AUTOFIX_ENABLED=true` | `pnpm check` 已建立；Secrets `AUTOFIX_APP_ID`、`AUTOFIX_APP_PRIVATE_KEY`，`oneshort-autofix` App 已安裝且具 Contents 寫入權限，可推送 PR 分支。bot 提交在 F0.7 前的資安審查方式依 `AGENTS.md` §7 第 4 點 |
| F0.7 之後 | 逐項開 Issue 與自動合併：`AI_PR_TRACK_ISSUES=true`、`AI_PR_AUTO_MERGE=true`（自動合併要兩個變數都設定才會開啟） | `develop` 已設定必要檢查；repo 啟用 Issues、Allow auto-merge 與 merge commit；`oneshort-autofix` App 具 Pull requests 寫入權限 |

自動修正只能改 `src`、`e2e`、`docs`、`scripts`，不能改產生碼（`src/contract/**`、`src/routeTree.gen.ts`）與只能追加的 `docs/progress/log.md`；不要設定 `AI_PR_WRITE_FILES`，設定時 workflow 會停用自動修正。共用流程的驗證工作不安裝特定 Node 版本，使用 GitHub runner 內建的 Node LTS；本專案 Node 不固定版本，接受這個環境可能落後最新 LTS，驗證結果與本機不同時以本機與必過 CI 為準。

**完成的定義（Definition of Done）**

- [ ] 行為符合後端 API 的契約與錯誤碼；前端只預檢 flows 標〔共用〕的規則，沒有自行實作〔後端〕規則
- [ ] 新功能或改動的行為有測試：單元或元件測試涵蓋成功、權限不足、驗證失敗與 409／429；跨端流程有端對端測試
- [ ] 手機與桌機版面都核對過，畫面符合 Penpot 核准的設計
- [ ] 載入、空、錯誤狀態齊全，axe 檢查沒有嚴重違規（[ui-quality](ui-quality.md)）
- [ ] 符合 [docs/flows/](../flows/README.md) 對應文件的業務規則；規則有變更時已更新該文件
- [ ] 即時事件的訂閱、失效對照與 `subscription.revoked` 後的畫面處理已實作
- [ ] 相關文件已同步（架構、慣例、決策、Roadmap）；新的取捨已寫決策文件
- [ ] `/security-review` 已執行並處理；變更只有 `docs/` 與 `README.md` 時，已註明純文件並完成自查（`AGENTS.md` §7）
- [ ] CI 全綠

## Unverified

- 尚無程式；CI 目前只有 AI PR 審查 workflow，必過檢查尚未建立；端對端測試在 CI 如何取得後端（後端 repo 的 Docker Compose 或映像）於 F0.6 定案。契約一致性檢查已不需要後端權杖，但若端對端測試要從私有的後端 repo 取得 Compose 或映像，Dependabot 開的 PR 在 GitHub Actions 無法讀取一般 repo Secrets，F0.6／F0.7 建 CI 時須一併處理（例如 Dependabot secrets 或調整觸發條件）。
