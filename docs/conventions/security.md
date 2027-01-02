---
description: 前端的安全規則：CSP、網址與連結、登入後導向、機密、安全標頭與供應鏈檢查；改頁面設定、處理網址或開 PR 前先讀
covers:
  - src/
  - vercel.json
  - vite.config.ts
  - .github/
doc_type: module
---

# 前端資安規則

## Responsibility

規定前端自己要負責的安全防線，是這些規則的唯一來源。依據的後端契約：只有 `_html` 結尾的欄位是後端白名單清洗過的 HTML，系統公告是 Markdown 原文，其他欄位是不做 HTML 跳脫的純文字。授權、驗證、限流、CSRF（Origin 白名單）都由後端負責，前端不重做。

## Entrypoints

none

## Flow

none

## Shared state

none

## Invariants and gotchas

**CSP（內容安全政策）**

- 站台禁止 inline script（`script-src` 不加 `'unsafe-inline'` 與 `'unsafe-eval'`）、`connect-src` 與 `img-src` 只允許後端網域（角色頭像由後端提供，公會圖示使用站內的圖檔）。
- 2026-12-18 定案為純靜態 SPA（[decisions/spa-vite-tanstack-router](../decisions/spa-vite-tanstack-router.md)）：建置產物不含框架 inline script，不需動態 nonce，直接於 `vercel.json` 設定靜態 `Content-Security-Policy` 標頭。主題偏好防閃爍初始化改用同源外部靜態腳本（如 `public/theme-init.js`），不寫 inline `<script>`，並以 `try/catch` 與白名單驗證 `localStorage` 值。
- 政策：`default-src 'self'`；`script-src 'self'`；`style-src 'self'`；`font-src 'self'`；`connect-src 'self'`、後端的 `https://` 與 `wss://` 網域，F6 起加上 Faro 收集端；`img-src 'self'`、後端的 `https://` 網域、`data:`、`blob:`；`object-src 'none'`；`base-uri 'self'`；`form-action 'self'`；`frame-ancestors 'none'`。
- `style-src` 不加 `'unsafe-inline'`。React 以 `style` 屬性設定的樣式走 CSSOM，不受 CSP 限制；會動態插入 `<style>` 元素的套件（例如 shadcn/ui 帶入的 toast、Drawer 元件）在引入時實測，被擋時改用該套件不插入樣式的設定並把樣式移進建置產生的 CSS，仍不行才寫決策文件評估放寬範圍。
- 字型只用系統字型或自架的同源字型檔（`font-src 'self'`），不從第三方字型 CDN 載入；目前全站使用自架的 Noto Sans TC（[web-font-noto-sans-tc](../decisions/web-font-noto-sans-tc.md)），新增其他網頁字型前先寫決策文件。
- 每個環境的 `connect-src` 與 `img-src` 只列自己的後端網域，與後端「每個環境只列自己的前端網域」對稱。`vercel.json` 的 `headers` 以 Host 條件區分：`has` 正式網域的規則列正式後端；`missing` 正式網域的規則（Demo 與其他預覽）列 Demo 後端。兩條規則互斥，不依套用順序決定。

**HTML 與 Markdown**

- 只有後端 `_html` 結尾的欄位（公會描述、公會公告、公會聊天）可以用 HTML 渲染，且只經 `src/shared/text` 的 DOMPurify 元件；其他欄位一律以文字節點渲染。
- 系統公告的 Markdown 關閉原始 HTML（react-markdown 不加 `rehype-raw`），也不渲染圖片：公告不放圖片，`![替代文字](網址)` 不產生 `<img>`，只顯示替代文字（react-markdown 以 `components={{ img: ({ alt }) => alt ?? null }}` 改寫圖片元素；不要用 `disallowedElements` 搭配 `unwrapDisallowed`，圖片節點沒有子節點，替代文字會一起消失）。`img-src` 只放行後端網域，外部圖片本來就會被擋下並觸發 CSP 違規。

**網址與連結**

