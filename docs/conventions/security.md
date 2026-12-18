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

- 站台禁止 inline script（`script-src` 不加 `'unsafe-inline'` 與 `'unsafe-eval'`）、`connect-src` 只允許後端網域、`img-src` 允許公會圖示的 `https:` 來源。
- 2026-12-18 定案為純靜態 SPA（[decisions/spa-vite-tanstack-router](../decisions/spa-vite-tanstack-router.md)）：建置產物不含框架 inline script，不需動態 nonce，直接於 `vercel.json` 設定靜態 `Content-Security-Policy` 標頭。主題偏好防閃爍初始化改用同源外部靜態腳本（如 `public/theme-init.js`），不寫 inline `<script>`，並以 `try/catch` 與白名單驗證 `localStorage` 值。
- 政策：`default-src 'self'`；`script-src 'self'`；`connect-src 'self'`、後端的 `https://` 與 `wss://` 網域，F6 起加上 Faro 收集端；`img-src 'self' https: data: blob:`；`object-src 'none'`；`base-uri 'self'`；`form-action 'self'`；`frame-ancestors 'none'`。
- 每個環境的 `connect-src` 只列自己的後端網域，與後端「每個環境只列自己的前端網域」對稱（於 Vercel 不同分支或建置設定對應）。

**HTML 與 Markdown**

- 只有後端 `_html` 結尾的欄位（公會描述、公會公告、公會聊天）可以用 HTML 渲染，且只經 `src/shared/text` 的 DOMPurify 元件；其他欄位一律以文字節點渲染。
- 系統公告的 Markdown 關閉原始 HTML（react-markdown 不加 `rehype-raw`）。

**網址與連結**

- 使用者提供的網址（公會圖示，之後的角色頭像）只能放進 `<img src>`，不能放進 `href`、`window.location` 或任何導向。
- Markdown 的連結只允許 `http:`、`https:`：react-markdown 的 `urlTransform` 改用只放行這兩種協定的版本（預設會放行 `mailto:` 等其他協定與相對網址）。
- 開新分頁的外部連結一律加 `rel="noopener noreferrer"`。

**登入後導向**

- 登入、建立訪客或 Discord 回呼後的返回位置（例如 `?returnTo=`）只接受以單一 `/` 開頭的站內路徑；以 `//`、`\`、協定開頭或解析後不是本站來源的值一律改回首頁。

**機密與個資**

- `VITE_*` 會被打包進瀏覽器程式，只放公開網址；任何 token、金鑰都不進前端程式或 Vercel 環境變數。
- 不把 session、PIN、密碼、Discord 授權碼寫進 `localStorage`、`sessionStorage`、網址或 log；Discord 回呼頁讀完 `code`、`state` 後立刻以 `history.replaceState` 清掉網址參數。
- 隊伍密碼、PIN 等輸入欄位使用 `type="password"` 與 `autocomplete` 屬性，不在錯誤訊息或通知中回顯。

**安全標頭**

- F0 在 `vercel.json` 設定 `Content-Security-Policy`、`X-Content-Type-Options: nosniff` 與 `Referrer-Policy`；`frame-ancestors` 由 CSP 負責。HSTS 是否已由 Vercel 的自訂網域提供，F0 部署時核對，沒有才自行設定。

**供應鏈與 CI 檢查**（F0 建立）

- Dependabot：`npm`（pnpm）與 `github-actions` 每週檢查，各自合成一個 PR，目標分支 `develop`，commit 前綴 `chore`。
- CodeQL：語言 `javascript-typescript` 與 `actions`，查詢集 `security-extended`；PR、push 到 `develop`、`master` 與每週排程時執行。
- gitleaks（PR 只掃本次變更的 commit）、dependency review（擋下新增的高風險依賴）、`pnpm audit`（高風險以上失敗）。
- actionlint 與 zizmor（`min-severity: high`）檢查 workflow。
- CI 本身的規則：第三方 action 固定到完整 commit SHA（註解標版本）；掃描工具以固定版本或驗證 checksum 的方式執行；每個 workflow 明寫 `permissions`，預設 `contents: read`；checkout 使用 `persist-credentials: false`。
- 分支保護（`develop`、`master`、`demo`，GitHub 後台由 repo 擁有者設定）：合併前必須經 PR、不允許直接 push；必過檢查全部通過且分支保持最新；對話全部解決；管理員也不得繞過；開啟 secret scanning、push protection、Dependabot alerts、private vulnerability reporting；預設 `GITHUB_TOKEN` 權限唯讀。
- 開 PR 前依 `AGENTS.md` §7 執行 `/security-review`。

## Unverified

- shadcn/ui（Radix）彈出層、Tiptap 編輯器與動態定位元件可能使用 inline `style` 屬性，`style-src` 是否需要放寬 `style-src-attr 'unsafe-inline'`，F0 實測後補上。
- F6 引入 Grafana Faro 時，須確認其初始化與 `script-src 'self'` 的相容性。
- `vercel.json` 依環境區分 `connect-src` 的實作方式（例如建置時產生或依分支配置）於 F0.5 定案核對。
- 尚無程式，所有規則從 F0 起套用並核對。
