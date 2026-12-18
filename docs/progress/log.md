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
- 完成：放入後端契約 `src/contract/openapi.json`（OpenAPI 3.1），來源記錄在 `src/contract/source.json`（後端 repo、分支、commit、檔案路徑），指向後端 `develop` 的 `7cdcf7a`
- 未完成／已知限制：同步腳本、openapi-typescript 產生型別與 CI 一致性檢查仍待 F0.1 建好專案骨架後完成，F0.2 尚未勾選。契約中有些列舉性欄位仍是一般字串，`opt.Optional` 類的可選欄位一律標可為 null，實際以後端回應為準
- 做了哪些小型決定（已寫進哪份文件）：契約快照與來源紀錄放在 `src/contract/`，之後同步腳本以 `source.json` 指定的 commit 取檔
- 下一步：F0.1 專案骨架

## 2026-12-17 — 建立 youtrack-sync skill 與文件一致性調整
- 分支／PR：`feat/F0.2-contract-snapshot` → `develop`
- 完成：建立 `.agents/skills/youtrack-sync/SKILL.md` 並在 `AGENTS.md` 納入開工／收工 YouTrack `OS` 同步流程；依架構審查修正 `docs/` 7 份文件的細節與一致性（CORS expose headers、401 邊界、`ApiError.errors`、跨頁訂閱掛載點、`events.ts` 職責、查詢鍵格式統一、`parties.changed` 節流、F0.4 Penpot 前置移位、CSP `style-src`／Faro 與 Dependabot secrets 註記、移除 `oneshort seed` 指令引用）
- 未完成／已知限制：尚未執行首次 YouTrack `OS` 與 `docs/` 全量內容比對（例如 `OS-35`、`OS-36`）；Next.js 與 CSP nonce 取捨待使用者決定
- 做了哪些小型決定（已寫進哪份文件）：YouTrack `OS` 同步權威分工與寫入前確認規則（`.agents/skills/youtrack-sync/SKILL.md`、`AGENTS.md`）；跨頁訂閱掛載點與查詢鍵統一（`docs/architecture.md`、`docs/decisions/realtime-query-invalidation.md`）
- 下一步：確認 Next.js vs 純 SPA 方向；開始 F0.1

## 2026-12-18 — 定案改採 Vite + React + TypeScript + TanStack Router（純 SPA）
- 分支／PR：`feat/F0.2-contract-snapshot` → `develop`
- 完成：定案由 Next.js 切換為 Feature-based + Vite + React + TypeScript + TanStack Router（File-based Routing）純靜態 SPA；新增 `docs/decisions/spa-vite-tanstack-router.md` 並刪除舊 `docs/decisions/csp-nonce.md`；同步更新 `AGENTS.md`、`README.md` 與 `docs/` 相關架構、技術棧、部署、資安、測試、功能模組與 Roadmap 文件
- 未完成／已知限制：尚未開始 F0.1 建置專案骨架；尚未執行首次 YouTrack `OS` 全量比對
- 做了哪些小型決定（已寫進哪份文件）：路由採 File-based Routing（`src/routes/` + 自動產生 `src/routeTree.gen.ts`）、本機固定 port 3000、環境變數改 `VITE_*`、安全標頭與靜態 CSP（`script-src 'self'`）改於 `vercel.json` 設定（`docs/decisions/spa-vite-tanstack-router.md`、`docs/conventions/deployment.md`、`docs/conventions/security.md`）
- 下一步：合併 `feat/F0.2-contract-snapshot` 後開始 F0.1 專案骨架

## 2026-12-18 — 建立模組定位與商業邏輯文件、改以 repo 為準同步 YouTrack
- 分支／PR：`develop`（尚未提交）
- 完成：新增 `docs/modules/README.md` 與 7 份模組檔（`catalog`、`identity`、`party`、`guild`、`messaging`、`moderation`、`stats`），收錄各模組定位、契約範圍（REST 與 `RealtimeEvent`）、開發內容、YouTrack 對照與前端商業邏輯；依 Penpot A.4 改寫 `docs/architecture.md` 路由表與右欄持久面板規則；更新 `docs/roadmap.md` 納入 `OS-36`（F0.4 五款主題切換）與 `OS-35`（F4.6 個人行事曆）；更新 `AGENTS.md` 與 `.agents/skills/youtrack-sync/SKILL.md` 改為以本 repo `docs/` 為商業邏輯單一來源並同步至 YouTrack
- 未完成／已知限制：尚未開始 F0.1 專案骨架；本 repo 與 YouTrack 差異尚待確認是否立即回寫 YouTrack
- 做了哪些小型決定（已寫進哪份文件）：商業邏輯以本 repo `docs/modules/` 為單一來源（`AGENTS.md`、`youtrack-sync/SKILL.md`、`docs/modules/README.md`）；路由採 Penpot A.4 原畫面彈窗＋桌機右欄持久面板，但保留手機與深連結用的主視圖路由（`docs/architecture.md`）；`OS-36` 主題切換納入 F0.4 並採同源外部靜態腳本防閃爍以符合 `script-src 'self'`（`docs/roadmap.md`、`docs/modules/README.md`）；`OS-35` 個人行事曆歸屬 `features/party` 並排入 F4.6（`docs/roadmap.md`、`docs/modules/party.md`）
- 下一步：開始 F0.1 專案骨架