- 角色頭像上傳本機圖檔，公會圖示只使用[內建圖檔](../flows/guild.md)。兩者都只將標準 Base64 放在 `icon_base64` 請求欄位，勿寫入網址或日誌。頭像由後端的 `GET /characters/{characterId}/avatar` 取得，使用回應中的版本值組成查詢參數。公會圖示不從後端讀取，避免顯示使用者直接呼叫 API 上傳的圖片。`<img>` 一律加 `referrerpolicy="no-referrer"`。不將使用者輸入當作圖片網址或導向目標。
- 網址的搜尋參數是不可信輸入：每個用到搜尋參數的路由以 `validateSearch` 搭配 Valibot schema 驗證，無效值改用預設值，不把未驗證的值傳給 API 或渲染。`returnTo` 是單一路徑，以身分模組 `rules.ts` 的 `returnPath()` 驗證。Discord 回呼頁是例外：`code`、`state` 直接讀原始查詢字串，因為路由解析會改寫看似數字的授權碼。兩者只檢查是否存在，由後端以 cookie 核對，不渲染也不保存。`error` 只用來判斷是否取消。TanStack Router 會把 `validateSearch` 未回傳的原始參數併回結果，無效的鍵須明確回傳 `undefined`。
- Markdown 的連結只允許 `http:`、`https:`：react-markdown 的 `urlTransform` 改用只放行這兩種協定的版本（預設會放行 `mailto:` 等其他協定與相對網址）。
- 開新分頁的外部連結一律加 `rel="noopener noreferrer"`。

**登入後導向**

- 登入、建立訪客或 Discord 回呼後的返回位置（例如 `?returnTo=`）只接受以單一 `/` 開頭的站內路徑；以 `//`、`\`、協定開頭或解析後不是本站來源的值一律改回首頁。`/auth/` 開頭的頁面也改回首頁。
- 前往 Discord 授權前檢查後端回傳的網址，只接受 `https://discord.com`。

**機密與個資**

- `VITE_*` 會被打包進瀏覽器程式，只放公開網址；任何 token、金鑰都不進前端程式或 Vercel 環境變數。
- 不把 session、PIN、密碼或 Discord 授權碼寫入 `localStorage`、`sessionStorage`、頁面網址或日誌。Discord 回呼頁讀完 `code`、`state` 後立刻以 `history.replaceState` 清掉網址參數。前往 Discord 前，`sessionStorage` 只記錄站內返回路徑，以及這次授權是登入還是綁定。路由器另外在 `sessionStorage` 保存各頁的捲動位置，鍵是隨機值，不含網址與參數。
- 登入帳號 `account_name` 只用於認證及本人設定。狀態查詢只傳登入帳號並停用快取，不帶 PIN。公開角色資訊只讀遊戲角色代碼 `player_code`，缺碼時只顯示名稱，不可拿登入帳號補值。
- 跨分頁同步 session 的 `BroadcastChannel` 只傳「session 已變更」的訊號，不傳 token、帳號資料或任何個資；收到的訊息只用來發出 session 的 `changed` 事件（讓 `/me` 失效並重建 WebSocket）。
- 隊伍密碼、PIN 等輸入欄位使用 `type="password"` 與 `autocomplete` 屬性，不在錯誤訊息或通知中回顯。

**安全標頭**

- `vercel.json` 設定 `Content-Security-Policy`、`X-Content-Type-Options: nosniff` 與 `Referrer-Policy: strict-origin-when-cross-origin`。由 CSP 的 `frame-ancestors` 限制嵌入。Demo 自訂網域已由 Vercel 提供 `Strict-Transport-Security: max-age=63072000`。
- 非正式網域（Demo 與其他預覽）另加 `X-Robots-Tag: noindex, nofollow`，避免 Demo 被搜尋引擎收錄；同樣以 `missing` 正式網域的 Host 條件套用。

**供應鏈與 CI 檢查**（F0.0 已建立 `.github/workflows/ci.yml` 的 gitleaks、dependency review、workflow lint，`.github/workflows/codeql.yml` 與 `.github/dependabot.yml`；F0.1 補上 `pnpm audit`、Dependabot `npm` 與 CodeQL `javascript-typescript`）

