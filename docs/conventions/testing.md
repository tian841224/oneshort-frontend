---
description: 前端五層測試（靜態、單元、元件、端對端、非功能）各自必測的場景、改到什麼要補什麼測試與跑什麼指令、撰寫規則、CI 關卡與完成的定義；寫測試、收工或開 PR 前先讀
covers:
  - src/
  - e2e/
  - scripts/
  - vercel.json
  - vite.config.ts
  - .github/workflows/
doc_type: module
---

# 測試、CI 與完成的定義

## Responsibility

規定前端五層測試各測什麼、改到哪裡要補哪些測試與跑哪些指令、CI 擋什麼，以及一個 Roadmap 項目做到哪裡才算完成。**五層都必須有測試**，受影響的層缺少測試就不算完成。工具選擇見 [tech-stack](tech-stack.md)。

| 層 | 工具 | 測什麼 | 不測什麼 |
|---|---|---|---|
| 靜態檢查 | TypeScript、ESLint、Prettier、契約檢查 | 型別、分層與相依規則、格式、契約與產生碼一致 | 執行期行為 |
| 單元 | Vitest | 純函式與無畫面邏輯 | 畫面 |
| 元件 | Vitest + Testing Library + MSW | 使用者看得到的行為：狀態、權限、錯誤處理、表單 | 真實後端行為、版面尺寸 |
| 端對端 | Playwright | 接本機真實後端跑完整流程，多裝置、多瀏覽器情境 | 細部樣式、已由下層覆蓋的分支 |
| 非功能 | `@axe-core/playwright`、Playwright 裝置、建置大小檢查、標頭檢查 | 無障礙、手機與桌機版面、效能預算、安全標頭與 CSP | 業務邏輯 |

## Entrypoints

`pnpm check`、`pnpm test`、`pnpm test:watch` 已於 F0.1 建立，`pnpm contract:*` 於 F0.2 建立，端對端指令於 F0.4 建立，名稱以此為準：

| 指令 | 內容 | 何時跑 |
|---|---|---|
| `pnpm check` | ESLint、Prettier 檢查、`tsc --noEmit`、契約一致性、產生碼一致、Vitest（單元＋元件，含覆蓋率門檻）、`vite build`、建置大小檢查 | 每次推送前；AI PR 自動修正的驗證 |
| `pnpm test <路徑或名稱>` | 只跑一次指定的 Vitest 測試；開發中持續跑用 `pnpm test:watch` | 開發中 |
| `pnpm contract:sync`（`--commit <sha>`） | 預設下載後端 `develop` 的最新 commit，或 `--commit` 指定的版本；寫回 `ref`、`commit` 與 `sha256`，產生型別。後端 repo 與契約路徑固定在 `scripts/contract-lib.ts`，`source.json` 的 `repository`、`path` 不同時拒絕 | 後端契約變更後 |
| `pnpm contract:check` | 不連網：快照 SHA-256 與 `source.json` 相同、重新產生的型別與 `src/routeTree.gen.ts` 與提交的相同 | 含在 `pnpm check`；CI 的 `Contract check` job |
| `pnpm test:e2e` | 全部 Playwright 測試，三種裝置 | 依下方改動對照表；CI 每個 PR |
| `pnpm test:e2e --grep <標籤>` | 只跑某標籤（`@smoke`、`@realtime`、`@<功能>`）的端對端測試 | 依下方改動對照表 |

`pnpm check` 目前依序跑 `pnpm contract:check`、Prettier 檢查、`vite build`、ESLint、`tsc --noEmit`、Vitest。`pnpm contract:check` 排在最前面，比對的是提交的 `src/routeTree.gen.ts`；`vite build` 排在 ESLint 與型別檢查之前，因為兩者都依賴路由樹的型別，路由外掛建置時會先重新產生它。覆蓋率門檻與建置大小檢查在 F0.6 加入。

