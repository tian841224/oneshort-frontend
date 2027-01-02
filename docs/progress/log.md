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

## 2026-12-19 — F0.0 追加：提前開啟自動開單與自動合併
- 分支／PR：`feat/F0.0-ai-pr-workflow` → `develop`（PR #2）
- 完成：擁有者決定比照後端提前開啟，repo 變數設定 `AI_PR_TRACK_ISSUES=true`、`AI_PR_AUTO_MERGE=true`；`conventions/testing.md` 分階段表與 Roadmap 改為 F0.0 開啟自動合併、F0.7 再開自動修正並設定必要檢查
- 未完成／已知限制：自動合併以 `oneshort-autofix` App token 執行，App 安裝並設定 `AUTOFIX_APP_ID`、`AUTOFIX_APP_PRIVATE_KEY` 前無法自動合併；`develop` 尚無必要檢查，PR 只要 AI 審查 pass 就會合併；`develop` 沒有 ruleset 時 GitHub 自動合併是否能啟用待 PR #2 實測；repo 的「Automatically delete head branches」仍開啟
- 做了哪些小型決定（已寫進哪份文件）：自動合併已開啟，自動修正延到 F0.7，避免 bot 提交未經本機資安審查就被合併（`conventions/testing.md`、`docs/roadmap.md`）
- 下一步：確認 PR #2 自動合併與刪分支是否正常，之後開始 F0.1

## 2026-12-19 — F0.0 追加：提前建立資安掃描
- 分支／PR：`feat/F0.0-ai-pr-workflow` → `develop`（PR #2）
- 完成：擁有者決定資安掃描現在就做，比照後端新增 `.github/workflows/ci.yml`（gitleaks、actionlint／zizmor、dependency review）、`.github/workflows/codeql.yml`（actions，`security-extended`）與 `.github/dependabot.yml`（github-actions）；action SHA 與 gitleaks、actionlint 版本沿用後端；zizmor 版本後端未固定，前端另外固定為 1.33.1（zizmor 官方 release v1.33.1，且固定的 zizmor-action SHA 內含該版本的 lockfile）；`security.md`、`testing.md`、`AGENTS.md` §7、PR 範本與 Roadmap 同步
- 未完成／已知限制：`pnpm audit`、Dependabot `npm`、CodeQL `javascript-typescript` 需要 `package.json` 與 TypeScript 原始碼，移到 F0.1；`develop` 尚未設定 ruleset，這些檢查還不是必要檢查，自動合併不會等它們
- 做了哪些小型決定（已寫進哪份文件）：bot 提交的本機資安審查改為持續到「決定性掃描全部建立並設為 `develop` 必要檢查」為止（`AGENTS.md` §7、PR 範本）
- 下一步：在 `develop` 設定 ruleset 把現有檢查設為必要檢查，之後開始 F0.1

## 2026-12-19 — F0.0 追加：環境類項目
- 分支／PR：`feat/F0.0-ai-pr-workflow` → `develop`（PR #2）
- 完成：依擁有者授權以 `gh` 為 `develop` 建立 ruleset（禁止刪除與強制推送、不設繞過，必要檢查為 `gitleaks`、`Workflow lint`、`Dependency review`、`Analyze (actions)`、`CodeQL`），並關閉 repo 的「Automatically delete head branches」；新增前端 Docker 開發環境 `compose.yaml`、`vercel.json`（SPA fallback 與依 Host 區分的 CSP、安全標頭、非正式網域 `noindex`）、`.gitattributes`（統一 LF）、`.gitignore`、`.env.example`，以及 `local`、`finish-task`、`open-pr` 三個專案 skill（F0.8 完成）；`deployment.md` 寫入 Vercel 後台設定步驟
- 未完成／已知限制：Vercel 專案與網域需擁有者建立，`package.json` 進入 `master` 前部署會失敗；`vercel.json` 的 Host 條件、CSP 與 Demo 網域是否受 Deployment Protection 影響，部署後核對；Docker 在 Windows bind mount 的熱更新未實測；`vercel.json` 的標頭斷言單元測試延到 F0.6 補上（目前沒有 `package.json`）
- 做了哪些小型決定（已寫進哪份文件）：本 repo 不放後端設定或腳本，本機後端依後端 repo 啟動（擁有者決定，`local` skill、`deployment.md`）；Docker 只提供前端開發伺服器，Node 使用 `node:lts-slim` 不固定版本（`compose.yaml`）；自動合併會等 `develop` 必要檢查通過（`conventions/testing.md`）
- 下一步：PR #2 通過必要檢查與 AI 審查後自動合併，擁有者建立 Vercel 專案並安裝 `oneshort-autofix` App，之後開始 F0.1

## 2026-12-19 — Vercel 跳過無 package.json 的建置
- 分支／PR：`fix/vercel-ignore-build` → `develop`
- 完成：PR #2 的 Vercel Preview 與合併後 `develop` 的部署都因 repo 尚無 `package.json` 而建置失敗；`vercel.json` 加上 `ignoreCommand`（`test ! -f package.json`），沒有 `package.json` 的分支跳過建置，F0.1 後自動恢復建置；`deployment.md` 同步
- 未完成／已知限制：`Vercel` 不是必要檢查，失敗不擋合併；跳過的行為待下一次推送後的部署狀態核對
- 做了哪些小型決定（已寫進哪份文件）：以 `ignoreCommand` 取代「部署失敗屬預期」（`conventions/deployment.md`）
- 下一步：合併後確認 Vercel 部署顯示為取消而非失敗；擁有者安裝 `oneshort-autofix` App、建立 Vercel 正式與 Demo 網域，之後開始 F0.1

## 2026-12-19 — Vercel 跳過建置的實測結果
- 分支／PR：`fix/vercel-ignore-build` → `develop`（PR #3）
- 完成：PR #3 的部署實測顯示為 Ignored（Skipped Deployment），不是失敗，上一筆列的「待核對」已完成；`deployment.md` 已寫入實測結果；移除 `ignoreCommand` 排在 F0.5（`package.json` 進入 `develop`、`demo`、`master` 後）
- 未完成／已知限制：無
- 做了哪些小型決定（已寫進哪份文件）：部署狀態一律以 Vercel 顯示的 Ignored 描述（`conventions/deployment.md`）
- 下一步：PR #3 合併；擁有者安裝 `oneshort-autofix` App、建立 Vercel 正式與 Demo 網域，之後開始 F0.1

## 2026-12-19 — 名詞表與設計稿索引
- 分支／PR：`docs/glossary-and-design-gaps`（以 `develop` 為基底）
- 完成：新增 `docs/glossary.md`，定義身分、隊伍、公會、溝通四類名詞，並對照畫面用語與契約值（例如房間＝隊伍、房主＝隊長、空位與缺額的差別）；新增 `docs/conventions/design.md`，記錄 Penpot 設計檔的位置、版本 A.4、畫板命名，並依 YouTrack `OS-A-1` 的需求索引整理 Roadmap、需求與畫板對照、核准狀態與設計缺口；設計缺口整理成表格，並寫進 Roadmap F0.4、F1、F2、F5 的設計前置；`testing.md` 更新後端種子資料子指令現況、契約快照的 SHA-256 註明以 LF 計算（`roadmap.md`、`decisions/contract-from-backend-openapi.md`、`deployment.md`）；`AGENTS.md` 路由表、`README.md`、`architecture.md` 與 `testing.md` 補上連結並重建文件索引
- 未完成／已知限制：已改用 Penpot 雲端 MCP 端點並核對畫板（與 2026-12-17 快照相同）；`UI-001` 只有在線人數，跑馬燈與最新公告彈窗仍沒有畫板；各畫板的核准狀態待擁有者確認；登入、404／離線、跑馬燈與公告、管理後台沒有畫板
- 做了哪些小型決定（已寫進哪份文件）：公開 repo 不記錄 Penpot 工作區連結，改指向 `OS-A-1`；Penpot MCP 改用雲端代管端點，權杖只存在個人設定（`docs/conventions/design.md`）；隊伍類型畫面文字依 `UI-001` 篩選列（`docs/glossary.md`）；`A.3 · ` 前綴的 30 個編號不在 A.4 需求索引內，視為舊版畫面不實作；`UI-032 通知偏好`被 `OS-34` 取代不實作（`docs/conventions/design.md`）；規則與程式用「隊伍」，「房間」只用於畫面空間說法（`docs/glossary.md`）
- YouTrack 同步：`OS-30` 的第一則留言誤以為進房端點只適用快速隊伍，已再留言更正（後端 `ea9b3ef` 的進房條件是公開範圍，一般與快速隊伍都適用；operationId 沿用舊名、後端種類規則表仍寫只有快速隊伍有看房者，請後端修正）；新增後端議題 `OS-38`（契約標頭）、`OS-39`（欄位限制）、`OS-40`（席位條件語意），皆已讀回確認，並寫回 Roadmap「待後端定案」
- 下一步：擁有者確認核准狀態與設計缺口的排程；合併 PR #3 後開始 F0.1

## 2026-12-19 — Penpot MCP 雲端連線規範
- 分支／PR：`docs/party-chat-notification-specs`
- 完成：在 `AGENTS.md` 與 `docs/conventions/design.md` 明定 Penpot MCP 一律使用雲端。Codex 只用 `penpot-cloud`，已移除本機連線設定並驗證雲端工具清單。
- 未完成／已知限制：操作畫板前仍須連線到目標檔案的 MCP 外掛。
- 做了哪些小型決定（已寫進哪份文件）：連線失敗時檢查外掛與雲端設定，不切換到本機伺服器（`docs/conventions/design.md`）。
- 下一步：沿用前一筆的設計核准與排程安排。

## 2026-12-19 — OneShort 設計稿讀取與驗收
- 分支／PR：`docs/party-chat-notification-specs`
- 完成：移除兩份本機 Penpot MCP 副本，新增專案 `penpot-design` skill。用 `penpot-cloud` 讀取「所有房間」手機與桌機畫板的尺寸、圖層和文字樣式，並匯出手機版 PNG。
- 未完成／已知限制：目前停在手機頁，桌機版匯出回傳空資料。專案尚無 `package.json`，無法執行 `pnpm check` 或實際前端截圖比對。
- 做了哪些小型決定（已寫進哪份文件）：`AGENTS.md` 與測試規範指向 skill，設計稿索引保留需求對照與核准狀態。缺少對照圖時不判定外觀驗收通過。
- 下一步：在 Penpot 桌機頁重試桌機版 PNG 匯出。

## 2026-12-19 — 大廳、入席、隊聊與通知的前端規格
- 分支／PR：`docs/party-chat-notification-specs`（PR #8）
- 完成：更新 flows 的加入流程、房內管理、聊天與通知，以及名詞表、模組相依與 Roadmap F2.3、F3。後端 `OS-30`、`OS-31`、`OS-33` 已實作，前端待開發；更正先前的看房說明，契約進房端點 `partyEnterQuickParty` 同時適用公開的一般與快速隊伍。前端契約快照與後端匯出檔統一換行後一致，未更新契約。
- 未完成／已知限制：`OS-32`（沿用大廳篩選的跨房快速加入）與 `OS-34`（站內通知全部接收）規則已定案，後端本機已實作、待合併，合併後須同步契約並驗收，Roadmap「待後端定案」保留這兩項。YouTrack 未寫入，待同步 `OS-30`、`OS-31`、`OS-33` 的後端進度與 `OS-A-1`、`OS-1`、`OS-13`、`OS-32`、`OS-34` 的規則。
- 做了哪些小型決定（已寫進哪份文件）：閒置確認資格由後端判斷，前端只依收到的提醒顯示（`docs/flows/party-room.md`）；本次只改文件，依規範免跑程式測試。
- 下一步：`OS-32`、`OS-34` 合併後同步契約；同步 YouTrack。

## 2026-12-19 — OS-32、OS-34 後端合併後的文件狀態
- 分支／PR：`docs/os32-os34-backend-merged`
- 完成：`OS-32`（跨房快速加入、移除 `show_channel_on_card`）與 `OS-34`（站內通知全部接收、移除通知偏好端點）後端已合併至 `develop`，flows、名詞表、模組文件與 Roadmap 的狀態由「後端本機已實作、待合併」改為「後端已合併、待前端同步契約」。後端契約已有 `POST /parties/quick-join`，並移除 `/me/notification-preferences` 與 `show_channel_on_card`；前端快照仍是舊版。YouTrack 已同步：`OS-34` 改為 Complete，`OS-A-1` 補上合併紀錄，`OS-1` 補上沿用大廳篩選與兩種 409 的處理，`OS-30`、`OS-31`、`OS-33` 補上前端同步留言。
- 未完成／已知限制：前端契約快照尚未同步（同步腳本屬 F0.2），Roadmap「待後端定案」暫留這兩項，同步後移除。
- 做了哪些小型決定（已寫進哪份文件）：無。
- 下一步：F0.2 建立同步腳本後同步契約，並移除「待後端定案」的 `OS-32`、`OS-34`。

## 2026-12-19 — 設計稿索引對齊 Penpot 與 `OS-A-1`
- 分支／PR：`docs/design-index-penpot-v132` → `develop`
- 完成：用 Penpot 雲端 MCP 列出兩頁畫板，兩頁各有 454 張 `UI-` 畫板（含 13 張驗收索引 `UI-501`～`UI-513`），另有 30 張隱藏的 A.3 畫板與 8 塊桌機席位比較稿。依 `OS-A-1` 與各 `OS-*` 議題的設計稿、補圖、原型三段表格，把補圖與原型畫板補進 `docs/conventions/design.md` 的對照表。441 個產品畫板都有議題引用，議題沒有引用不存在的畫板。`OS-3` 拆成 F1.1～F1.4 四列，新增 `OS-37` 一列。設計缺口刪除建立訪客一列，縮減 F1.2、F1.3、F1.4；Roadmap F1 的設計前置同步改寫。
- 未完成／已知限制：404／離線／全站錯誤、註冊與 PIN 倒數、Discord 回呼與登出、PIN 更新、Discord 綁定與合併、401／403、跑馬燈與公告、系統公告與回報、管理後台仍沒有畫板。補圖與原型畫板沒有核准紀錄，一律待確認。`UI-185` 只寫「訪客身分已結束」，沒有列出 `guest_ended` 要提示的隊伍與申請；`UI-014` 仍有已被 `OS-34` 取代的「通知偏好」入口，兩者待擁有者修正設計。`UI-141` 兼作建立訪客表單是推論，待確認。
- 做了哪些小型決定（已寫進哪份文件）：對照表分「A.4 畫板」與「補圖與原型」兩欄，核准欄只記 A.4 畫板；驗收索引不實作；`UI-022` 是登入入口，原本的疑問結案；Penpot 版本號依 `OS-A-1` 記錄（`docs/conventions/design.md`）。YouTrack 未寫入。
- 下一步：擁有者確認補圖與原型畫板的核准狀態，並排程補齊設計缺口。

## 2026-12-19 — F0.1 專案骨架
- 分支／PR：`feat/F0.1-project-skeleton` → `develop`
- 完成：建立 Vite 8、React 19、TypeScript 6.0（strict 加上 `noUncheckedIndexedAccess`、`exactOptionalPropertyTypes`）、TanStack Router（File-based Routing、`autoCodeSplitting`，外掛在 react 之前，`*.test.tsx` 不當成路由）；`vite.config.ts` 的 dev 與 preview 固定 port 3000 並設 `strictPort`；首頁路由與根版面，首頁元件測試先紅後綠；`src/test-setup.ts` 在每個測試後清除 Testing Library 的 DOM（Vitest 未開 globals 時不會自動清除，以「開始時 DOM 為空」的測試先紅後綠）；ESLint（typescript-eslint `strictTypeChecked`、react-hooks）、Prettier（單引號、寬 100，不排版 Markdown 與產生碼）；`pnpm check` 依序跑格式、建置、lint、型別、Vitest，另有 `pnpm test:watch`；CI 新增 `pnpm audit` job（`actions/setup-node` 安裝 `lts/*`），CodeQL 加入 `javascript-typescript`，Dependabot 加入 `npm`；三個 YAML 依 Prettier 改為單引號。以 `node:lts-slim`（Node 26.15.1、pnpm 12.30.1）容器跑 `pnpm check` 全部通過，`pnpm audit --audit-level high` 無發現。容器內實測：`vite build` 把首頁路由拆成獨立的 `routes-*.js`（0.15 KB），主 chunk 不含首頁元件；`pnpm dev` 在 `http://localhost:3000/` 回應 200，同一專案再啟動第二個 dev 伺服器會直接失敗（Vite 偵測到已有的 dev 程序）。
- 未完成／已知限制：本機 Node 22.13.1 低於 jsdom 31 要求的版本，Vitest 在本機無法執行，改用容器；首頁初始 JavaScript 經 gzip 約 95 KB（預算 200 KB），大小檢查腳本在 F0.6；port 3000 與程式分割的設定目前只有上述實測，自動化檢查在 F0.6 的端對端與建置大小檢查；`routeTree.gen.ts` 進版控，與路由檔一致的檢查在 F0.2 的產生碼一致檢查一併加入；`pnpm audit` 與 CodeQL `javascript-typescript` 尚未設為 `develop` 必要檢查（F0.7）；Docker 熱更新仍未實測。
- 做了哪些小型決定（已寫進哪份文件）：TypeScript 鎖 `~6.0.3`，因 typescript-eslint 只支援 < 6.1，Dependabot 忽略 6.1 以上（`conventions/tech-stack.md`、`.github/dependabot.yml`）；瀏覽器最低版本依 Vite 8 預設的 Baseline Widely Available（`conventions/tech-stack.md`）；watch 模式改名為 `pnpm test:watch`（`conventions/testing.md`、`AGENTS.md`、`local` skill）；`pnpm check` 先建置再跑 lint 與型別檢查，讓路由外掛先產生路由樹（`conventions/testing.md`）；`pnpm audit` 依 tech-stack 用最新版 pnpm，列為「掃描工具固定版本」的例外（`conventions/security.md`）。YouTrack 沒有對應 F0.1 的議題，未寫入。
- 下一步：F0.1 合併後做 F0.2 契約同步（同步後移除「待後端定案」的 `OS-32`、`OS-34`、`OS-38`）；擁有者確認 `oneshort-autofix` App 與 Vercel 網域後勾選 F0.0。