- Dependabot：`github-actions` 與 `npm`（讀 `pnpm-lock.yaml`）每週檢查，目標分支 `develop`，commit 前綴 `chore`。`github-actions` 全部合成一個 PR；`npm` 的小版與修補合成一個 PR，大版各自開 PR，並暫時忽略 TypeScript 6.1 以上（原因見 [tech-stack](tech-stack.md)）。
- CodeQL：語言 `actions` 與 `javascript-typescript`，查詢集 `security-extended`；PR、push 到 `develop`、`master` 與每週排程時執行。
- gitleaks（PR 只掃本次變更的 commit；誤判的白名單放 `.gitleaks.toml`，每筆寫理由，並限定規則、檔案路徑與整行內容，不整檔或整條規則放行）、dependency review（PR 時擋下新增的高風險依賴）、`pnpm audit`（高風險以上失敗）。
- actionlint 與 zizmor（`min-severity: high`）檢查 workflow。
- CI 本身的規則：第三方 action 固定到完整 commit SHA（註解標版本），唯一例外是自有的 AI PR 共用流程 `tian841224/ai-pr-workflow`：引用版本 tag `@v1`，發布新版不需改本 repo，代價是能移動該 tag 的人不經本 repo 的 PR 就能改變取得 `ANTHROPIC_API_KEY` 與 GitHub App 私鑰的程式；repo 擁有者於 2027-01-02 確認接受這個例外，當日核對共用流程 repo 的協作者只有擁有者帳號有寫入權限，也沒有可寫入的 deploy key（放行設定在 `.github/zizmor.yml`）；掃描工具以固定版本或驗證 checksum 的方式執行；例外是 `pnpm audit`：pnpm 是套件管理工具，依 [tech-stack](tech-stack.md) 使用最新版、不固定版本，Node 以 `actions/setup-node` 安裝 `lts/*`；每個 workflow 明寫 `permissions`，預設 `contents: read`；checkout 使用 `persist-credentials: false`。
- 分支保護（`develop`、`master`、`demo`，GitHub 後台由 repo 擁有者設定）：合併前必須經 PR、不允許直接 push；必過檢查全部通過且分支保持最新；對話全部解決；管理員也不得繞過；開啟 secret scanning、push protection、Dependabot alerts、private vulnerability reporting；預設 `GITHUB_TOKEN` 權限唯讀。
- 開 PR 前依 `AGENTS.md` §7 執行 `/security-review`。

## Unverified

- F0.4 已用正式建置與正式 CSP 在 Chromium 與 WebKit 測試 shadcn/ui Button 與原生對話框，未動態插入 `<style>`，未觸發 CSP 違規。字型子集必須以同源檔案提供，Vite 不得將短字型內嵌為 `data:`。toast 等尚未引入的元件待各自里程碑驗證。
- 公會公告的 Tiptap 編輯器設定 `injectCSS: false`，樣式由同源 CSS 提供。公會介紹經 `src/shared/text` 的 `guildText` 轉為純文字，只還原段落與換行。公告和公會聊天使用 `GuildHtml` 的 DOMPurify 白名單，清除 `style` 與事件屬性，只保留 HTTP 或 HTTPS 連結，並補上 `rel="nofollow noopener noreferrer"`。正式建置已在 Chromium 與 WebKit 驗證新增及編輯公告、套用粗體與收發公會訊息，沒有觸發 CSP 違規。
- F6 引入 Grafana Faro 時，須確認其初始化與 `script-src 'self'` 的相容性。
- Demo 自訂網域與同一部署的 `*.vercel.app` 預覽已核對非正式環境的 CSP 與安全標頭。正式部署時須核對正式網域的 CSP、確認沒有非正式環境的 `X-Robots-Tag`，並檢查 HSTS，缺少時再補上。
- F0.1 只有專案骨架，其餘規則在對應功能實作時套用並核對。