先以 `pnpm exec playwright install --with-deps chromium webkit` 安裝測試瀏覽器。F0.4 的 `e2e/ui.spec.ts` 只操作本機靜態頁，不需要後端。`e2e/vite.config.ts` 沿用正式建置設定，另外編譯抽屜與全螢幕覆蓋層的測試頁，輸出在 `node_modules/.cache/oneshort-ui`，不放入部署用的 `dist`。F0.6 起涉及 API 的端對端測試需要本機後端：在後端 repo 依序執行 `make db-start`、`make migrate`、`make run`（`http://localhost:8080`）。前端由 Playwright 的 `webServer` 建置後以 `vite preview` 啟動在 `http://localhost:3000`（後端本機唯一允許的來源）；建置時由 `webServer` 的 `env` 設定 `VITE_API_BASE_URL=http://localhost:8080/api/v3`、`VITE_WS_URL=ws://localhost:8080/ws`，本機與 CI 相同，不依賴 `.env.local`。

## Flow

- 開發：先寫會失敗的測試 > 實作 > `pnpm test <路徑>` 通過 > 依改動對照表補跑 > `pnpm check` > 需要時 `pnpm test:e2e`
- CI：PR 與 push 到 `develop`、`master` > `check` job（`pnpm check`）與 `e2e` job（起後端後跑 `pnpm test:e2e`）> 全部通過才能合併

## Shared state

- 端對端測試共用本機後端與資料庫：每個測試以 `POST /dev/sessions` 建立自己的身分與資料，不依賴其他測試留下的狀態，不呼叫種子資料初始化以外的全域重置。
- MSW 的共用 handler 放 `src/mocks/`，個別測試以 `server.use(...)` 覆寫，測試結束重設。

## Invariants and gotchas

**各層必測場景**

*靜態檢查*

- TypeScript strict，不允許 `any` 與 `@ts-ignore`（需要時用 `@ts-expect-error` 並寫原因）。
- ESLint 規則強制分層（[architecture](../architecture.md)）：`src/shared` 不引用 `src/features`、`src/routes`；功能之間只引用對方 `index.ts`；`dangerouslySetInnerHTML` 只允許出現在 `src/shared/text`；元件不直接引用 `api.ts`。
- 契約一致性：`openapi.json` 的 SHA-256 與 `source.json` 相同，重新產生的型別與提交的相同；`src/routeTree.gen.ts` 與路由檔一致。

*單元*

- 各功能 `rules.ts`：flows 文件中該〔共用〕規則的**每一個例子**都是一個測試案例，含邊界與 `null`。
- 各功能 `events.ts`：每種事件讓哪些查詢鍵失效；例外直接寫快取的事件（`chat.message_created`）的去重與寫入。
- `src/shared/api`：problem+json 轉 `ApiError`；session 事件分類（多個讀取同時回 401 `ACCESS_SESSION_REQUIRED` 只讓 `/me` 失效一次、只重建一次 WebSocket；讀取回 401 但錯誤碼不同時不發事件；使用者觸發的寫入回 401 `ACCESS_SESSION_REQUIRED` 才開登入對話框；寫入回 401 但錯誤碼不同（例如登入失敗）時不發事件、不開對話框；帶背景選項的寫入回 401 `ACCESS_SESSION_REQUIRED` 只發 `changed`，錯誤碼不同時不發事件；`GET /me` 回 401 轉為 `null` 不發事件）；讀取重試（4xx 不重試，只有 5xx 與網路錯誤重試）；`Idempotency-Key` 在網路失敗（含取消）、不是重放的 5xx 與 429、401 `ACCESS_SESSION_REQUIRED`、409 `REQUEST_IN_PROGRESS` 後沿用同一把，成功、其他 4xx 與重放的錯誤後換新；`BroadcastChannel` 只傳變更訊號。
- `src/shared/realtime`（以手寫假 WebSocket）：房間引用計數訂閱與退訂、`ref` 與 `ack` 對應、退避重連、關閉碼 4401／4429／1013／1009、`system.resync` 後重新訂閱並讓查詢失效、`subscription.revoked` 的 `room`／`rooms`／`room_prefixes`。
- `src/shared/text`：XSS 樣本（`<script>`、事件屬性、`javascript:` 連結、SVG）被清除；只保留後端白名單標籤；Markdown 連結只放行 `http:`、`https:`；原始 HTML 不渲染；Markdown 圖片不產生 `<img>`，只留下替代文字。
- `src/shared/time`：`Asia/Taipei` 換日邊界（UTC 15:59 與 16:00）、週起始、輸入轉 ISO 8601 帶 `+08:00`，不受執行環境時區影響（測試以不同 `TZ` 執行）。
- `src/shared/i18n`：契約 `ErrorCode` 的每個值都有文案，或確定走 `detail` fallback。
- 返回網址檢查（規則見 [security](security.md) 的「登入後導向」：先要求以單一 `/` 開頭且不是 `//`、`/\`，再以 `new URL(value, location.origin)` 解析並比對 `origin`）：`/`、`/parties/1` 接受；`//evil.com`、`\evil`、`/\evil.com`、含 tab 或換行的 `/\t/evil.com`、`https://evil.com`、`javascript:alert(1)` 改回 `/`。
- 路由搜尋參數的 Valibot schema：無效值改用預設值。