## 2026-12-19 — F0.2 契約同步
- 分支／PR：`feat/F0.2-contract-sync` → `develop`
- 完成：新增 `scripts/contract.ts` 與 `pnpm contract:sync`（`--commit <sha>`）、`contract:gen`、`contract:check`。同步以 GitHub API 把 `source.json` 的 `ref` 解析成完整 commit，從公開的後端 repo 下載 `api/openapi.json`，換行統一為 LF 後存成快照，把 `commit` 與 `sha256` 寫回 `source.json`，再以 openapi-typescript 產生 `src/contract/openapi.gen.ts`。`contract:check` 不連網，檢查快照 SHA-256、型別與 `src/routeTree.gen.ts` 是否與來源一致，排在 `pnpm check` 最前面，CI 新增 `Contract check` job。路由產生設定移到 `tsr.config.json`，Vite 外掛與檢查共用。契約已同步到後端 `7db6073`（含 `OS-32`、`OS-34`、`OS-38`），快照與後端檔案以 `sha256sum` 另算一致。腳本判斷邏輯（含三項檢查的修正指令提示）20 個單元測試先紅後綠；手改快照、型別、路由樹三種情況實測 `contract:check` 都失敗並提示修正指令；容器內 `pnpm check` 全部通過。
- 未完成／已知限制：腳本以 Node 直接執行 TypeScript，本機 Node 22.13 不支援，需用容器或最新 LTS；`Contract check` 尚未設為 `develop` 必要檢查（F0.7）；GitHub API 未帶權杖時每小時 60 次請求的上限只影響 `contract:sync`。
- 做了哪些小型決定（已寫進哪份文件）：產生的型別命名為 `src/contract/openapi.gen.ts`（`architecture.md`、`decisions/contract-from-backend-openapi.md`）；`source.json` 的 repository、commit、path 先驗證格式再組下載網址（`scripts/contract-lib.ts`）；openapi-typescript 的 TypeScript 5 peer 警告可忽略、路由樹比對用 `@tanstack/router-generator`（`conventions/tech-stack.md`）；Roadmap「待後端定案」移除 `OS-32`、`OS-34`、`OS-38`，`backend-contract.md` 改寫成契約已宣告的標頭；Dependabot 把 TanStack Router 的套件放同一組升級，讓 router-generator 與 router-plugin 版本一致（`.github/dependabot.yml`、`conventions/tech-stack.md`）。YouTrack 沒有對應 F0.2 的議題，未寫入。
- 下一步：F0.2 合併後做 F0.3 `src/shared/api`。

## 2026-12-19 — F0.2 依 CodeQL 提醒固定下載來源
- 分支／PR：`fix/contract-download-source` → `develop`（PR #15 合併後提出的 CodeQL 修正）
- 完成：CodeQL 對 `scripts/contract-lib.ts` 提醒「檔案資料用在對外請求」兩則（下載網址用到 `source.json` 的 `repository`、`path`、`ref`）。後端 repo 與契約路徑改為程式內的常數，`source.json` 的 `repository`、`path` 與常數不同時拒絕；`pnpm contract:sync` 預設追後端 `develop`，`--commit` 指定版本，`source.json` 的 `ref` 改為只記錄這次用的值，決定 ref 與寫回紀錄抽成 `syncedSource`。來源限制與 `syncedSource` 的單元測試先紅後綠；`rawContractUrl` 拒絕非完整 commit 的測試是回歸保護。
- 未完成／已知限制：CodeQL 另一則「網路資料寫進檔案」（`scripts/contract.ts` 寫入快照）是同步腳本的本意，程式無法在保留功能下消除，待擁有者決定處理方式。後端 `develop` 已前進到 `7af5486`（`OS-39` 欄位限制已合併），本 PR 維持同步到 `7db6073`，之後另外同步。
- 做了哪些小型決定（已寫進哪份文件）：下載來源固定在腳本內（`conventions/testing.md`、`decisions/contract-from-backend-openapi.md`）。
- 下一步：PR #15 合併後同步後端 `7af5486`（`OS-39`），再開始 F0.3。

## 2026-12-19 — 同步 OS-39 契約與 F0.3 `src/shared/api`
- 分支／PR：`feat/F0.3-shared-api` → `develop`
- 完成：契約同步到後端 `7af5486`（`OS-39`：請求欄位補上 68 個 `maxLength`、27 個 `minLength`、50 個 `minimum`、44 個 `maximum`、4 組 `minItems`／`maxItems`，建房席位陣列為 1～6 席；`ModerationPutContentRequest` 拆成公告與跑馬燈兩個請求型別），Roadmap「待後端定案」移除 `OS-39`，`flows/party-room.md` 與決策文件同步。新增 openapi-fetch 與 TanStack Query；`src/shared/api` 建立唯一的 client（`credentials: 'include'`，`VITE_API_BASE_URL` 沒設定時啟動即報錯）、problem+json 轉 `ApiError`（含 `Retry-After` 秒數）與 `NetworkError`、session 事件（標頭 `changed` 廣播到 `BroadcastChannel('oneshort-session')`，其他分頁收到不轉送；讀取 401 `ACCESS_SESSION_REQUIRED` 發 `changed`，使用者寫入發 `expired`，`asBackgroundWrite` 改發 `changed`，`withoutSessionEvents` 不發；同一種原因 100 毫秒內只通知一次；`notifySessionChanged()` 給 WebSocket 4401 用）、`useIdempotencyKey()`、查詢預設值（5xx 與網路錯誤最多重試 3 次、4xx 與寫入不重試）、`errorMessage()`。`src/shared/i18n` 為 16 個跨功能錯誤碼寫文案，其餘 86 個列為顯示 `detail`，測試直接讀契約確認每個錯誤碼都歸到一邊。`main.tsx` 掛上 `QueryClientProvider`。各模組單元測試先紅後綠，容器內 `pnpm check` 全部通過（75 個測試）。
- 未完成／已知限制：沒有接真實後端驗證（端對端在 F0.6），跨來源讀取 `X-Oneshort-Session`、`Retry-After` 仍依賴後端 CORS 暴露標頭；`api` 尚未被任何功能引用，Vercel 的 `VITE_API_BASE_URL` 在第一個功能（F1）引用前要設定好，否則頁面載入就會報錯；首頁 JavaScript 經 gzip 約 103 KB（預算 200 KB）。
- 做了哪些小型決定（已寫進哪份文件）：單一請求的 session 處理用 openapi-fetch 的單一請求 middleware（`withoutSessionEvents`、`asBackgroundWrite`），寫進 `architecture.md`；client 的錯誤丟出方式與 `useIdempotencyKey()` 寫進 `conventions/backend-contract.md`；`errorMessage()` 放 `src/shared/api`，`src/shared/i18n` 只放對照表。YouTrack 沒有對應 F0.3 的議題，未寫入。
- 下一步：F0.3 合併後做 F0.4 UI 基礎（需先有 Penpot 設計 token 與 404／離線／全站錯誤畫面）。

## 2026-12-19 — F0.3 依 code review 修正
- 分支／PR：`feat/F0.3-shared-api` → `develop`
- 完成：冪等鍵改由 `settle()` 依結果決定沿用或換新（擁有者確認的新規則：網路失敗、5xx、429、401 `ACCESS_SESSION_REQUIRED`、409 `REQUEST_IN_PROGRESS` 沿用，成功與其他 4xx 換新），原本「成功後才換新」會讓業務錯誤後的重送只拿到重放的錯誤。session 事件改成第一個事件開始計 100 毫秒、時間到才通知一次，期間有 `expired` 就通知 `expired`，晚到的登入標頭不會被丟掉。`toApiError` 只把 `application/problem+json` 當成後端錯誤（契約 231 個錯誤回應都是這個格式）。`main.tsx` 改從 `shared/api` 入口匯入，啟動時就建立 client；測試環境以 `test.env` 提供假網址。通用錯誤文案（網路、5xx、未預期）移到 `src/shared/i18n`，i18n 的範圍改為錯誤碼文案加上沒有錯誤碼時的通用文案。TanStack Query 改用已過 pnpm 發布冷卻期的 5.108.8，移除自動產生的 `pnpm-workspace.yaml` 例外。補上 client 與 session 事件串接、503 HTML 到文案、401 其他錯誤碼不發事件、`notifySessionChanged()` 的測試；冪等鍵規則與 session 合併的測試先紅後綠。
- 未完成／已知限制：Vercel Preview 沒設定 `VITE_API_BASE_URL` 時，部署的頁面會在啟動時報錯；client 在啟動時載入後，首頁 JavaScript 經 gzip 約 106 KB（預算 200 KB）。
- 做了哪些小型決定（已寫進哪份文件）：冪等鍵規則與例子寫進 `conventions/backend-contract.md` 與 `conventions/testing.md`；session 合併方式寫進 `architecture.md`；`Idempotency-Key` 由功能放進 `params.header`、middleware 只讀 `X-Oneshort-Session` 與 `Retry-After`（`conventions/backend-contract.md`）。
- 下一步：F0.3 合併後做 F0.4 UI 基礎。

## 2026-12-19 — F0.3 依 security review 修正
- 分支／PR：`feat/F0.3-shared-api` → `develop`
- 完成：`ApiError` 讀出 `Idempotent-Replayed`；冪等鍵遇到重放的 429／503 換新（契約宣告這兩種回應也可能是已記錄結果的重放），請求被取消（`AbortError`）視同沒收到回應而沿用。`errorMessage()` 只查對照表自己的鍵，異常的 `code`（例如 `__proto__`）不會查到原型屬性。對應的測試先紅後綠。
- 未完成／已知限制：前端要讀到 `Idempotent-Replayed`，後端 CORS 須暴露這個標頭，F0.6 端對端時核對。
- 做了哪些小型決定（已寫進哪份文件）：擁有者確認在冪等鍵規則加上兩條例外：帶 `Idempotent-Replayed: true` 的錯誤一律換新、請求被取消時沿用（`conventions/backend-contract.md`、`conventions/testing.md`）。
- 下一步：F0.3 合併後做 F0.4 UI 基礎。

## 2026-12-19 — F0.3 PR 的 gitleaks 誤判
- 分支／PR：`feat/F0.3-shared-api` → `develop`（PR #21）
- 完成：gitleaks 把 `src/shared/api/client.test.ts` 的測試用冪等 UUID 判為 `generic-api-key`。測試改用低熵 UUID 後，PR 範圍內的舊 commit `3690bcc` 仍含原字串，CI 繼續失敗；不改寫已推送的歷史，改照後端 repo 的做法新增 `.gitleaks.toml`，只核准該測試檔中這一行。本機以 gitleaks v8.30.1 重掃 PR 的兩個 commit 無發現；同一行放到其他檔案仍會被擋下。
- 未完成／已知限制：無。
- 做了哪些小型決定（已寫進哪份文件）：gitleaks 白名單的寫法（限定規則、路徑與整行，每筆寫理由）寫進 `conventions/security.md`。
- 下一步：PR #21 合併後做 F0.4 UI 基礎。

## 2026-12-20 — F0.0 勾選與 F0.4 設計前置草稿
- 分支／PR：`docs/roadmap-f0.0-done` → `develop`
- 完成：擁有者確認 `oneshort-autofix` App 與 Vercel 網域已設定，Roadmap 勾選 F0.0。Penpot 起草 F0.4 設計前置：設計 token（基礎 31 個，五款主題各 17 個色彩，Penpot 主題「主題／預設」等五款）、新頁「03  設計系統（草稿）」的 token 一覽、手機與桌機版面外框、彈出層規格，以及 `UI-514`～`UI-516` 找不到頁面、離線提示、全站錯誤的手機與桌機畫板，皆待核准。擁有者決定全站字型用 Noto Sans TC，寫成決策文件 `decisions/web-font-noto-sans-tc.md`，同步 `ui-stack-mobile-first.md`、`conventions/security.md`、`conventions/tech-stack.md`、`conventions/design.md`。
- 未完成／已知限制：Penpot 畫板字型並存（手機頁、草稿頁與桌機頁前 95 張已改 Noto Sans TC，其餘為 Source Sans Pro），擁有者決定不再逐張修改；修改前的版本快照為「換字型 Noto Sans TC 前」。四款主題的導覽列與即時底色為推定值；手機篩選改抽屜、平板斷點、恢復連線提示、錯誤代碼、圓角收斂待擁有者確認；`UI-514`～`UI-516` 待登記到 `OS-A-1`。
- 做了哪些小型決定（已寫進哪份文件）：字型以 `@fontsource/noto-sans-tc` 自架、只載 400 與 700、`font-display: swap`（`decisions/web-font-noto-sans-tc.md`）。
- 下一步：擁有者核准設計草稿與待決事項後，把畫板登記到 `conventions/design.md` 並開始 F0.4。

## 2026-12-20 — 對照後端近期變更調整前端文件
- 分支／PR：`docs/backend-review-followups`（尚未 commit）
- 完成：對照後端 `develop`（`OS-40`～`OS-42`，`7aac8ff`）與後端工作區尚未合併的架構審查修正，更新 flows（角色頭像與公會圖示改走代理、PIN 變更須舊 PIN 並重新登入、快速登入可能沒有目前角色、第一個角色自動選用、移除帳號合併、席位條件不依轉職線、大廳篩選限制、空白聊天 ack、resync 隨機延遲、預約改立即、私訊離開後已讀、公會配對數量上限、停用最後一個角色前確認、快速加入最多試 20 間、WebSocket 訂閱頻率限制與每帳號連線上限的握手 429）、`backend-contract`、`security`、`design` 設計缺口、模組文件與 Roadmap；新增 F0.9 契約同步與 FQ10。
- 未完成／已知限制：契約仍停在 `7af5486`；後端架構審查修正尚未合併到 `develop`，相關規則都標「後端已定案、尚未合併」，F0.9 同步後核對。頭像版本欄位、移除帳號合併、歷史只保留 7 天由後端另開 PR，列在 Roadmap「待後端定案才排入」。
- 做了哪些小型決定（已寫進哪份文件）：頭像在版本欄位上線前沿用代理加 404 fallback（`flows/characters.md`）；CSP `img-src` 是否收緊留給擁有者決定（Roadmap `FQ10`）。
- 下一步：後端合併架構審查修正後做 F0.9；之後照原順序做 F0.4。

## 2026-12-20 — 後端 #161 合併後更新同步狀態
- 分支／PR：`docs/backend-review-followups`
- 完成：後端 `develop` 合併架構審查的身分、session、私訊與即時連線修正（`523dbfb`），flows 與 `backend-contract` 中這些規則改標為已合併；更正 `party.status_changed`：契約移除的是站內通知類型，同名即時事件仍在，`modules/party.md` 恢復該事件。
- 未完成／已知限制：契約仍停在 `7af5486`；隊伍與公會的審查修正尚未合併，相關規則仍標「尚未合併」。
- 做了哪些小型決定（已寫進哪份文件）：無。
- 下一步：F0.9 同步契約到 `523dbfb`，隊伍與公會修正合併後再同步一次。

## 2026-12-20 — 快速加入嘗試上限改為 10 間
- 分支／PR：`docs/quick-join-cap-10`
- 完成：後端修正 PR #164 把快速加入的候選上限由 20 間改為 10 間（決策 C172），`flows/party-join.md` 與 Roadmap 同步改為 10 間，並寫明前 10 間都被搶先佔位時回 409 `PARTY_NO_COMPATIBLE_SLOT`。
- 未完成／已知限制：#164 尚未合併，規則仍標「尚未合併」，契約同步後核對。
- 做了哪些小型決定（已寫進哪份文件）：無。
- 下一步：#164 合併後由 F0.9 同步契約。

## 2026-12-20 — CSP img-src 只放行後端網域（FQ10）
- 分支／PR：`fix/csp-img-src-backend-only`
- 完成：擁有者決定 FQ10 收緊 `img-src`。`vercel.json` 正式與非正式 Host 的 `img-src` 由 `https:` 改為只放行各自的後端網域（另保留 `'self'`、`data:`、`blob:`）；`conventions/security.md`、`conventions/testing.md` 與 Roadmap F0.6 同步，端對端測試的 CSP 要連同 `img-src` 一起換成本機後端；Roadmap 移除 FQ10。
- 未完成／已知限制：新增 `scripts/vercel-headers.test.ts` 斷言兩種 Host 的 `connect-src` 與 `img-src`，其他標頭的斷言在 F0.6 補齊；部署後需在 Demo 讀回應標頭核對。
- 做了哪些小型決定（已寫進哪份文件）：顯示與預覽都不直接載入使用者圖片網址（`conventions/security.md`）；系統公告不放圖片，Markdown 圖片不渲染、只顯示替代文字（2026-12-20 擁有者確認公告不會放圖片，不做後端公告圖片代理；`conventions/security.md`、`flows/system-announcements.md`）。
- 下一步：F0.6 補上 `X-Robots-Tag` 與其他安全標頭的斷言，以及端對端測試的 CSP 與 `vercel.json` 只差 `connect-src`、`img-src` 的斷言。

## 2026-12-20 — F0.4 UI 基礎，開始確認全站狀態設計
- 分支／PR：`feat/F0.4-ui-foundation`，由已合併 #32 的 `develop` 建立。
- 完成：Roadmap 已區分後端 #161、#164、#166 合併進度與前端 F0.9 待同步事項。核對 OS-36、Penpot 預設主題和既有版面，準備 404、離線與全站錯誤的手機及桌機草稿，尺寸分別為 390×844 與 1440×960。
- 未完成／已知限制：Penpot「03  設計系統（草稿）」已回傳 UI-514-M 的建立結果，匯出與後續讀取逾時。UI-516-M 的寫入結果未確認，其餘四張尚待建立。OS-36 仍為 To Do，未更新 YouTrack，未開始程式實作。
- 做了哪些小型決定（已寫進哪份文件）：暫用 UI-514（404）、UI-515（離線）、UI-516（全站錯誤）作為草稿編號。離線保留大廳內容與未送出的文字，停用寫入。以上均待確認。
- 下一步：恢復 Penpot 連線後先核對現有圖層，只補缺少的畫板，完成讀回與預覽檢查再更新設計稿索引。待擁有者核准後才實作 F0.4。

## 2026-12-21 — F0.4 全站狀態畫板待確認
- 分支／PR：`feat/F0.4-ui-foundation`，尚未開 PR。
- 完成：在 Penpot 手機與桌機頁各補上 UI-514 找不到頁面、UI-515 離線提示、UI-516 全站錯誤，已核對六張畫板的尺寸、文字、圖層位置與圖像。更新 Roadmap 及設計稿索引。
- 未完成／已知限制：五張已檢視 Penpot 匯出圖。UI-515-M 中文已使用 Noto Sans TC，讀回文字與圖層正確，PNG 匯出仍缺字，確認頁暫用本機預覽，待核對 Penpot 實際顯示。畫面尚待核准，未實作前端互動，未寫入 YouTrack。
- 做了哪些小型決定（已寫進哪份文件）：依擁有者指示保留全部舊稿，以裝置頁 UI-513 右側的三張畫板供確認（`conventions/design.md`）。只評估拆頁，未移動既有畫板或更改原型連結。
- 下一步：確認全站狀態、版面、設計 token 與五款主題後再實作 F0.4。待授權後同步 OS-A-1 的畫板索引及 OS-36 進度。

## 2026-12-21 — 清理 Penpot 舊稿，改為原畫板更新
- 分支／PR：`feat/F0.4-ui-foundation`，尚未開 PR。
- 完成：先建立並讀回版本快照「OneShort｜清理 A.3、席位比較與重複畫板前 2026-12-21」。移除 60 張隱藏的 A.3 畫板、8 張席位比較稿、8 張重複的全站狀態畫板，以及 148 個只連往舊稿的隱藏點擊區。保留手機與桌機各 457 張畫板和設計系統 6 張規格畫板。讀回比對保留的畫板 ID，檢查 12,708 條原型連結，均有同頁目標。
- 未完成／已知限制：未逐一操作原型，未量測清理後效能，未寫入 YouTrack。
- 做了哪些小型決定（已寫進哪份文件）：依擁有者指示在原位置改稿，用快照保存歷史。核准狀態記在 `conventions/design.md`，不另建副本。「03  設計系統」只保留共用規格。
- 下一步：等待 F0.4 設計確認。