## 2026-12-19 — 架構與文件審查後的修正
- 分支／PR：`docs/architecture-review`（以 `develop` 為基底，尚未提交）
- 完成：業務規則從 `docs/modules/` 移到新的 `docs/flows/`（12 份功能文件，每條規則標〔後端〕、〔共用〕或〔前端〕），模組文件改為標準格式，只記定位、契約範圍與技術限制；補上多分頁 session 同步與 WebSocket 上限處理、契約未宣告標頭的缺口、`subscription.revoked` 的 `rooms`／`room_prefixes`、5xx 與離線處理；CSP 補 `style-src`、`font-src`、以 Host 條件區分環境的 `connect-src`、非正式網域 `noindex`、使用者圖片 `no-referrer`；新增 `conventions/ui-quality`（畫面狀態、無障礙、效能、瀏覽器支援）與 `decisions/supplementary-dependencies`（Valibot、TanStack Virtual、`@axe-core/playwright`）；CI 契約檢查改為不需後端權杖；`AGENTS.md` 調整 YouTrack 核對時機、Dependabot 與純文件 PR 的例外
- 未完成／已知限制：上一筆紀錄寫「`develop`（尚未提交）」，該內容已提交為 `develop` 的 `e1221e4`；`develop` 與 `master` 沒有共同歷史，需由使用者決定如何對齊；契約標頭、欄位限制值與快速加入端點待後端提供；入席資格預檢的空陣列、邊界與轉職線待後端確認
- 做了哪些小型決定（已寫進哪份文件）：業務規則單一來源改為 `docs/flows/`（`AGENTS.md`、`docs/flows/README.md`、`youtrack-sync/SKILL.md`）；每個分頁各自連線、以 `BroadcastChannel` 同步 session（`conventions/backend-contract.md`、`decisions/realtime-query-invalidation.md`）；字型預設系統字型（`decisions/ui-stack-mobile-first.md`）；業務規則分〔後端〕〔共用〕〔前端〕三層，〔共用〕規則由各功能 `rules.ts` 預檢、以 flows 例子測試，後端為最終判斷（`AGENTS.md` 鐵則 1、`docs/flows/README.md`、`conventions/feature-module.md`）；Node 用最新 LTS、pnpm 用最新版，不固定（`conventions/tech-stack.md`）
- 下一步：對齊 `master`／`demo` 與 `develop` 的歷史後開始 F0.1 專案骨架

## 2026-12-19 — F0.0 AI PR 流程
- 分支／PR：`feat/F0.0-ai-pr-workflow` → `develop`
- 完成：加入 `.github/workflows/ai-pr.yml`，設定沿用後端 repo（固定 `ai-pr-workflow` v1 的完整 SHA、自動化限 `develop` 與 repo 擁有者、保留 `develop,demo,master`），前端調整審查排除、可寫目錄與禁止寫入路徑；Roadmap 新增 F0.0，`conventions/testing.md` 寫明三階段啟用條件
- 未完成／已知限制：Secrets、GitHub App 安裝與關閉 repo 自動刪除分支需由 repo 擁有者在 GitHub 後台設定，設定前 workflow 無法完成審查；`verify` 依賴 F0.1 建立的 `pnpm check`，自動修正在那之前不啟用；ruleset 是否已重新開啟待擁有者確認
- 做了哪些小型決定（已寫進哪份文件）：AI PR 排在 F0.1 之前，讓之後每個 PR 都經過審查；依 Actions 變數分階段啟用自動修正、開單與自動合併（`conventions/testing.md`）
- 下一步：擁有者完成 GitHub 設定後開始 F0.1 專案骨架

## 2026-12-19 — F0.0 追加：五層測試規則
- 分支／PR：`feat/F0.0-ai-pr-workflow` → `develop`（PR #2）
- 完成：`conventions/testing.md` 改寫為五層測試（靜態、單元、元件、端對端、非功能）的必測場景、改動對照表（改到什麼要補什麼測試、本機跑什麼指令）、撰寫規則與 CI 的 `check`、`e2e` job；`AGENTS.md` 新增鐵則「五層測試都要有」並寫入預定的驗證指令；Roadmap F0.6、F0.7 依此展開
- 未完成／已知限制：指令、覆蓋率門檻、建置大小腳本與 CSP preview 設定待 F0.1、F0.6 實作；後端是否有種子資料指令待核對
- 做了哪些小型決定（已寫進哪份文件）：CI 每個 PR 跑全部端對端測試，超過 15 分鐘再改為 PR 只跑 `@smoke`；覆蓋率門檻 `rules.ts` 分支 100%、`src/shared/{api,realtime,text,time,i18n}/**` 行數 90%；端對端在三種裝置執行，以 `vite preview`（port 3000）執行並套用只換 `connect-src` 的 CSP，建置時由 `webServer` 設定本機後端網址（`conventions/testing.md`、`conventions/deployment.md`）
- 下一步：設定 Secrets 讓 PR #2 的 AI 審查通過後合併，再開始 F0.1