*元件*

每個讀取資料或可操作的元件至少涵蓋：

- 狀態：載入（骨架）、空、錯誤（含重試）、成功。
- 身分與權限：未登入、訪客、會員，以及該畫面相關的角色（房主、幹部、管理員），依後端回應的能力欄位顯示或停用操作。
- 錯誤碼：401（依 session 事件規則）、403 `ACCESS_MEMBER_REQUIRED` 顯示升級引導、409 重讀並保留輸入、429 依 `Retry-After` 倒數（使用假計時器）、5xx 與離線。
- 表單：〔共用〕規則的即時提示與停用送出、後端 `errors` 欄位對應到欄位、送出中停用避免重複送出。
- flows 文件中該畫面的〔前端〕互動規則（視窗開關、取消保留原值、原地更新、草稿保留）。
- 基本無障礙：以 role 與 label 找得到元素；對話框的焦點移入、Esc 關閉、焦點歸還。

*端對端*

- 每個 Roadmap 里程碑的「完成標準」至少一條端對端測試。
- 每個 flows 文件的主要流程至少一條「成功路徑」；失敗分支交給元件測試，不在端對端重複。
- 即時功能用兩個瀏覽器情境（例如兩人互收聊天、房主踢人後對方畫面退出）；跨分頁 session 同步用同一情境的兩個分頁。
- 在三種裝置專案執行：桌機 Chromium、手機 Chrome 模擬、iPhone WebKit。
- 標籤：`@smoke`（首頁讀到 catalog、登入、建房與加入，保持在 5 分鐘內跑完）、`@realtime`（含即時事件）、`@<功能>`（例如 `@party`）。

*非功能*

- 無障礙：端對端測試走過的每個主要頁面都跑 axe，serious、critical 違規為 0。
- 版面：三種裝置專案都要通過；畫面變更的 PR 附手機與桌機截圖（PR 範本「驗證」區段）。
- 效能預算：`pnpm check` 的建置大小檢查（`scripts/` 內的腳本，不新增依賴）確認首頁初始 JavaScript 經 gzip 不超過 [ui-quality](ui-quality.md) 的上限，超過即失敗。
- 安全標頭與 CSP：單元測試（`scripts/vercel-headers.test.ts`，目前斷言兩種 Host 的 `connect-src` 與 `img-src`，F0.6 補齊其他標頭）解析 `vercel.json`，斷言正式與非正式 Host 的 CSP、`X-Robots-Tag` 與其他標頭。端對端測試在 `vite preview`（`preview.port = 3000`、`preview.strictPort = true`）上執行，F0.4 直接套用 `vercel.json` 的正式 CSP。F0.6 串接本機後端時只把 `connect-src` 與 `img-src` 的後端網域換成本機後端（`connect-src` 為 `http://localhost:8080`、`ws://localhost:8080`，`img-src` 為 `http://localhost:8080`）；標頭單元測試同時斷言兩者只差這兩項，正式 `vercel.json` 不得加入 localhost。頁面發生 `securitypolicyviolation` 即失敗。F0.5 部署後在 Demo 讀回應標頭核對一次。

**改動對照表**（改到什麼要補什麼測試、本機要跑什麼）