## 2026-12-21 — Penpot 查找與分批修改規則
- 分支／PR：`feat/F0.4-ui-foundation`，尚未開 PR。
- 完成：更新 `penpot-design`，先定位頁面與畫板再讀圖層。修改按畫板分批，每批讀回核對，逾時先查重再補差異。
- 未完成／已知限制：這次未修改 Penpot 設計稿，未重新量測逾時頻率，未寫入 YouTrack。
- 做了哪些小型決定（已寫進哪份文件）：依擁有者指示維持現有分頁。改稿沿用原畫板，寫入結果不明時停止並回報（`.agents/skills/penpot-design/SKILL.md`）。
- 下一步：等待 F0.4 設計確認。

## 2026-12-21 — F0.4 實作 UI 基礎與主題
- 分支／PR：`feat/F0.4-ui-foundation`，尚未開 PR。
- 完成：依核准的 22 張畫板導入五款主題、Noto Sans TC、共用外框與彈出層、404、全站錯誤及離線提示。同步 OS-36 為 Processing 並讀回留言。Docker 內 `pnpm check` 127 項測試、`pnpm test:e2e` 三種裝置共 12 項通過。比對手機與桌機截圖，另用 Chromium 和 WebKit 測試單層抽屜與全螢幕覆蓋層的尺寸、關閉操作及焦點歸還。
- 未完成／已知限制：大廳與社群欄目前呈現空狀態，未接入後續里程碑的資料或即時功能。裝置採模擬，未實機測試返回鍵。尚待 PR 和 CI，Roadmap 暫不勾選。
- 做了哪些小型決定（已寫進哪份文件）：沿用 1024px 斷點，彈出層使用原生 dialog 和靜態 CSS（`decisions/ui-stack-mobile-first.md`）。提前建立 F0.4 用的 Playwright 測試，套用正式 CSP，關閉字型內嵌（`conventions/testing.md`、`decisions/web-font-noto-sans-tc.md`）。
- 下一步：完成分支審查與 CI 後再確認里程碑狀態，F0.6 補後端整合。

## 2026-12-21 — F0.4 審查修正與裝置驗證
- 分支／PR：`feat/F0.4-ui-foundation`，尚未開 PR。
- 完成：修正主題焦點與斷點切換的導覽語意。補測離線復原時重新讀取、下拉臨界值和彈出層，三種裝置共 15 項端對端測試通過。核准範圍限本次確認的 22 張設計圖。
- 未完成／已知限制：未實測舊版 Firefox 與實體手機。先前的 OS-36 同步已完成，未變更其他議題。
- 做了哪些小型決定（已寫進哪份文件）：共用彈出層的瀏覽器測試頁獨立輸出，不進正式部署目錄（`conventions/testing.md`）。
- 下一步：完成複審與完整檢查，等 PR、CI 後核對里程碑。

## 2026-12-21 — F0.4 UI 基礎送審
- 分支／PR：`feat/F0.4-ui-foundation`，目標分支為 `develop`。
- 完成：獨立複審通過。補測瀏覽器忽略 `:has()` 時的鍵盤焦點與主題選取色。最終 `pnpm check` 通過 127 項測試，`pnpm test:e2e` 通過 18 項測試。
- 未完成／已知限制：尚待 CI，未在實體手機或舊版 Firefox 上驗證。
- 做了哪些小型決定（已寫進哪份文件）：保留[手機主題設定](f0.4/iphone-theme.png)與[桌機大廳](f0.4/desktop-layout.png)作為本次送審的畫面紀錄。
- 下一步：核對 PR 檢查與審查結果，再更新 Roadmap 完成狀態。

