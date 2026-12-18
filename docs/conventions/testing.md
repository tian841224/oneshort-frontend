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
| 單元 | Vitest | 純函式與無畫面邏輯：錯誤碼對照、時間換算、`RealtimeClient` 的訂閱、重連與關閉碼處理、事件 → 查詢失效對照、返回網址檢查 | 畫面 |
| 元件 | Vitest + Testing Library + MSW | 表單、權限狀態（訪客、會員、隊長）、載入與錯誤狀態、401／403／409／429 的處理 | 真實後端行為 |
| 端對端 | Playwright | 跨端流程：接本機真實後端，驗證 Roadmap 各里程碑的完成標準；即時事件用兩個瀏覽器情境 | 細部樣式 |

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
3. 契約一致性：`src/contract/` 與指定的後端 commit 一致。
4. Vitest 單元與元件測試。
5. `vite build`（`pnpm build`）。
6. Playwright 端對端測試：在 CI 以後端 repo 指定 commit 的 Docker Compose 起本機後端（做法在 F0.6 定案）。
7. 資安檢查見 [security](security.md) 的「供應鏈與 CI 檢查」。

另有 AI PR 審查：`ai-pr.yml` 呼叫共用流程 `tian841224/ai-pr-workflow`（固定完整 SHA），負責 Claude PR 審查、自動修正、自動合併與分支清理。它**不是**必過檢查，不列入分支保護；只以審查 verdict 決定是否啟用 auto-merge，也不取代本機 `/security-review`。自動修正由 `oneshort-autofix[bot]` 推送，例外規則見 `AGENTS.md` §6、§7。

**完成的定義（Definition of Done）**

- [ ] 行為符合後端 API 的契約與錯誤碼；前端沒有自行實作業務判斷
- [ ] 新功能或改動的行為有測試：單元或元件測試涵蓋成功、權限不足、驗證失敗與 409／429；跨端流程有端對端測試
- [ ] 手機與桌機版面都核對過，畫面符合 Penpot 核准的設計
- [ ] 即時事件的訂閱、失效對照與 `subscription.revoked` 後的畫面處理已實作
- [ ] 相關文件已同步（架構、慣例、決策、Roadmap）；新的取捨已寫決策文件
- [ ] `/security-review` 已執行並處理（`AGENTS.md` §7）
- [ ] CI 全綠

## Unverified

- 尚無程式與 CI；端對端測試在 CI 如何取得後端（後端 repo 的 Docker Compose 或映像）於 F0.6 定案。若後端為私有 repo，Dependabot 開的 PR 在 GitHub Actions 無法讀取一般 repo Secrets，F0.6／F0.7 建 CI 時須一併處理（例如 Dependabot secrets 或調整觸發條件）。