| 改動 | 必須新增或更新的測試 | 本機要跑 |
|---|---|---|
| 只有 `docs/`、`README.md` | 無 | 免跑 |
| 只有測試檔（`*.test.ts(x)`、`e2e/`） | — | 改到的測試 |
| `src/features/*/rules.ts`，或 flows 的〔共用〕規則 | 單元：flows 例子逐一對應 | `pnpm check` |
| `src/features/*/events.ts` | 單元：事件 → 查詢鍵對照 | `pnpm check`、`pnpm test:e2e --grep @realtime` |
| `src/features/*` 的 `api.ts`、`queries.ts`、`hooks/`、`components/` | 元件：上列元件必測場景；影響主要流程時補端對端 | `pnpm check`、`pnpm test:e2e --grep @<功能>` |
| `src/routes/` | 元件：存取等級（public／session／member／admin）、搜尋參數驗證；端對端：深連結進入 | `pnpm check`、受影響功能的 `@<功能>` 端對端 |
| `src/shared/api/` | 單元：上列 `shared/api` 場景 | `pnpm check`、`pnpm test:e2e` |
| `src/shared/realtime/` | 單元：上列 `shared/realtime` 場景 | `pnpm check`、`pnpm test:e2e --grep @realtime` |
| `src/shared/text/`、返回網址或其他資安相關程式 | 單元：XSS 與網址樣本 | `pnpm check`，並執行 `/security-review` |
| `src/shared/time/`、`src/shared/i18n/` | 單元：上列場景 | `pnpm check` |
| `src/shared/ui/`、樣式、主題、`public/theme-init.js` | 元件：互動與狀態；端對端：axe 與三種裝置 | `pnpm check`、`pnpm test:e2e` |
| `src/contract/`（同步契約） | 型別檢查列出的受影響呼叫端，更新其測試與 MSW handler | `pnpm check`、`pnpm test:e2e` |
| `vercel.json`、CSP、`vite.config.ts` | 單元：標頭斷言；端對端：CSP 違規偵測 | `pnpm check`、`pnpm test:e2e`；部署後核對 Demo 標頭 |
| `package.json`、`pnpm-lock.yaml`（依賴） | 不需新增 | `pnpm check`、`pnpm test:e2e` |
| `scripts/`（契約同步、建置大小等腳本） | 單元：腳本的判斷邏輯（例如超過上限時失敗、SHA-256 不符時失敗） | `pnpm check` |
| `.github/workflows/` | — | `pnpm check`；推送後確認 CI 實際執行結果 |
| 其他程式或設定（`src/mocks/`、`src/features/*/copy.ts`、`index.ts`、`src/shared/monitoring/`、`src/main.tsx`、`index.html`、`public/`、ESLint、tsconfig、Vitest、Playwright 設定） | 行為有變時依上列對應的層補測試 | `pnpm check`；影響建置或執行環境的設定（`index.html`、`src/main.tsx`、tsconfig、Vite、Playwright 設定）另跑 `pnpm test:e2e` |

一次改到多列時，取所有列的聯集。修正錯誤時，先在**能重現問題的最低一層**補一個會失敗的測試，再修正。

**時機對照表**（什麼時候跑什麼；跑的範圍再依上方改動對照表決定）

| 時機 | 跑什麼 | 指令 |
|---|---|---|
| 寫程式當下 | 編輯器即時的型別與 lint；正在改的單元與元件測試 | `pnpm test:watch` |
| 完成一小步、commit 前 | 這次改到的單元與元件測試 | `pnpm test <路徑>` |
| 完成一個任務、推送前 | 靜態檢查、全部單元與元件、建置與大小檢查，加上改動對照表要求的端對端標籤 | `pnpm check`、`pnpm test:e2e --grep <標籤>` |
| 改到共用底層（`src/shared/api`、`src/shared/ui`、契約、依賴、`vercel.json`、建置設定） | 同上，端對端改跑全部 | `pnpm check`、`pnpm test:e2e` |
| 每次推送到 PR | CI 的資安掃描（gitleaks、dependency review、`pnpm audit`、workflow lint、CodeQL）、`check`、`e2e`（三種裝置、axe、CSP 違規偵測）、AI PR 審查 | 自動 |
| 合併到 `develop` 後 | CI 對合併結果再跑一次 | 自動 |
| `develop` → `demo` 部署後 | 在 Demo 核對回應標頭，手動走一次主要流程 | 手動 |
| `develop` → `master` 發版前 | CI 全綠，且已在 Demo 驗證過 | — |
| 每週 | Dependabot 依賴更新、CodeQL 掃描 | 自動 |

端對端測試較慢，開發中不持續執行；功能完成後再跑該功能的 `@<功能>` 標籤。

**撰寫規則**