## 2026-12-21 — F0.5 核對 Demo PR 審查意見
- 分支／PR：`develop` → `demo`，[PR #37](https://github.com/tian841224/oneshort-frontend/pull/37)，來源 `abb71e5`、目標 `c6992dc`。
- 完成：確認目標提交是來源提交的祖先，沒有檔案衝突。核對架構文件列出的 11 個路徑，補齊 F0.4 共用元件、主題初始化與端對端測試範圍。比對後端 `7af5486` 的 OpenAPI、前端快照與來源紀錄，換行統一為 LF 後內容與 SHA-256 均相符。
- 未完成／已知限制：檢查時 `demo` 要求所有討論結案，仍有一則關於契約同步寫入快照的 CodeQL 留言。Demo 尚未部署驗收。
- 做了哪些小型決定（已寫進哪份文件）：在 `architecture.md` 分開記錄已建立的 UI 與尚待建立的目錄，區分現有的靜態畫面測試和 F0.6 的後端整合測試。
- 下一步：核對審查討論與合併條件。經核准合併後再驗收 Demo。
- 審查補記：已在 [#37 的 CodeQL 討論](https://github.com/tian841224/oneshort-frontend/pull/37#discussion_r4996745821) 回覆驗證結果並結案，警示 #4 仍開啟。GitHub 已顯示 `CLEAN`。架構文件由 `docs/pr-37-ui-architecture` 分支另送 `develop` 審查。

## 2026-12-21 — F0.6 Catalog 資料層與整合測試
- 分支／PR：`feat/F0.6-catalog`，基底為 `origin/develop`（`ee0d803`），未開 PR。
- 完成：職業、地圖與副本／BOSS 的唯讀查詢、快取及 ID 對照。以契約版本 `7af5486` 的一次性本機後端執行 migration 與 `seed-catalog`。`pnpm check` 通過 132 項測試，`pnpm test:e2e` 三種裝置共 21 項通過。核對部署產物不含測試頁，正式首頁不預載主檔。
- 未完成／已知限制：未驗證 Demo 或遠端 CI。YouTrack 未查到 Catalog 獨立議題，未寫入。F0.5 的部署驗收另行處理。
- 做了哪些小型決定：依擁有者決定將 F0 的主檔驗收改為測試專用頁面跨來源讀取，畫面隨各功能實作。查詢資料在 5 分鐘內保持有效，查無名稱時回傳 ID 字串。已同步 Roadmap、主檔模組、架構、測試與本機啟動說明。
- 下一步：F0.6 尚有測試 session 與 `/me`、覆蓋率門檻、其餘安全標頭斷言與建置大小檢查。
- 審查補記：修正 429 等待期間重新掛載會提前讀取的問題，補齊三類主檔快取邊界、503 重試、離線恢復測試及匿名案例說明。修正後 Catalog 的 6 項測試、型別檢查、ESLint、格式與建置通過。

## 2026-12-21 — F0.6 Catalog 複審與最終驗證
- 分支／PR：`feat/F0.6-catalog`，未開 PR。
- 完成：程式與資安複審通過。`agent-workflow final-check` 通過，`pnpm check` 共 135 項測試（含 Catalog 7 項），`pnpm test:e2e` 共 21 項。三種裝置均驗證匿名跨來源讀取。正式建置產物沒有主檔測試頁。`pnpm audit --audit-level high` 未發現已知漏洞。
- 未完成／已知限制：限流與離線由測試模擬，跨來源成功路徑使用一次性本機後端。未部署 Demo、執行遠端 CI 或寫入 YouTrack。
- 做了哪些小型決定：三個固定查詢隨 QueryClient 保留，資料 5 分鐘後可更新，較長的限流期限仍有效（見 `modules/catalog.md`）。假計時器驗證 600 秒限流時，第 301 秒重新掛載不發請求，第 600 秒可讀取。
- 下一步：繼續 F0.6 的 session 與 `/me` 測試、覆蓋率門檻、安全標頭及建置大小檢查。

## 2026-12-21 — F0.6 測試門檻與跨來源 session
- 分支／PR：`feat/F0.6-catalog`，未開 PR。
- 完成：`pnpm check` 通過 147 項測試。共用邏輯行覆蓋率 97.05%，首頁 JavaScript 經 gzip 共 114,740 位元組。隔離副本驗證未測的規則分支與共用邏輯會觸發兩項門檻，錯誤的部署標頭會被測試攔下。正式建置不含測試頁或 `/dev/sessions`。套件稽核未發現已知漏洞。
- 未完成／已知限制：`pnpm test:e2e` 以契約版本 `7af5486` 的一次性本機後端執行，23 項通過、1 項失敗。桌機及 Android 可讀回相同身分，iPhone WebKit 收到 `Secure` cookie 後未儲存，`GET /me` 回 401。未改動後端、部署環境、遠端 CI 或 YouTrack。
- 做了哪些小型決定：首頁以 200,000 位元組為上限，計入主題初始化、入口、首頁路由與靜態依賴，逐檔壓縮且不重複計算（見 `conventions/testing.md`）。session 測試保留三種裝置相同的成功條件。
- 下一步：確認本機連線方式與 cookie 設定（FQ11），重跑三種裝置的 session 與完整端對端測試。

## 2026-12-21 — F0.6 本機 HTTPS 決議與效能檢查
- 分支／PR：`feat/F0.6-catalog`，未開 PR。
- 完成：依複審意見核對建置後 HTML 的直接載入腳本，補上首頁字型載入後的效能檢查，修正 PowerShell 測試指令的引號。另用隔離副本送出不合格式的代碼，確認建立 session 回 400 時會立即指出失敗的 POST，不等待 `/me` 逾時。
- 未完成／已知限制：本機首次量測的 LCP 為桌機 624、Android 620、iPhone WebKit 1,032 毫秒。兩種 Chromium 的 CLS 均為 0，本次 WebKit 未提供版面位移紀錄，無法計算 CLS。
- 做了哪些小型決定：FQ11 已定案。保留 `Secure`，本次記錄 WebKit session 驗收受阻，後續由前後端共同支援本機 HTTPS（見 `roadmap.md`、`conventions/deployment.md`、`conventions/testing.md`）。
- 下一步：前後端本機 HTTPS 可用後重跑三種裝置的 session 與完整端對端測試。

## 2026-12-21 — F0.6 複審與最終驗證
- 分支／PR：`feat/F0.6-catalog`，未開 PR。
- 完成：程式與資安複審通過。`pnpm check` 共 170 項通過，共用邏輯行覆蓋率 97.05%，首頁 JavaScript 經 gzip 共 114,740 位元組。三種裝置的首頁字型與效能檢查通過，WebKit 無法量測 CLS。已清除一次性容器、匿名磁碟區與後端暫存檔。
- 未完成／已知限制：`pnpm test:e2e` 共 26 項通過、1 項失敗，`agent-workflow final-check` 未通過。唯一失敗為 FQ11 已記錄的 iPhone WebKit session 案例。本次未執行遠端 CI、部署或寫入 YouTrack。
- 做了哪些小型決定：測試確認核發及儲存時的 `Secure`、`HttpOnly` 屬性，並比對 `GET /me` 實際送出的 cookie。斷言只顯示布林結果（見 `conventions/testing.md`）。
- 下一步：F0.6 保持未完成。依 FQ11 另由前後端共同支援本機 HTTPS 後，再驗收三種裝置。

## 2026-12-21 — F0.6 本機 HTTPS 與跨來源 session 驗收
- 分支／PR：前端 `feat/F0.6-catalog`、後端 `feat/F0.6-local-https`，未開 PR。
- 完成：前端開發、預覽及 Playwright 與本機後端直接使用 HTTPS。前端 `pnpm check` 179 項測試通過，全套端對端 27 項通過。桌機、Android 與 iPhone WebKit 模擬均能讀取三類主檔、儲存及送出同一個 `Secure`、`HttpOnly` cookie，並以 `GET /me` 讀回相同身分。另驗證 WSS 握手接受 HTTPS 來源（101）、拒絕 HTTP 來源（403）。
- 未完成／已知限制：本機驗證使用含 HTTPS 修改的後端工作樹，`source.json` 指定的版本尚未支援。尚未跑遠端 CI 或實機 iPhone，未寫入 YouTrack。
- 做了哪些小型決定：只在一次性測試環境信任測試 CA，保留憑證驗證與原始 cookie 屬性。兩端都未指定憑證時保留 HTTP。設定方式見 [local](../../.agents/skills/local/SKILL.md) 與[部署規範](../conventions/deployment.md)。
- 下一步：待後端合併後依指定版本同步契約來源，再完成固定版本與 CI 驗證。

## 2026-12-21 — F0.6 HTTPS 複審補測
- 分支／PR：`feat/F0.6-catalog`，未開 PR。
- 完成：`pnpm check` 181 項測試通過。分別驗證憑證或私鑰單獨位在專案內都會被拒絕。使用 HTTP 執行桌機 `@session` 時，測試在發出身分請求前如預期拒絕。改用 HTTPS 後，三種裝置皆通過。
- 未完成／已知限制：本機預覽與後端使用測試憑證，未執行外部 Discord 登入。
- 做了哪些小型決定：在 `@session` 獨立核對前後端的 HTTPS 網址，避免跟著開發設定退回 HTTP，見[測試規範](../conventions/testing.md)。
- 下一步：後端合併後依 F0.9 同步版本，再以該版本跑 CI。

## 2026-12-21 — F0.6 Docker 憑證掛載檢查
- 分支／PR：`feat/F0.6-catalog`，未開 PR。
- 完成：Docker 掛載前先在主機核對來源，原生啟動同樣檢查原始路徑與符號連結目標。12 項本機連線測試通過，已用 Windows 的 Compose 確認唯讀掛載與連接埠限制，並在隔離容器驗證開發伺服器的 HTTPS 回應與私鑰讀取限制。
- 未完成／已知限制：Docker 的 HTTPS 啟動指令需要主機 Node，HTTP 仍可單用 Docker。
- 做了哪些小型決定：掛載後無法從容器路徑判斷檔案原本是否位在專案內，由主機腳本驗證後將設定交給 Compose，見[本機啟動說明](../../.agents/skills/local/SKILL.md)。
- 下一步：固定後端版本後在 CI 重跑三種裝置的完整驗收。

## 2026-12-21 — F0.6 補充遊戲主檔不分頁的契約
- 分支／PR：`docs/catalog-no-pagination`，延續已合併的 #39。
- 完成：核對職業、地圖、副本／BOSS 的查詢參數與回應，確認三個 API 都會一次回傳完整清單。
- 未完成／已知限制：本次只補文件，未變更 API 或前端查詢行為。
- 做了哪些小型決定：在[遊戲主檔](../modules/catalog.md)說明 `next_cursor` 固定為 `null`，並在[後端契約](../conventions/backend-contract.md)界定無限捲動的適用範圍。
- 下一步：依 F0.7 計畫完成必要檢查後再開啟自動修正。

## 2026-12-21 — F0.7 CI 與必要檢查
- 分支／PR：`feat/F0.7-ci-checks`。
- 完成：同步後端 `1084102`，修正錯誤碼與冪等鍵測試。CI 加入 `check` 與 `e2e`，本機 184 項測試及三種裝置共 27 項端對端測試通過。隔離副本刻意讓匿名與登入案例失敗，確認各重試一次，只有匿名案例留下 trace。
- 未完成／已知限制：本機結果不涵蓋 GitHub 必要檢查與自動修正設定。F0.9 的行為核對另行處理。
- 做了哪些小型決定：沿用既有資安掃描與 Dependabot。端對端測試先核對後端快照，再用一次性 CA 驗證 HTTPS。登入案例獨立成檔，避免把 cookie 寫入 trace，見[測試規範](../conventions/testing.md)。
- 下一步：核對最新提交的九項遠端檢查及 `develop` 規則，全部通過後才開啟自動修正。

## 2026-12-21 — F0.6、F0.7 遠端驗收完成
- 分支／PR：`docs/f0-ci-acceptance`，記錄 [PR #43](https://github.com/tian841224/oneshort-frontend/pull/43) 合併至 `develop`（`a4e9995`）後的結果。
- 完成：`aad0445` 的九項必要檢查全數通過。[端對端測試](https://github.com/tian841224/oneshort-frontend/actions/runs/50764674420/job/156652329806) 使用固定後端 `1084102`，三種裝置共 27 項全數通過。合併後已確認 `develop` 的九項必要檢查生效，並設定及讀回 `AUTOFIX_ENABLED=true`。
- 未完成／已知限制：尚未以需要修正的 PR 驗證自動修正機器人實際推送。[#44](https://github.com/tian841224/oneshort-frontend/issues/44) 追蹤如何避免日後將登入案例加入會保留 trace 的測試檔。
- 做了哪些小型決定：保留原本五項檢查，新增 `check`、`e2e`、`pnpm audit`、`Analyze (javascript-typescript)`，見[測試規範](../conventions/testing.md)。
- 下一步：F0.9 核對契約與行為，保留既有的部署驗收待辦。

## 2026-12-21 — F0.9 契約與後端行為核對完成
- 分支／PR：`feat/F0.9-contract-alignment`，從 `develop` 的 `dbbcfa9` 建立。
- 完成：確認前端 OpenAPI 快照與後端 `1084102` 一致，既有呼叫端相容。核對 `OS-40`～`OS-42`、登入與 Discord、即時事件、隊伍編輯與快速加入、公會欄位限制及歷史保留規則。只修改文件。已在 YouTrack `OS-2`、`OS-6`、`OS-3`、`OS-37` 留言並讀回，功能卡維持 `To Do`。
- 驗證：`pnpm check` 通過（18 個測試檔、184 項測試）。固定後端版本在一次性 PostgreSQL 與 Redis 環境中通過 88 項指定測試，另通過隊伍領域與圖片讀取套件測試。未重跑前端端對端測試。
- 未完成／已知限制：頭像與公會圖示仍等後端提供圖片版本欄位。設計 CLI 缺少本機設計檔及雲端存取權杖，未核對最新畫板，未修改設計稿。
- 做了哪些小型決定：依使用者決定，[退出訪客前確認](../flows/identity-session.md)只告知會離開目前隊伍且不保留訪客資料，退出後不顯示明細或完成提示。已更新[設計索引](../conventions/design.md)。
- 下一步：回到 F0.4 的 UI 基礎待辦，另保留 F0.5 的部署驗收。

## 2026-12-21 — F0.4 驗收完成與 F0.9 審查修正
- 分支／PR：`docs/f04-acceptance-and-contract-review`，處理 [PR #46](https://github.com/tian841224/oneshort-frontend/pull/46) 的三項文件意見。
- 完成：[PR #34](https://github.com/tian841224/oneshort-frontend/pull/34) 已合併至 `develop`，CI 通過，已確認 YouTrack `OS-36` 為 `Complete`。送審時 `pnpm check` 通過 127 項測試，`pnpm test:e2e` 在桌機、Android 與 iPhone 模擬環境共通過 18 項。保留[手機主題設定](f0.4/iphone-theme.png)與[桌機大廳](f0.4/desktop-layout.png)的驗收截圖。
- 未完成／已知限制：F0.4 未實測實體手機返回鍵與舊版 Firefox。F1.3 的退出訪客確認及登入其他帳號前的告知畫面仍待補齊。這次只改文件，未重跑前端測試。
- 做了哪些小型決定：[身分流程](../flows/identity-session.md)分開說明 Discord 登入與綁定的成功及失敗去向。[設計索引](../conventions/design.md)沿用已定案的訪客文案。現行文件直接描述契約行為，版本以 [source.json](../../src/contract/source.json) 為準。
- 下一步：F0.5 確認 Demo 存取範圍，驗收部署後的網域、API 網址、SPA 路由與安全標頭。

## 2026-12-21 — F0.5 Demo 公開存取與部署驗收
- 分支／PR：`docs/f0.5-demo-acceptance`，記錄 [PR #37](https://github.com/tian841224/oneshort-frontend/pull/37) 合併至 `demo`（`caf7248`）後的驗收結果。
- 完成：未登入 Vercel 的瀏覽器開啟 Demo 首頁、直接進入 `/f05/route-check` 及重新整理均收到 HTTP 200。未知路徑顯示站內「找不到這個頁面」，可回到大廳。同一部署的預覽網址仍導向 Vercel 登入頁。兩個網域均已核對 CSP、安全標頭與禁止索引設定。
- 驗證：比對線上 JavaScript 的 API 與 WebSocket 網址。以 curl 首次查詢職業時收到 429，隨後從 Demo 頁面直接查詢職業、地圖與副本主檔均收到 200，匿名 WebSocket 交握成功。這次只改文件，依規範免跑本機測試。
- 未完成／已知限制：公開網址目前沿用共用 Preview 變數。正式分支仍缺 `package.json`，正式部署與移除 `ignoreCommand` 尚待處理。
- 做了哪些小型決定：依擁有者確認，只對 Demo 自訂網域開放外部存取（[部署規範](../conventions/deployment.md)）。
- 下一步：核對 `demo` 分支專屬變數，確認正式發版時點。

## 2026-12-21 — F0.5 Demo 分支設定與正式部署時程
- 分支／PR：`docs/f0.5-demo-acceptance`，接續同一項目的公開存取驗收。
- 完成：在 Vercel 的 Preview 環境為 `demo` 設定專屬的 API 與 WebSocket 網址，逐一讀回確認值和分支。共用變數的識別碼與更新時間均未改變。匿名複查首頁與深層連結均回傳 200，預覽網址仍回傳 302。
- 未完成／已知限制：新設定與現行產物的網址相同，本次未重新部署。下次更新 Demo 時再核對新產物。
- 做了哪些小型決定：依擁有者確認，正式環境驗收與移除 `ignoreCommand` 移至 [F6.3](../roadmap.md#f6--上線)。保留現有正式分支與部署設定。
- 下一步：本項目合併後核對 F1.1 的身分契約、建立訪客設計及 YouTrack 前置狀態。

## 2026-12-21 — Demo 部署驗收追蹤與職業主檔 429 複查
- 分支／PR：`docs/demo-verification-follow-up`，處理 [PR #51](https://github.com/tian841224/oneshort-frontend/pull/51) 的 [#52](https://github.com/tian841224/oneshort-frontend/issues/52) 與 [#53](https://github.com/tian841224/oneshort-frontend/issues/53)。
- 完成：複查期間三次匿名 curl 查詢職業主檔，從第一次起均收到 429。其中兩次已確認 `x-render-routing: hibernate-rate-limited`。帶 Demo Origin 的回應為純文字，沒有 `Retry-After` 或 `Access-Control-Allow-Origin`，符合 Render 休眠時的入口限流，未取得後端的 `REQUEST_RATE_LIMITED` 錯誤碼。
- 驗證：Demo 首頁可開啟。瀏覽器直接開啟職業主檔時先顯示 Render 正在喚醒服務，隨後取得清單。喚醒後以 Demo Origin 查詢職業、地圖及副本主檔均收到 200，回應允許該來源與憑證。這次只改文件，依規範免跑本機程式測試。
- 未完成／已知限制：[首頁不預載主檔](../modules/catalog.md)，直接開啟 API 不能驗證跨來源請求在服務休眠時的畫面。若回應缺少跨來源許可，前端只會收到網路錯誤。已核對共用查詢最多自動重試三次網路錯誤，能讀到的 429 不自動重試，有 `Retry-After` 時依秒數等待。
- 做了哪些小型決定：在 [Roadmap](../roadmap.md) 的 F1.1 追蹤建立訪客時的職業載入錯誤與重試，F6.3 追蹤下次 Demo 建置的兩個公開網址。未變更主機方案或重試規則。
- 下一步：F1.1 核對身分契約與建立訪客畫板。

## 2026-12-21 — F1.1 身分狀態與訪客建角
- 分支／PR：`feat/F1.1-guest-identity` → `develop`。
- 完成：大廳可匿名瀏覽。從頂列「登入」在原頁選擇加入方式，訪客只需角色名稱、職業與等級。建立後核對身分再接續，保留來源清單的篩選、捲動位置與焦點。其他分頁只重讀身分，切換帳號或角色會中止原操作。
- 驗證：`pnpm check` 通過 272 項測試，首頁 JavaScript 經 gzip 後 136,771 位元組。以本機 HTTPS 後端執行 `pnpm test:e2e`，33 項通過，涵蓋桌機、Android 和 iPhone。另用兩分頁延遲實際身分查詢，並模擬 403 與 429，確認重試不會將操作交給新帳號，三種裝置共 9 項補充驗證皆通過。已驗證職業主檔跨來源失敗、429 等待與手動重試，並比對第 282 版畫板和實作截圖（[手機加入方式](f1.1/choose-android.png)、[手機建角](f1.1/create-android.png)、[桌機加入方式](f1.1/choose-desktop.png)、[桌機建角](f1.1/create-desktop.png)）。
- 未完成／已知限制：快速登入、Discord 先顯示尚未開放。私訊的實際操作與對方訪客身分已結束的提示由 F5.2 接入。會員玩家代碼等待後端新版契約。YouTrack 的 OS-3 與 OS-A-1 已同步決議，OS-3 維持 Processing。
- 做了哪些小型決定：依擁有者確認將 UI-022 三個選項改用視窗，接續 UI-141，詳見[設計規範](../conventions/design.md)。遊戲玩家代碼獨立於登入用的角色代碼，兩種升級均帶入角色資料供確認，詳見[身分流程](../flows/identity-session.md)與[角色管理](../flows/characters.md)。
- 下一步：F1.1 合併後核對 F1.2 快速登入、註冊與錯誤倒數的設計及契約。

## 2026-12-22 — F1.2 快速登入、註冊與首次建角
- 分支／PR：`feat/F1.2-quick-login` → `develop`。
- 完成：從頂列或訪客角色選單在原頁開快速登入視窗。會員先建立帳號，核對身分後沒有角色就直接建角。取消仍保持登入，可在「會員」選單再開。訪客原地升級可確認原角色、修改資料並補角色代碼。註冊遇到帳號占用會保留資料，登入其他帳號前先告知離隊和資料不保留。
- 驗證：以 [OS-43 合併契約](../../src/contract/source.json) `4f6d451` 執行 `pnpm check`，首頁 JavaScript 經 gzip 後 144,959 位元組。身分模組測試涵蓋身分核對失敗後的手動重試、重開表單後查詢同一帳號、帳號占用、註冊限流及建角回應不完整的情況。本機 HTTPS 後端的 `pnpm test:e2e` 共 39 項通過，涵蓋桌機、Android 與 iPhone。另以獨立瀏覽器驗證相同和不同 PIN 的註冊撞號、主角色切換後重新登入、升級途中訪客失效、最窄寬度與五種主題。三種裝置另驗證建角前後斷線。清單確認新角色後才可按「完成」，來源名單重新排序後仍能接續同一個對象。
- 畫面：核對 B4.2 第 14 版預設主題的手機（390 × 844）與桌機（1440 × 960）共 60 張畫面，340 組位置與尺寸及 1,302 項樣式相符。B14 依實際回應倒數 900 秒，畫板以 30 秒示意。B15 依修訂契約保留供追溯，B16 使用不同的測試帳號。文字和下拉箭頭由瀏覽器繪製，無裁切或多餘換行。
- 實作截圖：快速登入（[手機](f1.2/login-mobile.png)、[桌機](f1.2/login-desktop.png)）、會員註冊（[手機](f1.2/register-mobile.png)、[桌機](f1.2/register-desktop.png)）、訪客升級（[手機](f1.2/upgrade-mobile.png)、[桌機](f1.2/upgrade-desktop.png)）、訪客建角（[手機](f1.2/guest-mobile.png)、[桌機](f1.2/guest-desktop.png)）、角色選單（[手機](f1.2/menu-mobile.png)、[桌機](f1.2/menu-desktop.png)）、首次建角（[手機](f1.2/create-mobile.png)、[桌機](f1.2/create-desktop.png)）、角色清單（[手機](f1.2/characters-mobile.png)、[桌機](f1.2/characters-desktop.png)）。
- 未完成／已知限制：OS-3 與 OS-A-1 依 OS-43 修訂版同步。OS-3 仍在進行，Discord 登入、退出與登出、多角色切換、帳號綁定和即時事件依後續里程碑開放。實際私訊入口由 F5.2 接入。
- 做了哪些小型決定：依[身分流程](../flows/identity-session.md)統一採用 4 至 16 碼 `account_name`，由 `intent` 區分登入與註冊。依[角色管理](../flows/characters.md)將遊戲的角色代碼顯示在角色名稱旁，登入帳號不公開。比對方式及畫板範圍見[設計規範](../conventions/design.md#f12-角色選單與快速登入)。
- 下一步：F1.2 的正式 PR 通過 CI 並合併後，依 [Roadmap](../roadmap.md) 核對 F1.3 Discord 登入、回呼、退出與登出所需的設計。

## 2026-12-23 — F1 身分流程回歸與契約核對

- **分支／PR**　`docs/regression-checks`，基於已合併 F1.2 的 `21ab9b3`。
- **完成**　補上[串接前版本核對](../conventions/backend-contract.md#flow)、[身分流程的回歸測試](../conventions/testing.md#身分流程的回歸測試)和[修正後的畫面比對](../conventions/design.md#flow)。純文件，未執行程式測試。
- **未完成／已知限制**　[前端快照](../../src/contract/source.json)固定在 `4f6d451`。比對後端 `3df7fcb`，該版已移除 21 個管理端 API 操作及 `is_admin`。前端的 [fixtures.ts](../../src/features/identity/fixtures.ts) 和 [quick-dialog.test.tsx](../../src/features/identity/components/quick-dialog.test.tsx) 尚有引用。本次未同步契約。
- **做了哪些小型決定**　從[身分模組](../modules/identity.md)連到測試案例，方便依查詢、寫入與分頁同步的異動選測。收工檢查範圍不變。
- **下一步**　接手 F1.3 時先確認要串接的後端版本與核准畫板。同步含 OS-44 的版本時，一併核對上述測試資料及管理功能的規劃範圍。

## 2026-12-23 — F1.3 Discord 登入、會員登出與設定、角色選單改版
- 分支／PR：`feat/F1.3-discord-login` → `develop`。
- 完成：快速登入可前往 Discord 授權，返回後依結果回到原頁面、開啟「建立角色」或確認訪客升級資料。失敗時到 `/auth/login` 顯示原因，已是會員時改以「登入失敗」視窗提示。會員可登出，其他分頁同步更新。訪客可在「我的角色」編輯名稱、職業與等級。設定視窗直接列出主題，會員選單列出全部角色。小型視窗統一為最寬 360 px。契約同步到後端 `f3ef5bf`。
- 驗證：`pnpm check` 通過 520 項測試，首頁 JavaScript 經 gzip 後 148,290 位元組。以固定後端版本和一次性 HTTPS、PostgreSQL、Redis 環境執行 `pnpm test:e2e`，桌機、Android 與 iPhone 各 16 項，共 48 項通過。端對端測試使用後端實際產生的授權網址，以攔截的方式模擬 Discord 返回。
- 畫面：以定案改版稿核對手機（390 × 844）與桌機（1440 × 960）。會員與訪客選單、我的角色、編輯角色、確認角色資料、提醒與授權過期視窗的外框尺寸一致，登入失敗視窗高 2 px，欄位出現錯誤提示時高約 5 px。
- 實作截圖：設定（[手機](f1.3/settings-mobile.png)、[桌機](f1.3/settings-desktop.png)）、訪客選單（[手機](f1.3/guest-menu-mobile.png)、[桌機](f1.3/guest-menu-desktop.png)）、我的角色（[手機](f1.3/role-mobile.png)、[桌機](f1.3/role-desktop.png)）、編輯角色（[手機](f1.3/edit-mobile.png)、[桌機](f1.3/edit-desktop.png)）、會員選單（[手機](f1.3/member-menu-mobile.png)、[桌機](f1.3/member-menu-desktop.png)）、Discord 登入前提醒（[手機](f1.3/remind-mobile.png)、[桌機](f1.3/remind-desktop.png)）、回呼頁（[手機](f1.3/callback-mobile.png)、[桌機](f1.3/callback-desktop.png)）、確認角色資料（[手機](f1.3/upgrade-mobile.png)、[桌機](f1.3/upgrade-desktop.png)）、登入失敗（[手機](f1.3/login-failed-mobile.png)、[桌機](f1.3/login-failed-desktop.png)）、會員登入失敗（[手機](f1.3/member-failed-mobile.png)、[桌機](f1.3/member-failed-desktop.png)）。
- 未完成／已知限制：真正的 Discord 授權須部署到 Demo 後以實際帳號驗收。改版稿尚未同步回 Penpot。切換角色、新增角色、會員編輯角色與綁定 Discord 只有入口，由 F1.4、F1.5 接上功能。選單寬度固定，搭配 8 碼角色代碼時，目前角色的名稱超過三個字會截斷。契約已移除全部管理後台路由，F5.3 開工前須向後端確認。
- 做了哪些小型決定：依擁有者確認取消單獨退出訪客，並定案授權返回後的處理方式，見[身分流程](../flows/identity-session.md)。訪客編輯角色由 F1.4 提前，見[角色管理](../flows/characters.md)。`returnTo` 以純函式驗證，暫不安裝 Valibot，見[技術棧](../conventions/tech-stack.md)。畫面範圍見[設計規範](../conventions/design.md#f13-設定我的角色與-discord-登入)。
- 下一步：F1.3 合併並部署到 Demo 後驗收 Discord 授權，接著核對 F1.4 多角色管理的設計。

## 2026-12-24 — F1.4–F1.6 角色管理、登入帳號與 PIN、Discord 綁定、登入過期與會員限定提示
- 分支／PR：三個項目合成一個分支與一個 PR → `develop`。
- 完成：會員可在選單切換、啟用、新增、編輯、停用與刪除角色，切換到缺少代碼的角色時先補上代碼。只用 Discord 登入的會員可設定登入帳號和 PIN，已設定的可變更 PIN，變更後以新的 PIN 重新登入。會員可綁定及解除 Discord，失敗時說明原因。登入過期或訪客使用會員功能時，開啟快速登入並說明原因。
- 驗證：單元與元件測試 620 項通過，首頁 JavaScript 約 154 KB（gzip，上限 200 KB）。以後端 `5c537a2` 和一次性 HTTPS、PostgreSQL、Redis 環境執行端對端測試，桌機、Android 與 iPhone 各 19 項，共 57 項通過。
- 畫面：以核准的改版稿核對手機（390 × 844）與桌機（1440 × 960）各 18 張。選單與確認視窗尺寸一致，有輸入欄的視窗高度差 0 至 5 px。五款主題的無障礙檢查沒有 serious 或 critical 問題。
- 實作截圖：會員選單（[手機](f1.4/member-menu-mobile.png)、[桌機](f1.4/member-menu-desktop.png)）、切換失敗（[手機](f1.4/switch-failed-mobile.png)、[桌機](f1.4/switch-failed-desktop.png)）、沒有啟用中的角色（[手機](f1.4/inactive-menu-mobile.png)、[桌機](f1.4/inactive-menu-desktop.png)）、新增角色（[手機](f1.4/add-mobile.png)、[桌機](f1.4/add-desktop.png)）、編輯其他角色（[手機](f1.4/edit-other-mobile.png)、[桌機](f1.4/edit-other-desktop.png)）、編輯目前角色（[手機](f1.4/edit-current-mobile.png)、[桌機](f1.4/edit-current-desktop.png)）、補上角色代碼（[手機](f1.4/code-mobile.png)、[桌機](f1.4/code-desktop.png)）、停用最後一個角色（[手機](f1.4/deactivate-last-mobile.png)、[桌機](f1.4/deactivate-last-desktop.png)）、刪除角色（[手機](f1.4/delete-mobile.png)、[桌機](f1.4/delete-desktop.png)）、設定登入帳號（[手機](f1.4/account-mobile.png)、[桌機](f1.4/account-desktop.png)）、變更 PIN（[手機](f1.4/pin-mobile.png)、[桌機](f1.4/pin-desktop.png)）、目前的 PIN 有誤（[手機](f1.4/pin-wrong-mobile.png)、[桌機](f1.4/pin-wrong-desktop.png)）、PIN 變更後重新登入（[手機](f1.4/relogin-mobile.png)、[桌機](f1.4/relogin-desktop.png)）、解除 Discord 綁定（[手機](f1.4/unlink-mobile.png)、[桌機](f1.4/unlink-desktop.png)）、只能用 Discord 登入（[手機](f1.4/unlink-blocked-mobile.png)、[桌機](f1.4/unlink-blocked-desktop.png)）、Discord 已綁定其他帳號（[手機](f1.4/link-failed-mobile.png)、[桌機](f1.4/link-failed-desktop.png)）、登入狀態已過期（[手機](f1.4/expired-mobile.png)、[桌機](f1.4/expired-desktop.png)）、訪客使用會員功能（[手機](f1.4/member-required-mobile.png)、[桌機](f1.4/member-required-desktop.png)）。
- 未完成／已知限制：真正的 Discord 授權、綁定與解除成功須部署到 Demo 後以實際帳號驗收，目前由元件測試涵蓋。角色頭像（`OS-37`）另行開發。改版稿尚未同步回 Penpot。在一個分頁切換角色後，其他分頁回到前景才會更新。
- 做了哪些小型決定：已刪除的角色由前端隱藏，因此沒有代碼的啟用角色只提供刪除，見[角色管理](../flows/characters.md)。綁定 Discord 失敗後只說明原因，要再試時從選單重新發起，不依核准畫面提供「重新授權」，避免換了帳號仍沿用原本的操作。一般「沒有權限」只在操作處提示，見[身分流程](../flows/identity-session.md)。session 事件新增 `member-required`，見[架構](../architecture.md)。畫面範圍見[設計規範](../conventions/design.md#f14f16-角色管理登入設定與-discord-綁定)。
- 下一步：合併並部署到 Demo 後驗收 Discord 登入、綁定與解除，接著依 [Roadmap](../roadmap.md) 核對 F2 即時與通知的設計。

## 2026-12-24 — F2.1 即時連線與 F2.2 頂列在線人數
- 分支／PR：`feat/F2.1-realtime` → `develop`。
- 完成：開啟網站後建立一條即時連線，斷線時自動重連並重新訂閱，恢復後在 5 秒內隨機重讀資料。登入、登出或 session 失效時換用新身分的連線。頂列顯示在線連線數，人數變動時自動更新，讀取失敗或後端回 0 時不顯示。同帳號連線過多、連續失敗 5 次時提示「開啟的分頁過多，即時更新已暫停」，切回分頁時再試。
- 驗證：單元與元件測試 677 項通過，首頁 JavaScript 約 156 KB（gzip，上限 200 KB）。以後端 `5c537a2` 和一次性 HTTPS、PostgreSQL、Redis 環境執行端對端測試，桌機、Android 與 iPhone 各 23 項，共 69 項通過，新增的案例涵蓋推送更新人數、登出後換連線、離線恢復、連線滿 10 條與頂列各寬度的排版。五款主題的無障礙檢查沒有 serious 或 critical 問題。
- 實作截圖：在線人數（[手機](f2.1/online-mobile.png)、[桌機](f2.1/online-desktop.png)）、即時更新暫停（[手機](f2.1/paused-mobile.png)、[桌機](f2.1/paused-desktop.png)）。
- 未完成／已知限制：瀏覽器無法分辨連線過多與後端暫時無法連線，兩者都會顯示分頁過多的提示。跑馬燈與公告彈窗待設計。頁面訂閱房間的 hook 由 F3.1 第一個使用時加上。
- 做了哪些小型決定：手機的角色選單比畫板寬，人數改放在「OneShort」名稱下方，見[設計規範](../conventions/design.md#f22-頂列在線人數)。擁有者核准在線人數直接採用推送的數字，不重讀 API，避免用完共用 IP 的讀取額度，見[即時事件決策](../decisions/realtime-query-invalidation.md)。實測後更新連線上限與 session 失效後重連的行為，見[後端契約](../conventions/backend-contract.md)。重連後會在背景重讀 `/me`，端對端測試改為只比對登入成功後才送出的請求。
- 下一步：合併後匯出 F3.1 的篩選與預覽畫板，實作大廳房間列表、篩選與預覽。

## 2026-12-24 — F3.1 大廳房間列表、篩選與預覽
- 分支／PR：`feat/F3.1-lobby` → `develop`。
- 完成：大廳列出公開房間，顯示加入方式、出發時間、頻道與合併後的缺額。可依類型、目標、職業、等級、現在出發與招募中篩選，條件放在網址，重新整理後保留。桌機以游標或鍵盤焦點在右欄預覽缺額與成員，手機點卡片開啟，返回後保留篩選與捲動位置。其他人建立或變更房間時，列表自動更新，最多每 2 秒重讀一次。即時連線第一次訂閱成功時補讀一次，避免漏掉載入期間的變動。
- 驗證：單元與元件測試 778 項通過，首頁 JavaScript 約 179 KB（gzip，上限 200 KB）。以後端 `5c537a2` 和一次性 HTTPS、PostgreSQL、Redis 環境執行端對端測試，桌機、Android 與 iPhone 各 25 項，共 75 項通過。五款主題的無障礙檢查沒有 serious 或 critical 問題。
- 實作截圖：以固定資料重現 `UI-001` 的六間房。房間列表（[手機](f3.1/list-mobile.png)、[桌機](f3.1/list-desktop.png)）、預覽（[手機](f3.1/preview-mobile.png)、[桌機](f3.1/preview-desktop.png)）、篩選視窗（[手機](f3.1/filter-mobile.png)、[桌機](f3.1/filter-desktop.png)）、已套用條件（[手機](f3.1/conditions-mobile.png)、[桌機](f3.1/conditions-desktop.png)）、沒有符合的房間（[手機](f3.1/empty-mobile.png)、[桌機](f3.1/empty-desktop.png)）。
- 未完成／已知限制：跨房快速加入成功後要進入房間，與 F3.2 的房間頁一起做，因此 F3.1 尚未勾選。匿名讀取依 IP 每分鐘 100 次，房間變動頻繁時一個分頁每分鐘最多重讀 30 次，同一個 IP 開很多分頁時可能被限流，畫面會保留已有的房間並倒數。
- 做了哪些小型決定：與畫板的差異見[設計規範](../conventions/design.md#f31-大廳房間列表篩選與預覽)，缺額合併與網址無效值的規則見[找房與加入](../flows/party-join.md)，每頁筆數與重讀方式見[隊伍模組](../modules/party.md)。表單欄位、名稱首字頭像與 429 倒數從 `identity` 搬到 `src/shared/` 供大廳共用，行為不變。大廳增加了匿名讀取，端對端測試因此固定逐一執行，避免用完額度，見[測試規範](../conventions/testing.md)。首次建角的測試改為只計算測試頁讀取職業主檔的次數，因為大廳現在也會讀取。
- 下一步：合併後核對 F3.2 房間頁的設計，連同跨房快速加入一起實作。

## 2026-12-24 — F3.2 房間頁與 F3.1 跨房快速加入
- 分支／PR：`feat/F3.2-room` → `develop`。包含先前的房間卡高度與間距整理。
- 完成：房間頁顯示房間條件、備註與成員，可看房、離開房間、輸入密碼，並在符合條件的空位直接加入或送出申請。多個角色符合時由使用者選擇。離隊時可選擇一個或全部角色。大廳新增「快速加入」，預覽逐一列出空位並可直接加入。房間變動、審核結果與訂閱撤銷時自動更新，房間關閉後回到大廳並說明原因。返回大廳保留篩選與捲動位置。
- 驗證：單元與元件測試 939 項通過，首頁 JavaScript 約 188 KB（gzip，上限 200 KB）。以後端 `5c537a2` 和一次性 HTTPS、PostgreSQL、Redis 環境執行端對端測試，桌機、Android 與 iPhone 各 29 項，共 87 項通過。五款主題的無障礙檢查沒有 serious 或 critical 問題。
- 實作截圖：以固定資料重現核准畫面。大廳（[手機](f3.2/lobby-mobile.png)、[桌機](f3.2/lobby-desktop.png)）、房間預覽（[手機](f3.2/preview-mobile.png)、[桌機](f3.2/preview-desktop.png)）、快速加入沒有符合的房間（[手機](f3.2/nomatch-mobile.png)、[桌機](f3.2/nomatch-desktop.png)）、密碼視窗（[手機](f3.2/password-mobile.png)、[桌機](f3.2/password-desktop.png)）、隊伍詳情（[手機](f3.2/detail-mobile.png)、[桌機](f3.2/detail-desktop.png)）、看房中（[手機](f3.2/visiting-mobile.png)、[桌機](f3.2/visiting-desktop.png)）、已入隊（[手機](f3.2/joined-mobile.png)、[桌機](f3.2/joined-desktop.png)）、離開隊伍（[手機](f3.2/leave-mobile.png)、[桌機](f3.2/leave-desktop.png)）、選擇離隊的角色（[手機](f3.2/leave-pick-mobile.png)、[桌機](f3.2/leave-pick-desktop.png)）、審核房申請前（[手機](f3.2/apply-mobile.png)、[桌機](f3.2/apply-desktop.png)）、待審核（[手機](f3.2/pending-mobile.png)、[桌機](f3.2/pending-desktop.png)）、需要密碼（[手機](f3.2/locked-mobile.png)、[桌機](f3.2/locked-desktop.png)）、房間不存在（[手機](f3.2/gone-mobile.png)、[桌機](f3.2/gone-desktop.png)）。
- 未完成／已知限制：審核、取消申請與踢人由 F3.4 開發，隊伍聊天由 F3.7 開發。席位備註沒有對應設計，暫不顯示。同時要求密碼與審核的舊房間，在房間頁申請時要再輸入一次密碼。兩人同時搶同一席只由元件測試涵蓋。視窗寬 1024 px 時，大廳房間卡的房名會被擠到看不見，這是 F3.1 就有的版面問題。改版稿尚未同步回 Penpot。
- 做了哪些小型決定：擁有者核准將選位加入、送出申請與離隊從 F3.4 提前，畫面範圍見[設計規範](../conventions/design.md#f32-快速加入與房間頁)。選角順序、預覽逐席列出空位與各種失敗處理見[找房與加入](../flows/party-join.md)，離隊規則見[房內管理](../flows/party-room.md)，查詢鍵與訂閱方式見[隊伍模組](../modules/party.md)。`FormDialog`、`useSecretMutation` 與記錄限流期限的函式從 `identity` 搬到 `src/shared/` 供隊伍功能共用，行為不變。擁有者核准密碼試太多次時只停用密碼送出，其他操作照常。詳情與大廳卡片的頻道規則不一致，已列入 [Roadmap](../roadmap.md) 的待後端定案。
- 下一步：合併後核對 F3.3 建房與 F3.4 審核的設計。

## 2026-12-25 — F3.2 看不到房間時改用通知與密碼視窗
- 分支／PR：`feat/F3.2-room-popups` → `develop`。
- 完成：房間已關閉、不再公開或需要密碼時，不再使用獨立畫面，一律回到大廳。前兩者以通知說明，需要密碼時直接彈出密碼視窗，看房中密碼變更時說明驗證已失效。沒登入時直接開啟密碼房的網址，會先要求登入再輸入密碼，選擇 Discord 登入後回到同一間房。看房中登出、登入過期，或從 Discord 取消返回時，只以通知說明需要密碼。登入後立刻開啟房間時，等身分讀完才讀取，不再顯示未預期的錯誤。
- 驗證：單元與元件測試 963 項通過，首頁 JavaScript 約 189 KB（gzip，上限 200 KB）。以後端 `5c537a2` 和一次性 HTTPS、PostgreSQL、Redis 環境執行端對端測試，桌機、Android 與 iPhone 各 30 項，共 90 項通過。新畫面的無障礙檢查沒有違規。
- 實作截圖：房間已關閉（[手機](f3.2/popup-closed-mobile.png)、[桌機](f3.2/popup-closed-desktop.png)）、需要密碼（[手機](f3.2/popup-locked-mobile.png)、[桌機](f3.2/popup-locked-desktop.png)）、驗證已失效（[手機](f3.2/popup-expired-mobile.png)、[桌機](f3.2/popup-expired-desktop.png)）。這三種取代 F3.2 紀錄中的「需要密碼」與「房間不存在」畫面。
- 未完成／已知限制：登入後回到原房間只由元件測試涵蓋，真正的 Discord 須部署到 Demo 後驗收。看房中正在使用帳號選單的視窗（例如變更 PIN）時，密碼視窗會疊在上面，已輸入的內容不會遺失。網路或伺服器錯誤仍使用獨立畫面，因為需要重新載入的按鈕。
- 做了哪些小型決定：擁有者定案登入視窗的時機，按了需要登入的按鈕每次都開啟，登入狀態改變時開啟一次，沒登入時直接開啟密碼房的網址每次都開啟，見[找房與加入](../flows/party-join.md)。隊長不能離隊的規則移到 `rules.ts`，見[房內管理](../flows/party-room.md)。離線與倒數文案移到 `src/shared/i18n/common-copy.ts` 共用，見[功能模組](../conventions/feature-module.md)。
- 下一步：合併後核對 F3.3 建房與 F3.4 審核的設計。

## 2026-12-25 — F3.3 建立房間、空位備註與關閉房間
- 分支／PR：`feat/F3.3-create-party` → `develop`。
- 完成：大廳可以建立一般隊伍與快速隊伍，選擇開放、密碼或審核，設定立即出發或預約時間。練功的地圖可以輸入名稱搜尋。一般隊伍可設定 1 到 6 席，逐席或批次設定職業、等級與備註，並放入自己的其他角色。建立失敗時內容保留，重送不會建立兩間。房間頁顯示空位備註，房主可以關閉房間。套用篩選後，「快速加入」「建立房間」「篩選」都留在原位。頻道改用黃色並固定在房間卡右欄中間，桌機的出發時間移到右欄最上方，方便比較。
- 驗證：單元與元件測試 1055 項通過，首頁 JavaScript 約 191 KB（gzip，上限 200 KB），建房視窗另外下載。以後端 `5c537a2` 和一次性 HTTPS、PostgreSQL、Redis 環境執行端對端測試，桌機、Android 與 iPhone 各 32 項，共 96 項通過。五款主題的無障礙檢查沒有違規。
- 實作截圖：以固定資料重現核准畫面。大廳（[手機](f3.3/lobby-mobile.png)、[桌機](f3.3/lobby-desktop.png)）、套用篩選後的大廳（[手機](f3.3/filtered-mobile.png)、[桌機](f3.3/filtered-desktop.png)）、建立房間（[手機](f3.3/basics-mobile.png)、[桌機](f3.3/basics-desktop.png)）、密碼與預約時間（[手機](f3.3/password-mobile.png)、[桌機](f3.3/password-desktop.png)）、搜尋地圖（[手機](f3.3/map-search-mobile.png)、[桌機](f3.3/map-search-desktop.png)）、地圖清單（[手機](f3.3/map-list-mobile.png)、[桌機](f3.3/map-list-desktop.png)）、快速隊伍（[手機](f3.3/quick-mobile.png)、[桌機](f3.3/quick-desktop.png)）、設定空位（[手機](f3.3/seats-mobile.png)、[桌機](f3.3/seats-desktop.png)）、放入分身（[手機](f3.3/alts-mobile.png)、[桌機](f3.3/alts-desktop.png)）、選擇分身（[手機](f3.3/choose-mobile.png)、[桌機](f3.3/choose-desktop.png)）、移除分身（[手機](f3.3/remove-mobile.png)、[桌機](f3.3/remove-desktop.png)）、設定條件（[手機](f3.3/condition-mobile.png)、[桌機](f3.3/condition-desktop.png)）、等級範圍有誤（[手機](f3.3/condition-invalid-mobile.png)、[桌機](f3.3/condition-invalid-desktop.png)）、批次設定（[手機](f3.3/batch-mobile.png)、[桌機](f3.3/batch-desktop.png)）、已有角色在其他隊伍（[手機](f3.3/conflict-mobile.png)、[桌機](f3.3/conflict-desktop.png)）、房主的房間頁（[手機](f3.3/host-mobile.png)、[桌機](f3.3/host-desktop.png)）、關閉房間（[手機](f3.3/close-mobile.png)、[桌機](f3.3/close-desktop.png)）、看房者的房間頁（[手機](f3.3/visitor-mobile.png)、[桌機](f3.3/visitor-desktop.png)）。
- 未完成／已知限制：審核房可以建立，但隊長審核申請的畫面由 F3.4 開發，完成前不宜更新 Demo。編輯房間與調整席位由 F3.5 開發。日期欄位使用瀏覽器原生外觀，與設計圖的圖示不同。視窗寬 1024 px 時房間卡的房名仍會被擠掉。改版稿尚未同步回 Penpot。
- 做了哪些小型決定：擁有者核准關閉房間從 F3.6 提前、快速隊伍一起開發、批次設定直接點選席位，以及頻道顏色、房間卡版面與地圖搜尋，見[設計規範](../conventions/design.md#f33-建立房間與關閉房間)。欄位限制、分身與失敗處理見[建房與房內管理](../flows/party-room.md)，視窗的保留與清除方式見[隊伍模組](../modules/party.md)。建房視窗在手機使用置中視窗，不使用全螢幕，見[介面技術決策](../decisions/ui-stack-mobile-first.md)。
- 下一步：合併後核對 F3.4 審核申請、取消申請與踢人的設計。

## 2026-12-25 — F3.4 審核申請、取消申請與踢人
- 分支／PR：`feat/F3.4-applications` → `develop`。
- 完成：房主在房間頁看到待審申請的件數，在視窗中逐筆接受或婉拒，接受後顯示實際加入的席位。房主可以踢出隊員，或移除自己的分身。申請人可以取消申請。申請被婉拒、被自動取消，或角色被踢出時，不重新整理就更新房間並說明原因。從密碼房被踢出時回到大廳說明，不要求輸入密碼。送出申請時已有角色在其他即時隊伍，不再誤當成送出成功。
- 驗證：單元與元件測試 1117 項通過，首頁 JavaScript 約 195 KB（gzip，上限 200 KB）。以後端 `5c537a2` 和一次性 HTTPS、PostgreSQL、Redis 環境執行端對端測試，桌機、Android 與 iPhone 各 33 項，共 99 項通過。五款主題的無障礙檢查沒有違規。
- 實作截圖：以固定資料重現核准畫面。房主的房間頁（[手機](f3.4/host-mobile.png)、[桌機](f3.4/host-desktop.png)）、審核申請（[手機](f3.4/review-mobile.png)、[桌機](f3.4/review-desktop.png)）、接受後（[手機](f3.4/accepted-mobile.png)、[桌機](f3.4/accepted-desktop.png)）、申請人已加入其他隊伍（[手機](f3.4/elsewhere-mobile.png)、[桌機](f3.4/elsewhere-desktop.png)）、全部處理完（[手機](f3.4/last-mobile.png)、[桌機](f3.4/last-desktop.png)）、踢出隊員（[手機](f3.4/kick-mobile.png)、[桌機](f3.4/kick-desktop.png)）、移除分身（[手機](f3.4/remove-mobile.png)、[桌機](f3.4/remove-desktop.png)）、對方已離隊（[手機](f3.4/gone-mobile.png)、[桌機](f3.4/gone-desktop.png)）、待審核（[手機](f3.4/applying-mobile.png)、[桌機](f3.4/applying-desktop.png)）、取消加入申請（[手機](f3.4/withdraw-mobile.png)、[桌機](f3.4/withdraw-desktop.png)）、申請未通過（[手機](f3.4/rejected-mobile.png)、[桌機](f3.4/rejected-desktop.png)）、被踢出後（[手機](f3.4/kicked-mobile.png)、[桌機](f3.4/kicked-desktop.png)）、被移出而看不到房間（[手機](f3.4/removed-mobile.png)、[桌機](f3.4/removed-desktop.png)）。
- 未完成／已知限制：審核視窗一次最多讀取 100 筆申請，件數也以此為上限。沒有指定席位的本人申請在房間頁沒有取消的入口，本站送出的申請都有指定席位，其餘待 F3.8 的「我的申請」處理。房間詳情沒有標示席位是不是本人的，後端的角色清單不再列出已刪除的角色後，房主自己已刪除的分身會誤顯示「踢出」，按下會被後端拒絕，已列入 [Roadmap](../roadmap.md) 的待後端定案。本機使用的後端版本早於 `OS-74`，尚未核對看房者看到的頻道。改版稿尚未同步回 Penpot。
- 做了哪些小型決定：擁有者核准審核使用視窗、房主底部移除「離開隊伍」，以及由後端安排席位，見[設計規範](../conventions/design.md#f34-審核申請取消申請與踢人)。審核、取消與說明原因的規則見[找房與加入](../flows/party-join.md)，踢出與移除分身見[建房與房內管理](../flows/party-room.md)，查詢鍵與即時更新見[隊伍模組](../modules/party.md)。待審申請讀取失敗時，在入口的位置提供重新載入。反覆申請與取消時，房主的待審清單最多每 2 秒重讀一次。後端已完成 `OS-74`，從 [Roadmap](../roadmap.md) 的待後端定案移除。
- 下一步：合併後核對 F3.5 調整席位與編輯房間的設計。

## 2026-12-26 — F3.5 調整席位與編輯房間
- 分支／PR：`feat/F3.5-edit-slots` → `develop`。
- 完成：房主點空位的整列就能開放或關閉招募，也能逐席調整條件。「調整空位」可以新增、刪除、逐席與批次設定條件後一次儲存，編輯期間有人加入時保留成員與其他修改。「編輯房間」可以修改房間設定、加入方式、密碼與預約時間，會取消待審申請時先說明件數。房主的其他角色可以直接加入空位。沒有收到儲存結果時鎖住內容，重送不會多建一席。補上 F3.4 遺漏的兩項：說明統一放在視窗最上方，並改用紅字。
- 驗證：單元與元件測試 1202 項通過，首頁 JavaScript 約 196 KB（gzip，上限 200 KB），編輯視窗另外下載。以後端 `5c537a2` 和一次性 HTTPS、PostgreSQL、Redis 環境執行端對端測試，桌機、Android 與 iPhone 各 35 項，共 105 項通過。新畫面的無障礙檢查沒有違規，手機的大廳預覽有兩個原本就有的中度提示。
- 實作截圖：以固定資料重現核准畫面。房主的房間頁（[手機](f3.5/host-mobile.png)、[桌機](f3.5/host-desktop.png)）、房主有其他角色可加入（[手機](f3.5/spare-mobile.png)、[桌機](f3.5/spare-desktop.png)）、切換招募失敗（[手機](f3.5/failed-mobile.png)、[桌機](f3.5/failed-desktop.png)）、調整條件（[手機](f3.5/adjust-mobile.png)、[桌機](f3.5/adjust-desktop.png)）、等級範圍有誤（[手機](f3.5/range-mobile.png)、[桌機](f3.5/range-desktop.png)）、調整條件時剛有人加入（[手機](f3.5/taken-mobile.png)、[桌機](f3.5/taken-desktop.png)）、調整空位（[手機](f3.5/manage-mobile.png)、[桌機](f3.5/manage-desktop.png)）、刪除一席後（[手機](f3.5/removed-mobile.png)、[桌機](f3.5/removed-desktop.png)）、調整空位時剛有人加入（[手機](f3.5/clash-mobile.png)、[桌機](f3.5/clash-desktop.png)）、批次設定（[手機](f3.5/batch-mobile.png)、[桌機](f3.5/batch-desktop.png)）、編輯房間（[手機](f3.5/edit-mobile.png)、[桌機](f3.5/edit-desktop.png)）、審核改密碼（[手機](f3.5/swap-mobile.png)、[桌機](f3.5/swap-desktop.png)）、預約與密碼房（[手機](f3.5/planned-mobile.png)、[桌機](f3.5/planned-desktop.png)）、沒收到儲存結果（[手機](f3.5/unsettled-mobile.png)、[桌機](f3.5/unsettled-desktop.png)）、審核接受後（[手機](f3.5/accepted-mobile.png)、[桌機](f3.5/accepted-desktop.png)）、踢出隊員（[手機](f3.5/kick-mobile.png)、[桌機](f3.5/kick-desktop.png)）、移除分身（[手機](f3.5/remove-mobile.png)、[桌機](f3.5/remove-desktop.png)）、取消申請（[手機](f3.5/withdraw-mobile.png)、[桌機](f3.5/withdraw-desktop.png)）、申請未通過（[手機](f3.5/rejected-mobile.png)、[桌機](f3.5/rejected-desktop.png)）。
- 未完成／已知限制：公會幹部的權限只用固定資料測試，因為前端還沒有公會功能。真實裝置尚未測試。待審清單讀取失敗時件數當成 0，修改加入方式時不會說明有申請會取消。關閉「允許未綁定 Discord 的玩家」會取消未綁定者的申請，畫面沒有另外說明。大廳的預覽無法排除沒有填寫玩家代碼的隊員。建立預約房間的回應傳到一半斷線時，重送可能多出一間，已記錄在[已知問題](../known-issues.md)。日期欄位使用瀏覽器原生外觀。改版稿尚未同步回 Penpot。
- 做了哪些小型決定：擁有者取消手動佔位，包含替朋友保留席位與「管理」按鈕。名單變動時由房主確認後再儲存，不自動重送。沒有收到儲存結果時，擁有者選擇保留內容並重送，不直接關閉視窗。畫面見[設計規範](../conventions/design.md#f35-調整席位與編輯房間)，衝突、重送與權限規則見[建房與房內管理](../flows/party-room.md)，大廳預覽的規則見[找房與加入](../flows/party-join.md)，修改內容的保存方式見[隊伍模組](../modules/party.md)。既有測試中，房主在審核房看到的空位改為「加入隊伍」與「調整條件」。另修正三個在電腦忙碌時不穩定的測試，檢查的行為不變。桌機右欄的線上成員需要後端開放路由，已列入 [Roadmap](../roadmap.md) 的待後端定案。
- 下一步：合併後核對 F3.6 隱藏房間與閒置提醒的設計。

## 2026-12-27 — F3.6 閒置確認、隱藏與已關閉的房間
- 分支／PR：`feat/F3.6-idle-and-visibility` → `develop`。
- 完成：房間因閒置而隱藏時，在任何頁面都詢問是否還在，確認後恢復公開，關閉前 5 分鐘再提醒一次並倒數。斷線或回到前景後補上錯過的提醒，只在房間確實因閒置而隱藏時才跳出。房主可以隱藏房間或重新公開。房間關閉後，隊員在 72 小時內仍能查看名單、關閉時間與原因。關閉房間時若已不是房主，會關閉視窗並說明，不再當成已關閉。
- 驗證：單元與元件測試 1273 項通過，首頁 JavaScript 約 199 KB（gzip，上限 200 KB）。以後端 `5c537a2` 和一次性 HTTPS、PostgreSQL、Redis 環境執行端對端測試，桌機、Android 與 iPhone 各 39 項，共 117 項通過。另以真實後端走完一次閒置流程：第一次提醒、最後提醒、重新整理後再跳出、確認後恢復公開，以及逾時自動關閉。等待時間以修改一次性資料庫的活動時間代替。
- 實作截圖：以固定資料重現核准畫面。第一次提醒（[手機](f3.6/first-mobile.png)、[桌機](f3.6/first-desktop.png)）、最後提醒（[手機](f3.6/final-mobile.png)、[桌機](f3.6/final-desktop.png)）、確認時連線失敗（[手機](f3.6/failed-mobile.png)、[桌機](f3.6/failed-desktop.png)）、倒數結束（[手機](f3.6/soon-mobile.png)、[桌機](f3.6/soon-desktop.png)）、房主的房間頁（[手機](f3.6/public-mobile.png)、[桌機](f3.6/public-desktop.png)）、房主，閒置（[手機](f3.6/hidden-mobile.png)、[桌機](f3.6/hidden-desktop.png)）、其他隊員，閒置（[手機](f3.6/mine-mobile.png)、[桌機](f3.6/mine-desktop.png)）、房主已關閉房間（[手機](f3.6/ended-mobile.png)、[桌機](f3.6/ended-desktop.png)）、閒置過久而關閉（[手機](f3.6/lapsed-mobile.png)、[桌機](f3.6/lapsed-desktop.png)）。
- 未完成／已知限制：真實裝置與手機背景暫停連線尚未測試，只以斷線重連模擬。閒置提醒只從最近 100 則通知中尋找。操作太頻繁被限流時，「我還在」也要等倒數結束。選擇角色時房間剛好關閉，視窗不會一起關閉，已記錄在[已知問題](../known-issues.md)。首頁 JavaScript 接近上限，下一個放進共用版面的功能需要先移出部分內容。改版稿尚未同步回 Penpot。
- 做了哪些小型決定：第一次提醒不顯示倒數，因為後端沒有提供當時的關閉時間。房主隱藏與因閒置而隱藏都顯示「閒置」。「回到紀錄」先用「回到大廳」，等 F3.8 完成。線上成員的搜尋、篩選與私訊已有設計，後端開放後於 F5.2 開發。畫面見[設計規範](../conventions/design.md#f36-閒置確認隱藏與已關閉的房間)，規則見[建房與房內管理](../flows/party-room.md)與[通知](../flows/notifications.md)。
- 下一步：合併後核對 F3.7 的設計。

## 2026-12-27 — F2.4 大廳聊天
- 分支／PR：`feat/F2.4-lobby-chat` → `develop`。
- 完成：桌機右欄與手機「聊天」顯示最近 24 小時的大廳訊息，即時收訊與發言。沒有收到結果就斷線時，重連後以同一個 `client_msg_id` 重送，不會重複。傳送太頻繁時鎖定輸入框並倒數，結束後自動重送。往上看舊訊息時有新訊息不捲動，可以按「新訊息」回到最下方。登入身分或目前角色改變時，還沒送出的訊息放回輸入框，不以另一個身分送出。按下切換角色後，要等請求結束才能再送出。
- 驗證：單元與元件測試 1339 項通過，首頁 JavaScript 約 199.4 KB（gzip，上限 200 KB）。以後端 `5c537a2` 和一次性 HTTPS、PostgreSQL、Redis 環境執行端對端測試，桌機、Android 與 iPhone 各 42 項，共 126 項通過，包括兩個瀏覽器互收大廳訊息。
- 實作截圖：以固定資料重現核准畫面。大廳聊天（[手機](f2.4/chat-mobile.png)、[桌機](f2.4/chat-desktop.png)）、傳送中（[手機](f2.4/sending-mobile.png)、[桌機](f2.4/sending-desktop.png)）、傳送太頻繁（[手機](f2.4/limited-mobile.png)、[桌機](f2.4/limited-desktop.png)）、往上看舊訊息（[手機](f2.4/newer-mobile.png)、[桌機](f2.4/newer-desktop.png)）。
- 未完成／已知限制：真實手機的鍵盤、安全區與背景暫停連線尚未測試。切換角色沒收到結果，或在其他分頁切換過角色時，送出的訊息可能以另一個自己的角色發言，收到即時事件後才改為顯示該角色，已記入[已知問題](../known-issues.md)，等後端核對發言角色後解決。桌機右欄上半部的線上成員，以及點選訊息提及發言者，要等後端開放後再開發，已列入 [Roadmap](../roadmap.md) 的待後端定案。改版稿尚未同步回 Penpot。
- 做了哪些小型決定：聊天的程式在大廳顯示後才下載，首頁大小因此留在上限內。大廳與隊伍聊天的歷史最多 100 則，畫面最多保留 300 則，不使用虛擬捲動，已更新[依賴決策](../decisions/supplementary-dependencies.md)。訊息以 `message_id` 去重，因為即時事件不帶 `client_msg_id`，發言者以即時事件為準。後端先扣發言額度才辨識重送，因此重送時被限流不當成傳送太頻繁。既有測試中，大廳與房間頁逐一比對訂閱清單的斷言排除每頁都會訂閱的 `lobby`，檢查「大廳聊天」標題的三處改成等它出現。端對端測試的開房工具移到 `e2e/rooms.ts` 共用。畫面見[設計規範](../conventions/design.md#f24-大廳聊天)，規則見[聊天](../flows/chat.md)。
- 下一步：合併後開發 F3.7 隊伍聊天。後端開放線上成員與提及發言者後，同步契約並補上這兩項。

## 2026-12-28 — F3.7 隊伍聊天
- 分支／PR：`feat/F3.7-party-chat` → `develop`。
- 完成：加入隊伍後出現聊天室清單，可以在大廳聊天與各隊伍之間切換。桌機平時在左側選單下方，在房間頁時移到右欄最上方，手機在聊天頁上方切換。不論在哪一頁都會收到自己隊伍的訊息，沒在看的隊伍顯示未讀數，手機的「聊天」顯示總數。進入已入隊的房間或在房間頁入隊時，自動切到該隊的聊天。離隊、被踢出、房間關閉、登出或換帳號時立即移除。目前角色不在該隊時不能發言，說明原因並保留文字。
- 驗證：單元與元件測試 1366 項通過，首頁 JavaScript 約 199.7 KB（gzip，上限 200 KB）。以後端 `5c537a2` 和一次性 HTTPS、PostgreSQL、Redis 環境執行全套端對端測試，桌機、Android 與 iPhone 共 129 項通過，新增的案例包括隊長與隊員互收訊息、未讀數、被踢出與關房後移除。
- 實作截圖：以固定資料重現核准畫面。不在房間頁（[手機](f3.7/hint-mobile.png)、[桌機](f3.7/hint-desktop.png)）、隊伍聊天（[手機](f3.7/party-mobile.png)、[桌機](f3.7/party-desktop.png)）、多支隊伍的未讀數（[手機](f3.7/many-mobile.png)、[桌機](f3.7/many-desktop.png)）、目前角色不在隊（[手機](f3.7/outsider-mobile.png)、[桌機](f3.7/outsider-desktop.png)）。
- 未完成／已知限制：真實手機的鍵盤、安全區與背景暫停連線尚未測試。在其他裝置加入或離開隊伍時沒有事件通知，回到前景、重連或下次重讀後才更新。未讀數只記在目前的分頁，重新整理後從 0 開始。首頁 JavaScript 只剩約 260 位元組，下一個放進共用版面的功能需要先移出部分內容。線上成員與提及發言者要先同步後端契約，於下一個 PR 開發。改版稿尚未同步回 Penpot。
- 做了哪些小型決定：擁有者決定還沒入隊時不顯示隊伍聊天，因此看房期間不讀取也不訂閱。重新確認身分期間先隱藏隊伍聊天，確認是同一個帳號後恢復，避免訪客升級時遺失輸入中的文字。右欄的聊天室清單最多占四成高度，設計稿沒有這個情況。手機登入後就下載聊天的程式，才能在開啟聊天前顯示未讀數。既有測試的公開列表替身改為不回應「自己的房間」查詢，因為兩者使用同一個網址，斷言都沒有改變。畫面見[設計規範](../conventions/design.md#f37-隊伍聊天)，規則見[聊天](../flows/chat.md)。
- 下一步：合併後同步後端契約，開發線上成員、提及發言者與核對發言角色。

## 2026-12-28 — F5.2 桌機線上成員與聊天的 tag
- 分支／PR：`feat/F5.2-online-members-and-mentions` → `develop`。私訊與手機的 `/online` 仍待後端開放，留在 F5.2。
- 完成：桌機左側選單下方固定顯示線上成員，可用名稱或 `#角色代碼` 搜尋，再以職業與等級篩選，往下捲動就持續載入。聊天室清單改為固定在桌機右欄最上方。聊天訊息的名稱後面加上角色代碼。點選訊息就能 tag 發言人，被 tag 的訊息以底色標示，沒在看的聊天室另以紅色顯示 tag 則數。每則訊息都帶畫面顯示的角色讓後端核對，其他分頁切換過角色時不送出，文字放回輸入框，再按一次以新的角色發言。
- 驗證：單元與元件測試 1415 項通過，首頁 JavaScript 約 196 KB（gzip，上限 200 KB）。以後端 `8591f3d` 和一次性 HTTPS、PostgreSQL、Redis 環境執行全套端對端測試，桌機、Android 與 iPhone 共 138 項通過，新增的案例包括以代碼搜尋線上成員、兩個瀏覽器互相 tag，以及其他分頁切換角色後的核對。五款主題都看得出 tag 與未讀的差別、點選訊息的標示，以及名單底部的載入中。
- 實作截圖：以固定資料重現核准畫面。線上成員（[桌機](f5.2/members-desktop.png)）、以代碼搜尋（[桌機](f5.2/search-desktop.png)）、往下捲動持續載入（[桌機](f5.2/loading-desktop.png)）、點選訊息 tag（[手機](f5.2/tag-mobile.png)、[桌機](f5.2/tag-desktop.png)）、tag 與未讀則數（[手機](f5.2/count-mobile.png)、[桌機](f5.2/count-desktop.png)）、被 tag 的訊息（[手機](f5.2/tagged-mobile.png)、[桌機](f5.2/tagged-desktop.png)）。
- 未完成／已知限制：真實手機的鍵盤、安全區與背景暫停連線尚未測試。tag 與未讀則數只記在目前的分頁，重新整理後從 0 開始，離線期間超過 100 則的 tag 不會計入。線上成員依後端每 10 秒更新一次的名單顯示，前端最多每 30 秒重讀。成員列要等私訊開放後才有「私訊」。改版稿尚未同步回 Penpot。
- 做了哪些小型決定：擁有者決定線上人數沿用連線數、線上成員固定在左側、聊天室固定在右側、不做收合，以及 tag 不彈出提示也不放進通知，改在聊天室以不同顏色顯示則數。登入後不論手機或桌機都會讀取並訂閱大廳聊天，才能計算 tag，未登入時維持第一次開啟才讀取。未讀則數包含 tag 自己的訊息。職業與等級的欄位名稱和視窗內的欄位相同，既有五個測試檔改為只在視窗內尋找，斷言沒有減少。`package.json` 加上 `sideEffects`，首頁才不會打包沒有用到的功能。畫面見[設計規範](../conventions/design.md#f52-桌機線上成員與聊天的-tag)，規則見[聊天](../flows/chat.md)與[私訊與線上成員](../flows/direct-messages.md)。
- 下一步：合併後開發 F2.3 通知中心。

## 2026-12-28 — F2.3 通知中心
- 分支／PR：`feat/F2.3-notification-center` → `develop`。
- 完成：桌機頂列新增鈴鐺，點開後在目前的頁面上展開通知，手機在底部的「通知」分頁查看。清單依日期分組，往下捲動就讀取下一頁。點選通知就標為已讀並前往房間，房間已關閉時留在原畫面說明。可以全部已讀與全部清除。未讀數以後端為準，收到通知時自動更新。桌機的聊天室清單改為固定顯示，沒有隊伍或未登入時只列出大廳聊天。
- 驗證：單元與元件測試 1513 項通過，首頁 JavaScript 約 199.0 KB（gzip，上限 200 KB）。以後端 `8591f3d` 和一次性 HTTPS、PostgreSQL、Redis 環境執行全套端對端測試，桌機、Android 與 iPhone 共 144 項通過，新增的案例包括頁面開著時收到通知、前往房間、全部已讀與清除，以及房間關閉後的說明。五款主題與 320 寬度都沒有嚴重的無障礙問題。
- 實作截圖：以固定資料重現核准畫面。通知清單（[手機](f2.3/list-mobile.png)、[桌機](f2.3/list-desktop.png)）、房間已關閉（[手機](f2.3/closed-mobile.png)、[桌機](f2.3/closed-desktop.png)）、沒有通知（[手機](f2.3/empty-mobile.png)、[桌機](f2.3/empty-desktop.png)）、未登入（[手機](f2.3/signin-mobile.png)、[桌機](f2.3/signin-desktop.png)）。
- 未完成／已知限制：後端尚未在通知附上隊伍與公會名稱，目前只顯示說明與時間，截圖中的名稱是固定資料。後端的未讀數包含已移除的 `chat.mentioned`，約 2027-01-04 前可能大於清單上的未讀則數，按「全部已讀」後歸零。公會通知在公會頁面開放前只標為已讀。真實手機的安全區與背景暫停連線尚未測試。首頁 JavaScript 剩約 1.0 KB。改版稿尚未同步回 Penpot。
- 做了哪些小型決定：擁有者決定不做單筆刪除、「全部清除」不另外詢問、桌機不設獨立的通知頁面，以及桌機的聊天室清單固定顯示。後端只能刪除已讀的通知，因此全部清除會先標為已讀。通知只保留 7 天，不使用虛擬捲動，已更新[依賴決策](../decisions/supplementary-dependencies.md)。「全部清除」會一併刪除閒置提醒，按「稍後」後清除就不再詢問，收到最後提醒時才會再問。清除後無法復原，因此通知的讀取、全部已讀與全部清除都要先成功讀到同一個帳號，身分讀不到時不送出，也不顯示先前的清單，只提供重試。大廳的短暫提示與帳號選單的收合改為共用元件，行為不變。隊長收到入隊通知後鈴鐺也有未讀數，既有的聊天端對端測試改為只檢查聊天的未讀。畫面見[設計規範](../conventions/design.md#f23-通知中心)，規則見[站內通知](../flows/notifications.md)。
- 下一步：後端在通知附上隊伍與公會名稱後，同步契約並驗收。

## 2026-12-28 — F2.3 通知的隊伍與公會名稱
- 分支／PR：`feat/F2.3-notification-names` → `develop`。
- 完成：後端契約同步到 `515bced`，通知的 `data` 改成依類型定義，並帶事件發生當下的隊伍與公會名稱。前端原本就會顯示有名稱的通知，因此畫面與產品程式的行為不變。通知的端對端測試改為檢查後端實際提供的名稱，不再替換回應內容。
- 驗證：單元與元件測試 1513 項通過，首頁 JavaScript 維持約 199.0 KB（gzip，上限 200 KB）。以後端 `515bced` 和一次性 HTTPS、PostgreSQL、Redis 環境執行全套端對端測試，桌機、Android 與 iPhone 共 144 項通過。
- 未完成／已知限制：後端部署這個版本前建立的通知沒有名稱，保留 7 天後清除。公會通知的名稱只以固定資料測試，因為公會頁面尚未開放。
- 做了哪些小型決定：契約定義了 `data` 後仍在讀取時檢查格式，後端先新增類型或原因時不影響整份清單。規則見[站內通知](../flows/notifications.md)。
- 下一步：依 Roadmap 開發下一個未完成項目。加入首頁的功能要先處理大小上限。

## 2026-12-28 — F2.5 角色更新
- 分支／PR：`feat/F2.5-character-updated` → `develop`。
- 完成：在其他裝置或分頁修改、停用或刪除自己的角色後，頂列、會員選單、大廳列表、目前房間的席位與聊天訊息自動更新，不必重新整理。另外修正三個問題：剛開啟網站就入隊時，聊天室清單要等下次重讀才出現該隊。離隊後重讀失敗時，已離開的隊伍仍留在清單。訊息抵達的順序顛倒時，看過的訊息多算一則未讀。
- 驗證：單元與元件測試 1528 項通過，首頁 JavaScript 約 199.0 KB（gzip，上限 200 KB）。以後端 `515bced` 和一次性 HTTPS、PostgreSQL、Redis 環境執行全套端對端測試，桌機、Android 與 iPhone 共 147 項通過，新增的案例由 API 改名後，檢查已開啟的頁面自動更新。
- 未完成／已知限制：後端只通知角色本人，其他人的畫面要等下次重讀才更新。聊天只能重讀最近 100 則，這 100 則都沒有該角色時，更早的訊息仍顯示原名。剛開啟網站、`/me` 或聊天紀錄第一次讀取還沒完成時改名，要等下次重讀才更新。首頁 JavaScript 剩約 1.0 KB。真實裝置在背景時的更新尚未測試，只以固定資料模擬。
- 做了哪些小型決定：收到事件後重讀，不直接寫入事件的內容，因為事件沒有頭像版本。聊天與房間只在有這個角色時重讀，減少請求。線上成員由後端另外通知，不重複處理。規則見[角色管理](../flows/characters.md)。
- 下一步：依 Roadmap 開發下一個未完成項目。F3.8 要先核准畫板。

## 2026-12-28 — 整理 AI 審查留下的 Issue
- 分支／PR：`claude/epic-yalow-815ae5` → `develop`。
- 完成：逐一核對 39 張 Issue，修正仍成立的 8 張，其餘已由先前的 PR 處理、不成立或不需要修正，逐張說明原因後關閉。聊天室清單的隊伍名稱與未讀、tag 則數之間加上分隔，螢幕閱讀器不會把名稱結尾的數字和則數連在一起，畫面不變。
- 驗證：分頁回到前景的測試加上聊天訊息與房間席位，契約來源的測試加上 `sha256` 格式。兩者都以改壞程式確認會失敗。
- 未完成／已知限制：本機沒有可用的 Docker，端對端測試由 CI 執行。
- 做了哪些小型決定：目前角色不在隊時的規則拆成〔後端〕與〔前端〕，前端不預檢，見[聊天](../flows/chat.md)。Roadmap 說明已完成項目下未勾選的子項仍是待辦。工作紀錄只能追加，舊紀錄的用詞不修改。
- 下一步：依 Roadmap 開發下一個未完成項目。

## 2026-12-29 — F3.8 我的隊伍、待審申請、參與歷史
- 分支／PR：`feat/F3.8-my-parties` → `develop`。
- 完成：導覽的「隊伍」開放，下方分成「我的隊伍」「我的申請」「參與紀錄」。我的隊伍依即時、預約與最近關閉分組，包含隱藏中的房間。我的申請可以在卡片上直接取消，件數顯示在分頁名稱旁。參與紀錄依日期列出最近 7 天，標示在隊中、已關閉或已離隊。三個分頁都能建立房間，也會隨即時事件自動更新。已關閉的房間頁改為「回到紀錄」。桌機頂列不再顯示在線連線數，「線上成員」標題旁的數字加上「位」。
- 驗證：單元與元件測試 1598 項通過，首頁 JavaScript 約 199.4 KB（gzip，上限 200 KB）。以後端 `5a12952` 和一次性 HTTPS、PostgreSQL、Redis 環境執行全套端對端測試，桌機、Android 與 iPhone 共 153 項通過，新增的案例包括取消申請、申請被接受、房間隱藏後改名、房間關閉與被踢出後，畫面不重新整理就更新。
- 實作截圖：以固定資料重現核准畫面。我的隊伍（[手機](f3.8/mine-mobile.png)、[桌機](f3.8/mine-desktop.png)）、我的申請（[手機](f3.8/apply-mobile.png)、[桌機](f3.8/apply-desktop.png)）、取消申請（[手機](f3.8/withdraw-mobile.png)、[桌機](f3.8/withdraw-desktop.png)）、參與紀錄（[手機](f3.8/history-mobile.png)、[桌機](f3.8/history-desktop.png)）、已經看不到的房間（[手機](f3.8/gone-mobile.png)、[桌機](f3.8/gone-desktop.png)）、沒有隊伍（[手機](f3.8/empty-mobile.png)、[桌機](f3.8/empty-desktop.png)）、未登入（[手機](f3.8/guest-mobile.png)、[桌機](f3.8/guest-desktop.png)）。
- 未完成／已知限制：關團後的私訊入口於 F5.2 加入。「線上成員」旁的數字仍是在線連線數，包含沒有登入的連線與同一人的多個分頁，要顯示實際人數需後端另外提供。在其他裝置加入隊伍或送出申請時沒有事件，回到前景或重連後才更新。申請人收不到房間隱藏期間的變動，等下次重讀才更新。寬度 1024 px 時房間卡的名稱會被擠壓，大廳原本就有這個問題，這次沒有處理。首頁 JavaScript 只剩約 0.5 KB。真實手機尚未測試。改版稿尚未同步回 Penpot。
- 做了哪些小型決定：首頁超過大小上限，因此把首頁用不到的文案移到 `page-copy.ts`，內容不變。不認得的 `view` 當成我的隊伍。桌機導覽沒有選取的項目使用一般文字色，才能和還沒開放的「公會」區分。寬度未滿 1280 px 的桌機，申請卡沿用手機的排版。因需求改變而修改的既有測試：在線人數的位置與單位、已關閉房間頁的按鈕。畫面見[設計規範](../conventions/design.md#f38-我的隊伍我的申請與參與紀錄)，規則見[建房與房內管理](../flows/party-room.md)與[找房與加入](../flows/party-join.md)。
- 下一步：F3 已完成，依 Roadmap 開發 F4。F4 要先補齊並核准公會的畫板。

## 2026-12-29 — F4.1 公會規格與內建圖示
- 分支／PR：`feat/F4.1-guilds`，尚未開 PR。
- 完成：定案公會列表、公會首頁、建立、設定與解散的規則，寫進[公會流程](../flows/guild.md)、[模組文件](../modules/guild.md)與[設計規範](../conventions/design.md#f41-公會列表公會首頁建立與設定)。從舊專案搬來 32 款公會圖示，內容和原檔完全相同。預設盾徽原圖為 2048 × 2048，去除背景雜線後縮成 160 × 160。
- 未完成／已知限制：功能程式尚未開始，改版畫面待擁有者核准。契約沒有寫明 `icon_version` 的算法，前端依目前後端的行為以 SHA-256 比對，已列入 Roadmap「待後端定案」。YouTrack 的 `OS-14`、`OS-15`、`OS-37` 仍是上傳圖檔的舊規則，尚未同步。改版稿尚未同步回 Penpot。
- 做了哪些小型決定（已寫進哪份文件）：擁有者決定公會圖示全部使用內建圖示，不提供上傳，也不設定人數上限與等級，公會首頁的「主要成員」只列會長與幹部（公會流程）。公會介紹改為純文字，字數以看得到的 2000 字計算，取代原本的原文 4000 字（公會流程）。畫面不讀取後端的公會圖檔，無法辨認的圖示顯示預設盾徽（資安規範）。
- 下一步：核准畫面後，在同一個分支開發 F4.1。

## 2026-12-29 — F4.1 公會列表、首頁、建立、設定與解散
- 分支／PR：`feat/F4.1-guilds` → `develop`。
- 完成：從主導覽進入公會，會員可在已加入清單查看職務，再從探索清單搜尋及篩選公會。公會首頁顯示介紹、會長與幹部。建立與設定共用表單，圖示提供預設盾徽和 32 款內建圖示。解散公會必須再次確認。已同步 YouTrack 的 OS-14、OS-15、OS-16、OS-37。
- 驗證：`pnpm check` 通過，66 個檔案共 1,696 項測試，首頁 gzip 後 199,812 位元組。首次平行執行 12 項失敗，改為逐檔執行全部通過。隔離環境對接後端 `5a12952` 跑 `pnpm test:e2e`，桌機、Android、iPhone 模擬共 168 項通過。以本機測試資料擷取 1440 × 960、390 × 844 的畫面。
  - 公會首頁 [桌機](f4.1/home-desktop.png)／[手機](f4.1/home-mobile.png)
  - 公會列表 [桌機](f4.1/list-desktop.png)／[手機](f4.1/list-mobile.png)
  - 公會設定 [桌機](f4.1/settings-desktop.png)／[手機](f4.1/settings-mobile.png)
  - 解散確認 [桌機](f4.1/disband-desktop.png)／[手機](f4.1/disband-mobile.png)
  - 建立公會 [桌機](f4.1/create-desktop.png)／[手機](f4.1/create-mobile.png)
  - 選擇圖示 [桌機](f4.1/icons-desktop.png)／[手機](f4.1/icons-mobile.png)
  - 未登入 [桌機](f4.1/guest-desktop.png)／[手機](f4.1/guest-mobile.png)
  - 沒有結果 [桌機](f4.1/empty-desktop.png)／[手機](f4.1/empty-mobile.png)
- 未完成／已知限制：改版稿尚未同步回 Penpot，依已核准的[設計規範](../conventions/design.md#f41-公會列表公會首頁建立與設定)驗收。契約尚未明定圖示版本算法，沿用 SHA-256 比對。主要成員資料沒有角色頭像版本，顯示名稱首字。
- 做了哪些小型決定：點主導覽的「公會」回列表，首頁右側只對會長顯示「公會設定」。設定內「解散公會」沿用次要按鈕並保留紅字，再次確認才用紅底。身分與權限重讀失敗時可在原視窗重試，確認仍有權限後接續草稿（[公會流程](../flows/guild.md)）。同源分頁變更身分與送出公會表單時若發生衝突，提示重試，不排隊。PIN 送出前無法確認身分時，提示未送出，重試僅確認身分。重讀身分時遇到重試，確認換人後重建連線（[身分模組](../modules/identity.md)）。房間與 Discord 回呼頁的專用文案及 Discord 回呼請求按需載入，讓首頁維持在大小上限內。
- 下一步：F4.2 三種入會方式、入會審核、成員職務、轉讓與離會。

## 2026-12-29 — F4.2 入會、審核與成員管理
- 分支／PR：`feat/F4.2-guild-members` → `develop`。
- 完成：從公會首頁直接加入、輸入密碼或申請入會。完整名單先列會長與幹部，接著依原順序列出一般成員與加入時間。會長與幹部可接受或婉拒申請，依權限移除成員。會長可升降職務或轉讓會長。轉讓、移除和離會都須再次確認。已同步 YouTrack 的 OS-14、OS-16。
- 驗證：`pnpm check` 通過，69 個檔案、1,789 項測試，首頁 JavaScript 經 gzip 後 199,822 位元組。依固定契約 `5a12952` 在本機獨立 HTTPS 環境執行 `pnpm test:e2e`，桌機、Android 和 iPhone 各 61 項，合計 183 項全數通過。桌機、Android 與 iPhone 模擬環境分別通過三種入會、職務變更、幹部先處理申請及會長置頂的測試，跨頁去重另以元件測試驗證。未使用實機。以本機測試資料擷取 1440 × 960、390 × 844 的畫面。
  - 會長檢視成員 [桌機](f4.2/members-desktop.png)／[手機](f4.2/members-mobile.png)
  - 一般成員檢視名單 [桌機](f4.2/member-desktop.png)／[手機](f4.2/member-mobile.png)
  - 轉讓會長 [桌機](f4.2/transfer-desktop.png)／[手機](f4.2/transfer-mobile.png)
  - 移除成員 [桌機](f4.2/kick-desktop.png)／[手機](f4.2/kick-mobile.png)
  - 密碼錯誤 [桌機](f4.2/password-desktop.png)／[手機](f4.2/password-mobile.png)
  - 申請待審 [桌機](f4.2/pending-desktop.png)／[手機](f4.2/pending-mobile.png)
  - 審核入會 [桌機](f4.2/review-desktop.png)／[手機](f4.2/review-mobile.png)
  - 婉拒申請 [桌機](f4.2/reject-desktop.png)／[手機](f4.2/reject-mobile.png)
- 未完成／已知限制：後端未提供本人待審查詢，待審提示限同一帳號在當前頁面查看。重進頁面後再次申請，由後端沿用同一筆申請。沒有可核對的角色頭像版本，使用名稱首字。改版稿尚未同步回 Penpot。
- 做了哪些小型決定：完整名單入口放在「主要成員」右側。職務變動或訂閱被撤銷時收起受限操作，重新確認會籍。主動離會若先收到撤銷通知，等離會結果決定導向。503 附等待秒數時和 429 一樣倒數，分頁受限後重試時重讀首批資料。送出前核對身分和操作對象，結果不明時沿用同一冪等鍵與內容（[公會流程](../flows/guild.md)）。同時讀取公會資料時共用身分檢查，PIN 表單按需載入（[身分模組](../modules/identity.md)）。
- 下一步：F4.3 公會公告與公會聊天。

## 2026-12-30 — F4.3 公會分頁、公告與公會聊天
- 分支／PR：`feat/F4.3-guild-announcements-chat` → `develop`。已同步 [後端 PR #217](https://github.com/tian841224/oneshort-backend/pull/217) 合併後的契約 `9ae2c71`，公告刪除的授權調整未改動欄位。
- 完成：手機和桌機共用「介紹」「公告」「成員」與會長專用的「設定」分頁。成員預設看到公告，可逐則展開。會長與幹部可發表、置頂、逐則確認刪除同公會的公告。會長可編輯全部公告，幹部只能編輯自己的標題與內文。從全站聊天室清單選取公會才切換對話，各自保留草稿和未讀。已更新 YouTrack OS-15、OS-17。
- 驗證使用本機 HTTPS 後端，Chromium 桌機、Android 與 WebKit iPhone 模擬環境共通過 `@guild` 51 項與 `@notification` 6 項端對端測試。公會、聊天、通知、身分和即時連線相關 Vitest 共 585 項通過。
  - 公告以 Tab、Enter 和空白鍵展開與收合，幹部降職時關閉刪除確認，復職後要重新選取並確認。即使漏收推播，修改前仍要重讀職務和最新內容。讀取待審清單、婉拒申請或訂閱幹部房時若遭拒絕，立即清除舊操作。
  - 直接打開公會設定時延遲已加入清單，核對完成前不能編輯或解散。重連或重試後仍是同一次會籍才恢復草稿。模擬儲存成功但回覆遺失，核對結果時沿用相同內容與請求鍵。連續改名不會排定重複查詢而中斷解散。若送出前另有新查詢，則顯示提示，等再次確認才送出。解散成功只讓原帳號的原頁面返回列表。
  - 公會頁即使尚未載入聊天室也能核對會籍。非成員的空清單已核對後，載入聊天室時的背景更新不會中斷入會申請。在另一台裝置離會再加入後，舊草稿、離會及公告刪除確認不會恢復。詳情與清單先後回覆、舊離會回覆較晚到達、身分核對期間清單又開始更新時，都不會送出舊操作或取消新會籍的查詢。
  - 跨分頁通知和切回前景時先暫停重送。入會審核通知觸發的背景更新保留輸入焦點及同一連線的回覆。核對後沿用原訊息編號和限流期限。另驗證跨聊天室未讀數、返回介紹分頁和載入歷史失敗後的閱讀位置。
  - 從聊天室進入公會頁後，取消背景查詢或重建已加入清單，都不會提前重送到期的訊息。確認為同一次入會和相同角色後才重送一次。身分查詢失敗後重新取得清單，若已降職，即使隨後復職也不會恢復舊的刪除確認。
  - 測試身分畫面涵蓋 1440 × 960、390 × 844 和 [320 × 640](f4.3/home-narrow.png)。
  - 公告分頁 [桌機](f4.3/board-desktop.png)／[手機](f4.3/board-mobile.png)
  - 公會介紹 [桌機](f4.3/intro-desktop.png)／[手機](f4.3/intro-mobile.png)
  - 成員名單 [桌機](f4.3/members-desktop.png)／[手機](f4.3/members-mobile.png)
  - 會長設定 [桌機](f4.3/settings-desktop.png)／[手機](f4.3/settings-mobile.png)
  - 編輯公告 [桌機](f4.3/edit-desktop.png)／[手機](f4.3/edit-mobile.png)
  - 幹部檢視會長公告 [桌機](f4.3/officer-desktop.png)／[手機](f4.3/officer-mobile.png)
  - 幹部確認刪除會長公告 [桌機](f4.3/delete-desktop.png)／[手機](f4.3/delete-mobile.png)
  - 從聊天室清單開啟公會對話 [桌機](f4.3/chat-desktop.png)／[手機](f4.3/chat-mobile.png)
- 未完成／已知限制：依核准的 A 版與後續調整實作，尚未回寫 Penpot，未使用實機。隊伍與行事曆屬下一階段。
- 做了哪些小型決定：公會頁不另設聊天按鈕或分頁。設定在分頁內編輯，圖示與解散確認沿用對話框。公會聊天送出文字與換行，不開放 tag（[公會](../flows/guild.md)、[聊天](../flows/chat.md)）。並行的會籍讀取共用身分核對，背景核對同一會員不重複啟用已讀取的角色清單（[身分模組](../modules/identity.md)）。
- 下一步：F4.4 公會隊伍與公會行事曆。

## 2026-12-30 — F4.3 公會公告與聊天複審

- 分支／PR：`feat/F4.3-guild-announcements-chat`，目標 `develop`。
- 完成：補測未載入聊天室時的身分重試、公會歷史重讀與翻頁的兩種回覆順序，以及連續切回前景期間跨分頁換帳號。桌機、Android 與 iPhone 模擬環境的公會社群及通知情境共 33 項通過。
- 未完成／已知限制：未使用實機。沿用核准的分頁配置與既有驗收截圖，尚未回寫 Penpot。
- 做了哪些小型決定：身分重試期間先收起受限內容，保留首次讀取時的訪客建會引導。沒有身分快取時，連續切回前景會取消較早的請求。公會聊天重讀時保留已完成的翻頁進度（[公會](../modules/guild.md)、[身分](../modules/identity.md)、[訊息](../modules/messaging.md)）。
- 下一步：合併後核對 F4.4 公會隊伍與公會行事曆的前置條件。

## 2026-12-31 — F4.4 隊伍權限與讀取倒數

- 本階段在 `fix/F4.4-party-access-retry` 工作，尚未開 PR。
- 已完成隊伍失權清除、受保護房間重開核對、單席儲存前核對與跨入口共用讀取期限。首頁大小改為開發參考，保留檔案與路徑檢查。`pnpm check` 通過 77 檔 2,205 例。HTTPS 瀏覽器首輪通過 187／189，修正通知時序並分開測試用房主後，重跑受影響的 72 例全部通過。其餘 117 例沿用首輪結果。
- 尚未完成獨立複審與 CI。手機使用 Android 和 iPhone 模擬環境，未用實機。F4.4 保持未完成。
- [進房](../flows/party-join.md)與[房間](../flows/party-room.md)已記錄權限核對與重新讀取的時機。未送出的內容不要求保存。現有公開建隊流程維持原狀。
- 下一步依序完成權限與讀取期限、建隊手動重試、公會專屬隊伍與行事曆。每批合併後再交付下一批。

## 2026-12-31 — F4.4 隊伍權限與讀取期限複驗

- 在 `fix/F4.4-party-access-retry` 補齊公開房角色、隊聊身分、進房撤權、關房資格和隊聊歷史讀取期限的檢查。
- `pnpm check` 通過 77 檔 2,215 例。桌機 Chromium、Android 模擬與 iPhone WebKit 模擬都通過撤銷資格和跨入口讀取倒數，共 6 例。[桌機倒數](f4.4/access/countdown-desktop.png)、[手機倒數](f4.4/access/countdown-mobile.png)、[桌機我的隊伍](f4.4/access/mine-desktop.png)、[手機我的隊伍](f4.4/access/mine-mobile.png)皆使用本機測試資料。
- 尚待複審和 CI。未在手機實機或正式環境驗證。後續建隊與公會功能分批交付，F4.4 保持未完成。

## 2026-12-31 — F4.4 關房後的資格核對

- `fix/F4.4-party-access-retry` 已修正關房後核對遭拒和確認已離隊的處理。舊讀取不再恢復受限資料，已關閉的核對結果不寫回房間。
- `pnpm check` 通過 77 檔 2,221 例。桌機與兩種手機模擬環境的 72 個相關瀏覽器案例皆通過。另在隔離副本模擬兩種關房核對回覆和讀取限制，6 個案例皆通過。未使用實機或正式環境。
- 下一步為完整複審與 PR 檢查。建隊和公會功能另行交付，F4.4 保持未完成。

## 2026-12-31 — F4.4 失權前送出的讀取

- 分支／PR：`fix/F4.4-party-access-retry`，尚未開 PR。
- 完成：失權前送出、之後才收到的房間、清單、紀錄與公會會籍改為收到回覆後比對，含有失去的資格就不採用並重讀，不再依當時已知的房間取消。隊伍與隊聊的讀取期限屆滿後自動補讀一次。關房無法確認但仍可管理時留在房間說明。`pnpm check` 通過 78 檔 2,271 例。桌機 Chromium、Android 與 iPhone 模擬環境的 228 個瀏覽器案例全部通過。
- 未完成／已知限制：尚待複審與 CI，未使用實機或正式環境。公會列表、會籍、公告與成員名單受限後仍由使用者重試。
- 做了哪些小型決定（已寫進哪份文件）：共用的比對函式見[後端契約慣例](../conventions/backend-contract.md)，補讀規則見[進房](../flows/party-join.md)，關房說明見[房間](../flows/party-room.md)。
- 下一步：合併後處理建隊手動重試，再處理公會專屬隊伍與行事曆。F4.4 保持未完成。

## 2027-01-01 — F4.4 失去資格時先收起房間

- 分支／PR：`fix/F4.4-party-access-retry`，尚未開 PR。
- 完成：失去房間的任一項資格時先收起整間房，重讀後照後端的回覆顯示。撤銷通知、降職、待審清單或關房遭拒、離隊成功都用同一個處理。已送出的操作不因撤銷通知中斷，照後端的結果進入房間或說明原因。關房核對受限時，期滿自動重讀房間。`pnpm check` 通過 79 檔 2,311 例。桌機 Chromium、Android 與 iPhone 模擬環境的 234 個瀏覽器案例全部通過。
- 未完成／已知限制：尚待複審與 CI，未使用實機或正式環境。重讀受限期間看不到房間，也不能離隊，要等倒數結束。
- 做了哪些小型決定（已寫進哪份文件）：收起與已送出操作的規則見[進房](../flows/party-join.md)，編輯中斷的說明見[房間](../flows/party-room.md)，共用處理見[隊伍模組](../modules/party.md)。
- 下一步：合併後處理建隊手動重試，再處理公會專屬隊伍與行事曆。F4.4 保持未完成。

## 2027-01-01 — F4.4 房間的失權判斷集中到一處

- 分支／PR：`fix/F4.4-party-access-retry`，尚未開 PR。
- 完成：帶房間編號的讀取、寫入與隊聊歷史都由同一個入口送出。後端拒絕若代表失去資格，就一起收起房間、作廢較早的讀取並依期限重讀。申請已處理、隊員已離隊等拒絕不收起房間。操作視窗與結果由房間頁保存，視窗隨房間收起後仍會說明成功或失敗。新增的測試會比對後端契約，之後新增的房間 API 沒有接上就失敗。大廳的篩選視窗改回隨頁面載入，關閉後鍵盤焦點回到「篩選」。`pnpm check` 通過 81 檔 2,475 例。桌機 Chromium、Android 與 iPhone 模擬環境的 237 個瀏覽器案例全部通過。
- 未完成／已知限制：尚待複審與 CI，未使用實機或正式環境。所有測試同時執行時，偶爾有一例等不到開頁後的第一個元素（等待上限 1 秒），每次不同，單獨重跑都通過。改動前的版本也會發生，耗時沒有增加。
- 做了哪些小型決定（已寫進哪份文件）：唯一入口與結果說明的分工見[隊伍模組](../modules/party.md)，哪些拒絕不收起房間見[進房](../flows/party-join.md)，關房與單席儲存的說明見[房間](../flows/party-room.md)。
- 下一步：合併後處理建隊手動重試，再處理公會專屬隊伍與行事曆。F4.4 保持未完成。

## 2027-01-01 — F4.4 離隊與降職的收起方式

- 分支／PR：`fix/F4.4-party-access-retry`，尚未開 PR。
- 完成：離隊或移除分身後，不論是否還有其他角色在隊，一律先收起房間和隊聊，重讀後恢復。同一次降職不論由推播、幹部房撤銷、公會詳情或會籍清單先得知，都只收起一次，復職後再降職仍會收起。`pnpm check` 通過 81 檔 2,485 例。桌機 Chromium、Android 與 iPhone 模擬環境的 240 個瀏覽器案例全部通過。
- 未完成／已知限制：尚待 CI，未使用實機或正式環境。還有其他角色在隊時，離隊後畫面會短暫收起再恢復。
- 做了哪些小型決定（已寫進哪份文件）：離隊規則見[房間](../flows/party-room.md)，降職規則見[進房](../flows/party-join.md)，共用處理見[隊伍模組](../modules/party.md)與[公會模組](../modules/guild.md)。
- 下一步：合併後處理建隊手動重試，再處理公會專屬隊伍與行事曆。F4.4 保持未完成。

## 2027-01-02 — 首頁 JavaScript 大小改為開發參考值

- 分支／PR：`chore/home-size-report` → `develop`，[PR #102](https://github.com/tian841224/oneshort-frontend/pull/102) 已合併。
- 完成：首頁 JavaScript 大小只在檢查時輸出，不再設上限。改為檢查首頁有沒有混入 DOMPurify 與 Tiptap。`fix/F4.4-party-access-retry` 已更新到合併後的 `develop`，大小檢查與相關文件以 `develop` 為準，`pnpm check` 通過 81 檔 2,492 例。
- 未完成／已知限制：react-markdown 與 `/admin/*` 有沒有混入首頁沒有自動檢查。
- 做了哪些小型決定（已寫進哪份文件）：理由與替代檢查見[首頁 JavaScript 大小只供參考](../decisions/home-javascript-size.md)。
- 下一步：交付 F4.4 隊伍權限與讀取期限，再處理建隊手動重試。

## 2027-01-02 — F4.4 登入與帳號狀態的拒絕

- 分支／PR：`fix/F4.4-party-access-retry` → `develop`，[PR #103](https://github.com/tian841224/oneshort-frontend/pull/103)。
- 完成：專案擁有者確認，房間的讀取或操作因登入失效、帳號遭封禁或需要會員身分被拒時，也先收起整間房。自動修正曾改成不收起，已還原並補上測試。後端以封禁或會員身分為由拒絕讀取時，不收起會留著舊內容與管理按鈕。登入視窗照常開啟，之後真正降職仍會收起。
- 未完成／已知限制：F4.4 保持未完成。未使用實機或正式環境。
- 做了哪些小型決定（已寫進哪份文件）：規則見[進房](../flows/party-join.md)，處理位置見[隊伍模組](../modules/party.md)與[公會模組](../modules/guild.md)。
- 下一步：合併後處理建隊手動重試，再處理公會專屬隊伍與行事曆。

## 2027-01-02 — F4.4 隊伍操作送出前的身分核對

- 分支／PR：`fix/F4.4-party-operation-identity` → `develop`。
- 完成：快速加入、離開看房與關房會在送出前重新核對帳號。快速加入也核對角色。管理資格失效時，尚未送出的分身選角與移除作廢，已送出則依後端回覆處理。
- 未完成／已知限制：F4.4 保持未完成。未使用實機或正式環境。
- 做了哪些小型決定（已寫進哪份文件）：[進房](../flows/party-join.md)和[隊伍房間](../flows/party-room.md)區分等待核對與已送出的處理方式。[隊伍模組](../modules/party.md)說明重試與撤銷的處理位置。
- 下一步：處理建隊手動重試，以及閒置提醒和通知清單的讀取等待期限。

## 2027-01-02 — F4.4 建隊手動重試

- 分支／PR：`fix/F4.4-create-party-retry` → `develop`。
- 完成：後端已建好房間但回應中斷、不完整或缺少編號時，留在原視窗說明連線失敗，再按一次「建立房間」會進入同一間。暫時讀不到本人的角色時，席位照最後讀到的角色顯示並送出，由後端檢查。建立房間與快速加入共用同一段回應處理，不以錯誤種類判斷，Safari 讀到不完整的內容時也會沿用冪等鍵。`pnpm check` 通過 81 檔 2,601 例。桌機 Chromium、Android 與 iPhone 模擬環境的 243 個瀏覽器案例全部通過。畫面見[桌機](f4.4/create-retry/failed-desktop.png)、[手機](f4.4/create-retry/failed-mobile.png)。
- 未完成／已知限制：F4.4 保持未完成。後端拒絕分身時不指出是第幾席，畫面只說明原因。建立角色在 Safari 有相同的判斷問題，申請與審核的回應中斷時也會顯示未預期的錯誤，都不會重複寫入，記在[已知問題](../known-issues.md)。未使用實機或正式環境。
- 做了哪些小型決定（已寫進哪份文件）：規則見[房間](../flows/party-room.md)，處理位置見[隊伍模組](../modules/party.md)。
- 下一步：處理公會專屬隊伍與行事曆。

## 2027-01-02 — F4.4 公會專屬隊伍

- 分支／PR：`feat/F4.4-guild-party` → `develop`。
- 完成：公會頁新增「隊伍」分頁，成員可以查看、建立與進入本會專屬的隊伍，其他人讀不到。房間頁支援公會隊伍：沒有看房，成員直接從空位加入。會長與幹部可以管理會內的隊伍，不是隊長時照一般成員的規則入隊。`pnpm check` 通過 82 檔 2,656 例。桌機 Chromium、Android 與 iPhone 模擬環境的全部 255 個瀏覽器案例，254 個通過。另 1 個是公會設定的既有案例，在 Android 模擬環境按「核對結果」時剛好還在重讀公會，畫面依規則要求再確認一次，三種環境各重跑 8 次都通過。畫面：清單（[桌機](f4.4/guild-party/list-desktop.png)、[手機](f4.4/guild-party/list-mobile.png)）、沒有隊伍（[桌機](f4.4/guild-party/empty-desktop.png)、[手機](f4.4/guild-party/empty-mobile.png)）、讀取失敗（[桌機](f4.4/guild-party/failed-desktop.png)、[手機](f4.4/guild-party/failed-mobile.png)）、建立（[桌機](f4.4/guild-party/create-desktop.png)、[手機](f4.4/guild-party/create-mobile.png)）、建立時連線失敗（[桌機](f4.4/guild-party/create-failed-desktop.png)、[手機](f4.4/guild-party/create-failed-mobile.png)）、密碼錯誤（[桌機](f4.4/guild-party/password-desktop.png)、[手機](f4.4/guild-party/password-mobile.png)）、房間頁（[桌機](f4.4/guild-party/room-desktop.png)、[手機](f4.4/guild-party/room-mobile.png)）、[320 px 手機的會長分頁](f4.4/guild-party/list-narrow.png)。
- 未完成／已知限制：公會行事曆另開 PR，F4.4 保持未完成。遭拒後的重讀比入隊慢時，畫面可能暫時顯示未入隊，公開隊伍也有相同問題。重新連線後得知被移出另一個公會時，公會頁開著的密碼視窗也會關閉。兩項都記在[已知問題](../known-issues.md)。未使用實機或正式環境。
- 做了哪些小型決定（已寫進哪份文件）：擁有者於 2027-01-02 核准[畫面](../conventions/design.md#f44-公會隊伍)與以下規則：填寫建隊視窗時職務改變或收到其他分頁的身分通知就關閉且不保留內容，幹部不是隊長時照一般成員的規則入隊，載入下一頁遇到限流時收起整份清單。清單與建立見[公會](../flows/guild.md#公會隊伍)，進房與入隊見[進房](../flows/party-join.md#公會隊伍)，兩個模組的分工見[公會模組](../modules/guild.md)與[隊伍模組](../modules/party.md)。
- 下一步：公會行事曆。

## 2027-01-02 — F4.4 公會行事曆

- 分支／PR：`feat/F4.4-guild-calendar` → `develop`。
- 完成：公會頁新增「行事曆」分頁，成員可以查看本人本週與下週在本會的 BOSS 預約，按一場進入房間，其他人讀不到。週曆元件與日期運算放在共用層，供個人行事曆沿用。`pnpm check` 通過 84 檔 2,694 例。桌機 Chromium、Android 與 iPhone 模擬環境的全部 258 個瀏覽器案例在修正換週後的鍵盤焦點前通過，修正後重跑公會的 66 個案例也通過。核准的 10 張截圖逐像素比對，只有分頁底線相差 1 px，和已上線的公會隊伍一致。畫面：整週（[桌機](f4.4/guild-calendar/week-desktop.png)、[手機](f4.4/guild-calendar/week-mobile.png)）、選取一天（[桌機](f4.4/guild-calendar/day-desktop.png)、[手機](f4.4/guild-calendar/day-mobile.png)）、當天沒有預約（[桌機](f4.4/guild-calendar/day-empty-desktop.png)、[手機](f4.4/guild-calendar/day-empty-mobile.png)）、本週沒有預約（[桌機](f4.4/guild-calendar/empty-desktop.png)、[手機](f4.4/guild-calendar/empty-mobile.png)）、讀取失敗（[桌機](f4.4/guild-calendar/failed-desktop.png)、[手機](f4.4/guild-calendar/failed-mobile.png)）、[同一場有兩個角色](f4.4/guild-calendar/two-characters-mobile.png)、[320 px 手機的會長分頁](f4.4/guild-calendar/week-narrow.png)。
- 未完成／已知限制：分頁在前景開著跨過午夜時，下次讀取才換日。收到 `guild.match.assigned` 後更新行事曆於 F4.5 處理。未使用實機或正式環境。
- 做了哪些小型決定（已寫進哪份文件）：擁有者於 2027-01-02 核准[畫面](../conventions/design.md#f44-公會行事曆)、同一場有本人兩個角色時分成兩張卡，跨過午夜時下次讀取才換日，以及寬度小於 360 px 時日期按鈕可以窄於 44 px。規則見[公會行事曆](../flows/guild-matching.md#公會行事曆)，共用元件的用法見[公會模組](../modules/guild.md)。
- 下一步：F4.5 配對偏好、BOSS 設定與配對。

## 2027-01-02 — F4.4 歸納的五條開發規則

- 分支／PR：`docs/f44-rules` → `develop`。
- 完成：把 F4.4 審查中反覆出現的問題整理成五條跨功能規則：失去資格就撤下、只撤受影響的、舊回覆不蓋掉新狀態、倒數不因清除資料或重開畫面消失、沒收到結果不當成沒送出。每條都有適用範圍、例子與要測的兩面。另在[公會行事曆](../flows/guild-matching.md#公會行事曆)註明日期依裝置時鐘推算（[#112](https://github.com/tian841224/oneshort-frontend/issues/112)），行為維持現狀。只改文件，未執行程式測試。
- 未完成／已知限制：對照現行程式時發現角色與通知的寫入有兩處不符合第五條，不會多出資料，記在[已知問題](../known-issues.md)。
- 做了哪些小型決定（已寫進哪份文件）：規則只寫在[後端契約慣例](../conventions/backend-contract.md)，[測試規範](../conventions/testing.md)連結過去。寫入失敗不要求保留草稿，通知的倒數維持各自計算。
- 下一步：F4.5 配對偏好、BOSS 設定與配對。

## 2027-01-02 — 修正三個偶爾失敗的測試

- 分支／PR：`test/flaky-member-guild` → `develop`。
- 完成：修正 Discord 綁定、公會事件與另一個瀏覽器環境登入三個偶爾失敗的測試，原因都在測試的時序，正式程式不變。離會後直接讀取行事曆改為只接受 404 `GUILD_NOT_FOUND`（[#111](https://github.com/tian841224/oneshort-frontend/issues/111)）。`pnpm check` 通過 84 檔 2,694 例。桌機 Chromium、Android 與 iPhone 模擬環境的公會 66 個與身分 42 個瀏覽器案例全部通過。
- 未完成／已知限制：公會事件當初在 CI 的失敗沒有紀錄，不能確定是同一個原因。`identity-entry.test.tsx` 有兩處也在錯誤訊息出現後立刻點選單外面，沒有重現，因此沒有修改。在 16 核心、8 GB 記憶體的 Docker 主機執行 `pnpm check` 會因記憶體不足失敗，加上環境變數 `VITEST_MAX_WORKERS=4` 後通過。
- 做了哪些小型決定（已寫進哪份文件）：無。
- 下一步：F4.5 配對偏好、BOSS 設定與配對。
