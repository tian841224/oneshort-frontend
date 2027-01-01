# OneShort Frontend — AI Agent 開發規範（唯一規則入口）

> 本檔是本 repo 的唯一規則入口。開始任何任務前先讀本檔，再依下方路由讀相關文件。規則適用於本 repo 與由本 repo 建立的任何 worktree。

## 1. 這個 repo

OneShort 遊戲組隊平台的前端：Vite + React + TypeScript + TanStack Router（純 SPA，Feature-based 架構），部署在 Vercel，手機優先。

- 業務規則、授權與 API 契約由後端 API 最終決定；前端可以預檢簡單、穩定的規則來改善體驗，但不取代後端驗證。
- 業務規則與功能流程記在 [docs/flows/](docs/flows/README.md)（單一來源，每條標明〔後端〕、〔共用〕或〔前端〕）；模組文件（`docs/modules/`）不寫業務規則。
- 專案骨架已建立（F0.1），之後依 [Roadmap](docs/roadmap.md) 的順序開發。

## 2. 工作階段流程（每次開工、收工都照做）

**開工**

1. 讀本檔。
2. 讀 [docs/roadmap.md](docs/roadmap.md)，找出第一個未完成的項目；使用者另外指定項目時，以使用者為準。
3. 讀 [docs/progress/log.md](docs/progress/log.md) 的最後 3 筆紀錄，了解上一個工作階段停在哪裡、留下哪些決定。
4. 開始一個新的 Roadmap 項目時，依 [youtrack-sync](.agents/skills/youtrack-sync/SKILL.md) 只核對該項目對應的 YouTrack `OS` 議題與後端前置狀態（`https://tian.youtrack.cloud/issues/OS`）；同一項目的後續工作階段、只改文件或使用者另有指示時略過。若有差異，**以本 repo 為準並排程同步回 YouTrack**（若 YouTrack 有未收錄的新需求，先向使用者確認是否納入）。
5. 確認該里程碑的前置條件與待確認事項都已決定（Roadmap 的「待確認事項」）。還沒決定就停下來問使用者，不要自己決定。
6. 依 §3 路由讀文件。

**收工**