- 新增或修改行為時先寫測試並確認會失敗，再實作讓它通過。
- 預期值寫成具體值，或取自後端契約與 flows 文件的例子，不用正式程式的邏輯算出來。
- 測試名稱描述行為，例如「訪客按申請時先要求建立身分」。
- 以 role、label、文字找元素；`data-testid` 只在沒有可讀名稱時使用。
- 不寫大型 DOM 快照測試；只斷言使用者看得到的結果。
- 倒數、退避、節流使用假計時器；端對端測試不寫固定等待，改用會自動重試的斷言。
- MSW 只用在元件測試；mock 回應的型別取自 `src/contract/`，不手寫回應型別。端對端測試不 mock 後端。
- 不 mock TanStack Query 與 React；需要替身時用手寫 fake（例如假 WebSocket），不引入 mock 產生工具。
- 覆蓋率門檻（Vitest 的 v8 覆蓋率，屬 Vitest 官方擴充）：`src/features/*/rules.ts` 分支 100%；`src/shared/{api,realtime,text,time,i18n}/**` 行數 90%。`src/shared/ui/`、`src/shared/monitoring/` 與元件不設百分比，以上列必測場景為準。
- 不穩定的測試：本機不重試；CI 端對端重試 1 次並保留 trace。重試才通過的測試視為不穩定，在同一個 Roadmap 項目內修好；暫時無法修好時標 `test.fixme` 並開 Issue 記錄，不直接刪除。

**CI 關卡**（所有 PR 與 push 到 `develop`、`master` 時執行；`develop` 的 ruleset 列為必要檢查的 job 全部通過才能合併，AI PR 的自動合併也會等它們通過）

1. `check` job：`pnpm check`（靜態檢查、契約一致性、單元與元件測試含覆蓋率、建置與大小檢查）。契約一致性不需要後端 repo 權杖，見 [contract-from-backend-openapi](../decisions/contract-from-backend-openapi.md)。
2. `e2e` job：依 `src/contract/source.json` 的 commit checkout 後端 repo，以後端的 `deploy/compose.local.yaml` 起資料庫、執行 migrate 後啟動後端，再跑 `pnpm test:e2e`（三種裝置、axe、CSP 違規偵測）；失敗時上傳 Playwright 報告與 trace。全部端對端測試超過 15 分鐘時，再改為 PR 只跑 `@smoke` 並另排每日完整執行，屆時寫決策文件。
3. 資安檢查（`ci.yml` 的 `gitleaks`、`Workflow lint`、`Dependency review`、`pnpm audit`，以及 `codeql.yml`）見 [security](security.md) 的「供應鏈與 CI 檢查」；F0.0 建立，`pnpm audit` 於 F0.1 補上。

另有 AI PR 審查：`.github/workflows/ai-pr.yml` 呼叫共用流程 `tian841224/ai-pr-workflow`（固定完整 SHA），負責 Claude PR 審查、自動修正、逐項開 Issue、自動合併與分支清理。它**不是**必過檢查，不列入分支保護；審查 verdict 為 pass 時才啟用 auto-merge，且自動合併前會先等 `develop` 的必要檢查全部通過；它不取代本機 `/security-review`。自動修正由 `oneshort-autofix[bot]` 推送，例外規則見 `AGENTS.md` §6、§7。

AI PR 分階段啟用（以 repo 的 Actions 變數控制，不改 workflow）：

| 階段 | 啟用 | 前提 |
|---|---|---|
| F0.0 | 審查留言、合併後刪除來源分支（`develop`、`demo`、`master` 一律保留）；逐項開 Issue 與自動合併：`AI_PR_TRACK_ISSUES=true`、`AI_PR_AUTO_MERGE=true`（2026-12-19 由擁有者決定提前開啟，自動合併要兩個變數都設定才會開啟） | Secrets `ANTHROPIC_API_KEY`；自動合併以 App token 執行，需安裝 `oneshort-autofix` App（Contents、Pull requests 寫入權限）並設定 Secrets `AUTOFIX_APP_ID`、`AUTOFIX_APP_PRIVATE_KEY`；repo 啟用 Issues、Allow auto-merge 與 merge commit；repo 的「Automatically delete head branches」關閉，只由 AI PR 依保留清單刪分支。自動合併會先等 `develop` 的必要檢查全部通過；`develop` 沒有任何必要檢查時，共用流程不會開單也不會合併 |
| F0.7 之後 | 自動修正：變數 `AUTOFIX_ENABLED=true`（自動合併已提前開啟，因此自動修正延到決定性掃描全部建立並設為必要檢查後才開，避免 bot 提交未經本機資安審查就被自動合併） | `pnpm check` 已建立；決定性掃描全部設為 `develop` 必要檢查；`oneshort-autofix` App 可推送 PR 分支。bot 提交的資安審查方式依 `AGENTS.md` §7 第 4 點 |
| 必要檢查 | F0.0 已為 `develop` 建立 ruleset `develop`（禁止刪除與強制推送，不設繞過），必要檢查為 `gitleaks`、`Workflow lint`、`Dependency review`（只在 PR 執行）、`Analyze (actions)`、`CodeQL`；F0.7 加上 `check`、`e2e` | 新增或改名 CI job 時，同步更新 ruleset 的必要檢查名稱 |