1. 依 [conventions/testing](docs/conventions/testing.md) 的改動對照表補齊測試並跑完指定指令：只改 `docs/`、`README.md` 免跑；只改測試只需確認改到的測試通過；其他變更至少跑 `pnpm check`，對照表要求時另跑端對端測試（§5）。
2. 對照 [完成的定義](docs/conventions/testing.md#invariants-and-gotchas)。
3. 在 Roadmap 勾選完成的項目；在 progress log **追加**一筆紀錄（格式見該檔開頭）。
4. 完成 Roadmap 項目或變更 `docs/flows/` 的業務規則時，依 [youtrack-sync](.agents/skills/youtrack-sync/SKILL.md) 同步 YouTrack `OS` 的議題進度與業務規則（寫入前先列清單確認，或依使用者指示直接同步）。
5. 回報：完成了什麼、檢查結果、YouTrack 同步狀態、是否需要後端配合（契約缺口、開放路由）、下一步。

## 3. 文件路由（只讀命中的）

| 任務 | 必讀 |
|---|---|
| 任何程式變更 | [architecture](docs/architecture.md) 的分層與放置規則、[conventions/feature-module](docs/conventions/feature-module.md) |
| 查詢模組定位、分類、契約範圍與開發內容 | [modules/README](docs/modules/README.md) 與對應模組檔（`docs/modules/<模組>.md`） |
| 查詢或變更業務規則、功能流程 | [flows/README](docs/flows/README.md) 與對應功能檔（`docs/flows/<功能>.md`） |
| 名詞定義、命名與文案用詞 | [glossary](docs/glossary.md) |
| 查詢 Penpot、設計、開發或驗收 UI | [penpot-design](.agents/skills/penpot-design/SKILL.md)（只用 `oneshort-design` 的 CLI 查詢與同步設計稿） |
| 畫面狀態（載入、空、錯誤、404、離線）、無障礙、效能 | [conventions/ui-quality](docs/conventions/ui-quality.md) |
| 新增依賴、選用套件、表單、Markdown、HTML、時間 | [conventions/tech-stack](docs/conventions/tech-stack.md) |
| 呼叫 API、處理錯誤、WebSocket、文字渲染、時間 | [conventions/backend-contract](docs/conventions/backend-contract.md) |
| CSP、網址與連結、機密、登入後導向、依賴安全 | [conventions/security](docs/conventions/security.md) |
| 測試、CI、完成的定義 | [conventions/testing](docs/conventions/testing.md) |
| 環境變數、本機啟動、Vercel 與分支部署 | [conventions/deployment](docs/conventions/deployment.md) |
| 渲染模式、瀏覽器抓資料、純 SPA 與靜態 CSP | [decisions/client-side-data](docs/decisions/client-side-data.md)、[decisions/spa-vite-tanstack-router](docs/decisions/spa-vite-tanstack-router.md) |
| API 型別、同步契約 | [decisions/contract-from-backend-openapi](docs/decisions/contract-from-backend-openapi.md) |
| 即時事件、查詢快取 | [decisions/realtime-query-invalidation](docs/decisions/realtime-query-invalidation.md) |
| 樣式、元件、響應式 | [decisions/ui-stack-mobile-first](docs/decisions/ui-stack-mobile-first.md) |
| 排工作、找下一個項目 | [roadmap](docs/roadmap.md)、[progress/log](docs/progress/log.md) |
| 同步 YouTrack `OS` 業務規則、需求與進度 | [youtrack-sync](.agents/skills/youtrack-sync/SKILL.md) |
| 本機啟動、收工、開 PR | [local](.agents/skills/local/SKILL.md)、[finish-task](.agents/skills/finish-task/SKILL.md)、[open-pr](.agents/skills/open-pr/SKILL.md) |

後端行為以 API 契約為準：`src/contract/`（由後端提供的 `api/openapi.json` 產生）、錯誤碼與即時事件。前端自己的實作規則以本 repo 的文件為準；本 repo 的文件不引用後端的文件、章節或編號，需要的後端行為直接寫成契約事實。

## 4. 鐵則

1. **後端是最終判斷，前端預檢只改善體驗**：業務規則依 `docs/flows/` 的標記分三層——〔後端〕只由後端判斷，前端只呈現回應、錯誤碼與後端回傳的能力欄位（例如 `is_leader`、`viewer`），複雜或常變的規則（排他、排序、配對、名額）都屬這層；〔共用〕後端驗證，前端也以 `rules.ts` 的純函式預檢、提早提示或停用操作，只限簡單穩定、可由契約資料直接判斷的條件，且 flows 文件要有具體例子、前端有對應測試；〔前端〕純互動與呈現規則。前端預檢與後端結果不同時一律以後端為準，並以後端行為修正 `rules.ts` 與 flows 文件。欄位格式（必填、長度、範圍）屬〔共用〕，限制值以契約為準。
2. **純 SPA、資料只在瀏覽器抓**：前端打包為靜態檔部署，不設前端應用伺服器、不代理後端請求；所有資料（含公開的 catalog）一律由瀏覽器直連後端取得（[decisions/client-side-data](docs/decisions/client-side-data.md)、[decisions/spa-vite-tanstack-router](docs/decisions/spa-vite-tanstack-router.md)）。
3. **API 型別只來自 `src/contract/`**：由後端 `api/openapi.json` 產生，禁止手改，也禁止手寫 API 的請求、回應、事件或錯誤碼型別。契約中標 `x-oneshort-dev: true` 的路由（例如 `POST /dev/sessions`）只能在測試中呼叫。
4. **REST 資料一律經 TanStack Query**；WebSocket 事件只觸發查詢失效，聊天訊息與在線人數例外（[decisions/realtime-query-invalidation](docs/decisions/realtime-query-invalidation.md)）。
5. **文字安全**：純文字一律以文字節點渲染；HTML 只經 `src/shared/text` 的白名單元件，不直接使用 `dangerouslySetInnerHTML`；網址與連結依 [conventions/security](docs/conventions/security.md)。
6. **時間一律 `Asia/Taipei`**：顯示與輸入都換算成遊戲時區，不依瀏覽器時區。
7. **不放機密**：`VITE_*` 只放公開網址；任何 token、金鑰不進前端程式或設定。
8. **手機優先**：先寫手機版，再以斷點加桌機樣式。
9. **只用技術棧表內的套件**：新增或替換依賴先寫決策文件，再更新 [conventions/tech-stack](docs/conventions/tech-stack.md)。
10. **五層測試都要有**：靜態檢查、單元、元件、端對端、非功能（無障礙、版面、效能預算、安全標頭）都必須有測試，其中效能預算指 LCP 與 CLS，首頁 JavaScript 大小只列出數字供參考，不設上限（[decisions/home-javascript-size](docs/decisions/home-javascript-size.md)）；改到程式時依 [conventions/testing](docs/conventions/testing.md) 的改動對照表新增測試並執行，受影響的層缺測試就不算完成。
11. 文案、程式註解與文件使用台灣繁體中文。註解只寫程式本身的原因、契約與限制，不寫開發進度或 roadmap 編號。

## 5. 驗證指令

內容與何時要跑見 [conventions/testing](docs/conventions/testing.md)；本機 Node 低於最新 LTS 時改用 Docker 執行，見 [local](.agents/skills/local/SKILL.md)：

- `pnpm check`：靜態檢查、契約一致性、單元與元件測試（含覆蓋率門檻）、建置與大小檢查（覆蓋率門檻與大小檢查於 F0.6 加入）。
- `pnpm test <路徑>`：只跑指定的單元或元件測試；`pnpm test:watch` 持續跑。
- `pnpm contract:sync`：同步後端契約並產生型別（`--commit <sha>` 指定後端版本）；`pnpm contract:check` 不連網檢查契約與產生碼一致（已含在 `pnpm check`）。
- `pnpm test:e2e`：執行全部端對端測試。F0.4 的靜態頁面與共用元件不需後端，F0.6 起涉及 API 的測試須先啟動本機後端（見 testing）。`pnpm test:e2e --grep <標籤>` 可依標籤篩選。

## 6. Git


- **分支**：功能、修復、發版以 `develop` 為基底；hotfix 以 `master` 為基底。`demo` 分支只用來部署 Demo：以 `develop` → `demo` 的 PR 更新，不直接在上面開發。`demo` 與 `master` 只能透過 PR 合併。各分支對應的部署環境見 [conventions/deployment](docs/conventions/deployment.md)。
- **分支名**：`feat/<里程碑>.<項目>-<kebab>`，例如 `feat/F1.2-quick-login`；修復用 `fix/…`；文件用 `docs/…`。AI 工作階段若被指定了分支名，照指定的用。
- **一個 Roadmap 項目 = 一個分支 = 一個 PR**；同一時間只開一個 PR，合併前不開下一個，期間的新修改都加在開著的那個 PR 上。Dependabot 等機器人開的依賴更新 PR 不受這條限制。
- 不屬於 Roadmap 項目的文件修正用 `docs/<kebab>` 分支。
- **開 PR 前**先把最新的 `develop` 合併進分支並解決衝突，並完成 §7 的資安審查。
- **commit**：Conventional Commits（`feat`、`fix`、`refactor`、`docs`、`test`、`chore`）；type 與 scope 用英文，scope 用功能目錄名，不是功能就不加；描述與內文用台灣繁體中文。破壞性變更在內文寫 `BREAKING CHANGE:`。合併 commit 也照此格式，例如 `chore: 合併 #4 整併後的文件`。產生碼（`src/contract/`）與觸發它的變更放在同一個 commit。
- **作者**：commit 作者與 committer 一律是 `Tian <jacky841224j@gmail.com>`；commit 訊息與 PR 內文不加 `Co-Authored-By: Claude`、`Generated with Claude Code`、session 連結或其他 AI 標記。例外為 CI 自動修正，透過 GitHub App 以 `oneshort-autofix[bot]` 身分推送，訊息沿用相同格式，不加 `fix(auto)` 前綴或 AI 標記。
- **PR**：標題比照 commit 格式；內文用台灣繁體中文，照 [PR 範本](.github/pull_request_template.md)。

## 7. 開 PR 前的資安審查（AI agent 必做）

每一個 PR（含草稿 PR）在建立之前都要做一次資安審查，處理完發現後才能開 PR。唯一例外：變更**只有** `docs/` 與 `README.md` 時免跑 `/security-review`，改為自查沒有放入機密、內部網址或個資，並在 `## Security review` 區段註明「純文件，未執行 /security-review」與自查結果。`AGENTS.md`、`CLAUDE.md`、`.agents/`、`.github/`（含 PR 範本）會改變 agent 或 CI 的行為，不適用這個例外。純文件 PR 另由 CI 的 gitleaks 掃描。

1. **執行**：在 Claude Code 對目前分支執行 `/security-review`，範圍是本分支相對 PR 目標分支（通常是 `develop`，hotfix 是 `master`）的全部變更，並套用 [conventions/security](docs/conventions/security.md) 的規則。不是 Claude Code 的 agent，依同一份規則做同等審查。
2. **處理發現**：真正的問題先修正再開 PR；判定為誤判或不適用的寫下理由；牽涉業務規則或安全取捨、無法自行判斷的，停下來問使用者，不開 PR。
3. **記錄**：PR 的 `## Security review` 區段寫明審查的 commit、發現數量與每項的處理方式；沒有發現寫「無發現」。
4. **重跑**：開 PR 後再推送程式、設定或 workflow 的變更，推送前再跑一次並更新該區段；只改 `docs/` 與 `README.md` 可以不重跑，但要在區段註明。CI 自動修正（`oneshort-autofix[bot]`）的推送：決定性掃描（gitleaks、dependency review、`pnpm audit`、actionlint／zizmor）全部建立並設為 `develop` 必要檢查之前，合併前由人在本機對 bot 提交補跑 `/security-review` 並記錄在該區段；之後改以 CI 的決定性掃描與 Claude 審查的資安項目取代，不在本機執行。PR 範本的 `Security review` 區段保留這項說明。
5. **無法執行**時不開 PR，在回報中說明原因，由使用者決定。

## 8. 與後端的契約

- 後端契約變更後，依後端指定的版本以 `pnpm contract:sync --commit <sha>` 重新同步 `src/contract/`，同一個 PR 內修正受影響的呼叫端。
- 發現契約缺口或後端行為與契約不符時，回報後端處理，不在前端繞過。
- 契約中標 `x-oneshort-mounted: false` 的路由在後端尚未開放，要等後端開放後才能上線。
- 〔後端〕規則依賴的後端能力（例如快速加入的選房、權限能力欄位）由後端提供；契約缺少時列入 [Roadmap](docs/roadmap.md)「待後端定案」，不在前端補做判斷。契約的欄位限制（`maxLength`、`minimum` 等）不足時，同樣請後端補上，前端格式預檢沿用契約值。