自動修正只能改 `src`、`e2e`、`docs`、`scripts`，不能改產生碼（`src/contract/**`、`src/routeTree.gen.ts`）與只能追加的 `docs/progress/log.md`；不要設定 `AI_PR_WRITE_FILES`，設定時 workflow 會停用自動修正。共用流程的驗證工作只跑 `pnpm check`，不跑端對端測試；它不安裝特定 Node 版本，使用 GitHub runner 內建的 Node LTS；本專案 Node 不固定版本，接受這個環境可能落後最新 LTS；`pnpm check` 第一步的 `pnpm contract:check` 以 Node 直接執行 TypeScript，runner 內建的 Node 低於 22.18 時驗證會在這一步失敗，驗證結果與本機不同時以本機與必過 CI 為準。

**完成的定義（Definition of Done）**

- [ ] 行為符合後端 API 的契約與錯誤碼；前端只預檢 flows 標〔共用〕的規則，沒有自行實作〔後端〕規則
- [ ] 依改動對照表新增或更新測試，五層中受影響的每一層都有對應測試；本機已跑完對照表要求的指令
- [ ] 依 [penpot-design](../../.agents/skills/penpot-design/SKILL.md) 核對手機與桌機截圖，符合[已核准的畫板](design.md)
- [ ] 載入、空、錯誤狀態齊全，axe 檢查沒有 serious、critical 違規（[ui-quality](ui-quality.md)）
- [ ] 符合 [docs/flows/](../flows/README.md) 對應文件的業務規則；規則有變更時已更新該文件
- [ ] 即時事件的訂閱、失效對照與 `subscription.revoked` 後的畫面處理已實作
- [ ] 相關文件已同步（架構、慣例、決策、Roadmap）；新的取捨已寫決策文件
- [ ] `/security-review` 已執行並處理；變更只有 `docs/` 與 `README.md` 時，已註明純文件並完成自查（`AGENTS.md` §7）
- [ ] CI 全綠

## Unverified

- F0.1 已建立專案骨架與 `pnpm check`，F0.4 加入主題、全站狀態與版面測試，以及三種裝置的 Playwright、axe、CSP 檢查。CI 已有 AI PR 審查與資安掃描（`ci.yml`、`codeql.yml`），`develop` 已設定 ruleset 與現有資安掃描為必要檢查；`check`、`e2e` job 尚未建立，也還不是必要檢查（F0.7）。`pnpm audit` job 與 CodeQL `javascript-typescript` 是否設為必要檢查由擁有者在 ruleset 決定。後端整合、覆蓋率門檻、建置大小腳本與本機後端 CSP 設定於 F0.6 建立後依實作核對。
- 種子資料：後端已提供建立 catalog 的 `seed-catalog` 與建立示範資料的 `seed` 子指令（`seed` 只允許在 local 與 demo 環境執行；2026-12-19 依後端 `develop` 的 `ea9b3ef` 核對）。F0.6 依後端 repo 的說明確認端對端測試環境的初始化步驟，並寫進 [local](../../.agents/skills/local/SKILL.md)；端對端測試不自行寫入資料庫。
- 後端 repo 目前公開，CI 取得後端不需權杖；若改為私有，Dependabot 開的 PR 在 GitHub Actions 無法讀取一般 repo Secrets，須一併處理（例如 Dependabot secrets 或調整觸發條件）。
