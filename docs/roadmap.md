# Roadmap — 開發順序

**目前狀態（2026-12-20）**　F0.1 專案骨架已建立（Vite、React、TypeScript、TanStack Router、`pnpm check`），F0.2 契約同步與一致性檢查、F0.3 `src/shared/api`（client、`ApiError`、session 事件、冪等鍵、查詢預設值、錯誤碼文案）已建立。F0.0 已完成（擁有者確認 `oneshort-autofix` App 已安裝、Vercel 正式與 Demo 網域已設定）。契約已同步到後端 `7af5486`（含 `OS-39` 欄位限制，`src/contract/source.json`）；後端 `develop` 已到 `7aac8ff`（`OS-40`～`OS-42`），另有已定案、尚未合併的後端修正，列在「待後端定案才排入」，由 F0.9 同步。下一步：F0.4 UI 基礎（前置：Penpot 設計 token、手機版版面與 404／離線／全站錯誤畫面）。

## 使用規則

1. 依序做：F0 → F1 → F2 → F3，F4 與 F5 可並行，最後 F6。
2. 每個里程碑先在 Penpot 定手機版主要畫面與狀態，再實作，最後以本機真實後端做端對端驗收。各項目對應的畫板與尚未設計的畫面見 [conventions/design](conventions/design.md)；列在「設計缺口」的畫面，補好畫板並核准後才開工。
3. 一個項目 = 一個分支、一個 PR；完成時把 `[ ]` 改成 `[x]`。
4. 依賴後端尚未開放路由的項目（契約標 `x-oneshort-mounted: false`），要等後端開放路由後才算完成。

| 里程碑 | 需要的後端能力 | 完成關卡 |
|---|---|---|
| F0 基礎與契約 | 契約檔 `api/openapi.json`、Demo 後端與自訂網域 | 型別可同步、跨網域登入可用 |
| F1 身分 | 訪客、快速登入、Discord、角色 API | 訪客到綁定 Discord 的端對端測試通過 |
| F2 即時與通知 | WebSocket、通知、大廳聊天 | 兩個瀏覽器互收聊天、resync 後自動恢復 |
| F3 隊伍 | 隊伍、申請、席位、隊聊 API | 建隊到關團的端對端測試通過 |
| F4 公會與配對 | 公會、公告、配對 API | 配對生成的端對端測試通過 |
| F5 管理與周邊 | 系統公告、回報、私訊、線上名單、管理 API 開放 | 管理後台的端對端測試通過 |
| F6 上線 | 後端 Demo 與正式環境上線 | 正式環境完整流程演練完成 |

---

## F0 — 基礎與契約

**前置**：後端提供 `api/openapi.json`。

- [x] F0.0 AI PR 流程：加入 `.github/workflows/ai-pr.yml`（呼叫 `tian841224/ai-pr-workflow`，固定完整 SHA），審查留言、合併後刪分支、逐項開 Issue 與自動合併；資安掃描（`ci.yml` 的 gitleaks、dependency review、actionlint／zizmor，`codeql.yml` 的 actions 分析，`dependabot.yml` 的 github-actions）；關閉 repo 的「Automatically delete head branches」並為 `develop` 建立 ruleset（必要檢查為現有資安掃描）；前端本機 Docker 開發環境（`compose.yaml`）、`vercel.json`（SPA fallback、依 Host 區分的 CSP 與安全標頭）、`.gitattributes`、`.gitignore`、`.env.example`、專案 skill（`local`、`finish-task`、`open-pr`）；repo 擁有者設定 `ANTHROPIC_API_KEY`、`AUTOFIX_APP_ID`、`AUTOFIX_APP_PRIVATE_KEY`，安裝 `oneshort-autofix` GitHub App，並依 [conventions/deployment](conventions/deployment.md) 建立 Vercel 專案（依 [conventions/testing](conventions/testing.md)）
- [x] F0.1 專案骨架：Vite + React + TypeScript strict + TanStack Router（File-based Routing、`autoCodeSplitting`）、pnpm、ESLint + Prettier、`vite.config.ts` 固定本機 port 3000、Node 最新 LTS、pnpm 最新版（不固定）、寫下瀏覽器支援範圍、一條指令跑完全部檢查（`pnpm check`，寫進 `AGENTS.md`）；補上 `pnpm audit`、Dependabot `npm` 與 CodeQL `javascript-typescript`；套件依 [conventions/tech-stack](conventions/tech-stack.md)
- [x] F0.2 契約同步：同步腳本（下載後端 `develop` 或指定 commit 的契約，把 `ref`、`commit`、SHA-256 寫回 `source.json`，已同步到後端 `7db6073`）、openapi-typescript 產生型別、CI 比對快照的 SHA-256 並以快照重新產生型別比對；SHA-256 一律以 LF 換行的內容計算（`.gitattributes` 固定 LF，Windows 本機的工作副本可能是 CRLF）
- [x] F0.3 `src/shared/api`：openapi-fetch client、problem+json 轉 `ApiError`、`Idempotency-Key`、`X-Oneshort-Session` 處理與跨分頁 `BroadcastChannel` 通知、5xx 與離線處理、錯誤碼文案
- [ ] F0.4 UI 基礎（前置：Penpot 建立設計 token 與手機版版面，並補上 404 頁、離線提示與全站錯誤畫面）：Tailwind CSS v4 + shadcn/ui、lucide-react、Penpot token 對應 CSS 變數、手機優先的版面外框（含桌機右欄持久面板；手機單層 Drawer／多步驟 Full-screen Sheet 分流）、全站錯誤邊界、404 頁與離線提示（[conventions/ui-quality](conventions/ui-quality.md)）、以正式 CSP 實測 shadcn/ui 元件是否插入 `<style>`、全站五款主題切換與 `localStorage` 偏好（`OS-36`，以 `public/theme-init.js` 外部腳本加 `try/catch` 與白名單驗證防閃爍，符合 `script-src 'self'`）
- [ ] F0.5 部署：擁有者依 [conventions/deployment](conventions/deployment.md) 建立 Vercel 靜態 SPA 專案（`master` 為 Production、`demo` 分支指定 Demo 自訂網域、分 Production 與 Preview 的 `VITE_*` 環境變數）；`package.json` 進入各分支後，核對實際部署的 SPA fallback、CSP 與安全標頭（`vercel.json` 已於 F0.0 建立）；`package.json` 進入 `develop`、`demo`、`master` 三個分支後，移除 `vercel.json` 的 `ignoreCommand`（F0 過渡期設定，會覆蓋後台的 Ignored Build Step）
- [ ] F0.6 測試基礎：依 [conventions/testing](conventions/testing.md) 建立五層測試——Vitest（含 v8 覆蓋率門檻）、Testing Library、MSW（型別取自 `src/contract/`）、Playwright 三種裝置專案接本機後端（以 `POST /dev/sessions` 取得測試 session）、`@axe-core/playwright`、`vite preview` 固定 port 3000 並套用由 `vercel.json` 產生、只把 `connect-src` 換成本機後端的 CSP 與違規偵測、`vercel.json` 標頭斷言、建置大小檢查腳本、`pnpm test:e2e` 與標籤；第一批端對端測試覆蓋 F0 完成標準

- [ ] F0.7 CI 與資安檢查：依 [conventions/testing](conventions/testing.md) 的 CI 關卡在 `ci.yml` 加入 `check` 與 `e2e` job（`e2e` 依 `source.json` 的 commit 起後端），補上 `pnpm audit`、Dependabot `npm` 與 CodeQL `javascript-typescript`（若 F0.1 尚未加入），並全部設為 `develop` 的必要檢查；分支保護依 security 文件由 repo 擁有者在 GitHub 後台設定；完成後依 testing 的 AI PR 分階段表設定 `AUTOFIX_ENABLED=true` 開啟自動修正
- [x] F0.8 專案 skill：`local`、`finish-task`、`open-pr` 已於 F0.0 建立於 `.agents/skills/`（`youtrack-sync` 先前已建立）
- [ ] F0.9 契約跟上後端：以 `pnpm contract:sync` 同步到後端最新 `develop`（目前 `7aac8ff`，含 `OS-40`～`OS-42`），後端的架構審查修正合併後再同步一次並修正呼叫端：登出、`PUT /me/pin`、帳號合併與 `POST /dev/sessions` 不再宣告 `Idempotency-Key`，`src/shared/api/client.test.ts` 以登出測冪等鍵的案例要改用其他寫入路由；`IdentityMeCharacter` 改名為 `IdentityMeCurrentCharacter`；事件列舉移除 `party.status_changed`。可在 F0.4 之前或之間做，不擋 F0.4

**完成標準**：Demo 前端在自訂網域顯示 catalog；本機以 `/dev/sessions` 的 session 跨主機呼叫 `/me` 成功；CI 全綠。

## F1 — 身分

**設計前置**：建立訪客、代碼＋PIN 登入、結束訪客與角色切換已有畫板（`OS-3`），待核准。Penpot 另須補上代碼＋PIN 註冊、PIN 錯誤倒數、Discord 回呼、登出、`guest_ended` 列出離開的隊伍與取消的申請、PIN 更新（第一次設定與輸入舊 PIN 變更兩種，變更後重新登入）、Discord 綁定與解除、沒有目前角色時的引導、401／403 的畫面並核准（見 [conventions/design](conventions/design.md#設計缺口)）。

- [ ] F1.1 `/me` 與身分狀態、建立訪客流程（暱稱、職業、等級），第一次需要身分時才建立
- [ ] F1.2 代碼 + PIN 登入與註冊、PIN 錯誤節流的倒數提示
- [ ] F1.3 Discord 登入與回呼頁、`guest_ended` 一次性提示、登出
- [ ] F1.4 角色新增、更新、刪除、切換目前角色、角色頭像（等頭像版本欄位，見「待後端定案才排入」）、PIN 更新（已有 PIN 時須輸入舊 PIN，變更成功後須重新登入）
- [ ] F1.5 Discord 綁定與解除（帳號合併已決定移除，等後端移除路由後同步契約）
- [ ] F1.6 全站 401／403 處理

**完成標準**：端對端走完「建立訪客 → 升級 → 登出 → 登入 → 綁定 Discord」。

## F2 — 即時與通知

**設計前置**：Penpot 補上跑馬燈與最新公告彈窗的畫面並核准（F2.2；在線人數已畫在 `UI-001`）。

- [ ] F2.1 `RealtimeClient`：訂閱、ack、退避重連、關閉碼、resync、`subscription.revoked`（`room`、`rooms`、`room_prefixes`）、事件分派、多分頁超過連線上限的處理
- [ ] F2.2 在線人數、跑馬燈、最新公告彈窗
- [ ] F2.3 通知列表、已讀、刪除、未讀徽章（`notification.created`）。[站內通知全部接收](flows/notifications.md)已定案，`OS-34` 已同步契約
- [ ] F2.4 大廳聊天：`chat.send`、`client_msg_id` 重送、歷史讀取、訪客發言規則
- [ ] F2.5 `character.updated` 更新角色顯示

**完成標準**：兩個瀏覽器互收大廳聊天；後端 Redis 重啟後前端收到 `system.resync` 並自動恢復訂閱；未讀數與後端一致。

## F3 — 隊伍

- [ ] F3.1 大廳列表、篩選彈窗、`preview` 缺額與桌機右欄即時預覽、`parties.changed` 節流失效。公開頻道與沿用篩選的[跨房快速加入](flows/party-join.md)已定案，`OS-32` 已同步契約
- [ ] F3.2 詳情與 viewer 遮罩、密碼驗證、公開一般與快速隊伍的進房與離房（`OS-30`）
- [ ] F3.3 建房、加入方式三選一、設定席位條件與放入自己的其他角色（`OS-29`、`OS-31`）
- [ ] F3.4 申請、審核、取消、指定席位直接加入（`OS-33`）、離隊與踢人
- [ ] F3.5 席位新增、更新、刪除、單席招募開關（`OS-33`）、整隊編輯與 409 衝突處理
- [ ] F3.6 閒置提醒與確認、隱藏、關團、關團後 72 小時唯讀詳情
- [ ] F3.7 看房隊聊、轉為隊員與房外提示（`OS-30`），在隊期間持續訂閱。右欄與隊員列預留 `messaging` 私訊切換插槽，待後端掛載路由後於 F5.2 啟用
- [ ] F3.8 我的隊伍、待審申請、參與歷史

**完成標準**包括「建隊 → 申請 → 審核 → 隊聊 → 關團」、「公開一般與快速房看房 → 指定席位加入 → 被踢」、「訪客建隊 → 登入既有會員 → 隊長交接」的端對端測試。驗收跨房快速加入時須涵蓋篩選、搶位、沒有相符房間及已有即時隊伍。收到 `subscription.revoked` 後畫面應依撤銷範圍退出或重讀。

## F4 — 公會與配對

- [ ] F4.1 公會列表、建立、設定、解散
- [ ] F4.2 三種入會方式與審核、成員與職務、轉讓、離會
- [ ] F4.3 公會公告（富文字只開放後端白名單內的格式）、公會聊天（`body_html`）
- [ ] F4.4 公會隊伍、公會行事曆（抽離共用週曆元件至 `src/shared/ui/`）
- [ ] F4.5 配對偏好與週期確認、BOSS 設定、候選總覽、草案試算與確認生成、配對紀錄
- [ ] F4.6 個人行事曆（`OS-35`，歸屬 `features/party`、共用週曆元件，以 `GET /parties?mine=true` 搭配 `status`／`time_scope` 查詢參數彙整本人已入隊的各公會與一般預約隊伍）

**完成標準**：端對端「建會 → 加入 → 填偏好 → 試算 → 生成」，成員收到 `guild.match.assigned`；降職或離會後幹部畫面立即收回。

## F5 — 管理與周邊

**前置**：後端開放回報、統計摘要、私訊、線上角色與管理路由（契約中目前標 `x-oneshort-mounted: false`）。

**設計前置**：Penpot 補上系統公告列表、問題回報表單（F5.1）與管理後台（F5.3）的畫面並核准（目前都沒有畫板）。

- [ ] F5.1 系統公告列表、問題回報（送出前提醒勿在標題或描述填個資）
- [ ] F5.2 私訊、線上角色名單
- [ ] F5.3 管理後台：公告、跑馬燈、封禁、全站隊伍與公會、回報、統計

**完成標準**：管理員端對端走完公告、封禁、強制關團；一般帳號進不了 `/admin`。

## F6 — 上線

- [ ] F6.1 核對本 Roadmap 各里程碑的完成標準、無障礙與效能檢查；確認前端已全面使用 `/api/v3`，沒有呼叫舊 API
- [ ] F6.2 前端監控：Grafana Faro（瀏覽器錯誤與 Web Vitals）
- [ ] F6.3 Demo 與正式環境部署（在後端兩個環境上線後），配合壓測與回滾演練

**完成標準**：正式環境以種子資料走完主要流程一次。

---

## 待確認事項

| # | 事項 | 目前建議 | 擋住 |
|---|---|---|---|
| FQ8 | 公開頁面 SEO／OG 預覽 | 先不做；需要時於邊緣層只對爬蟲導向後端輕量 OG 端點 | F3 |
| FQ10 | 角色頭像與公會圖示改由後端代理後，CSP `img-src` 是否收緊 | 收緊為 `'self'`、後端網域、`data:`、`blob:`，圖床不再看到使用者 IP（[conventions/security](conventions/security.md)） | F1.4 |

FQ6（只做 zh-TW）、FQ7（Grafana Faro）、FQ9（Tiptap）已於 2026-12-17 隨技術棧定案；2026-12-18 定案改採 Vite + React + TypeScript + TanStack Router 純 SPA 與靜態嚴格 CSP（[decisions/spa-vite-tanstack-router](decisions/spa-vite-tanstack-router.md)）。

## 待後端定案才排入

- 頭像與公會圖示的版本欄位：後端已決定在回應加上圖片版本（沒有圖時為 `null`，前端不發請求），取代目前「一律請求代理路由、404 顯示預設圖」與 `?v=<updated_at>` 的做法；F1.4 頭像與 F4.1 公會圖示等這項（`OS-37`，見 [flows/characters](flows/characters.md)、[flows/guild](flows/guild.md)）
- 移除帳號合併：後端已決定移除合併預覽與 `POST /me/account-merges`，Discord 只能綁定尚未被其他帳號綁定的帳號；後端移除後同步契約（F1.5，見 [flows/identity-session](flows/identity-session.md)）
- 歷史資料只保留 7 天：後端已決定組隊紀錄、公會聊天、已關閉隊伍與過期配對紀錄只保留近 7 天；F3.8 參與歷史與 F4.3 公會聊天歷史的顯示範圍，後端實作後核對
- 後端架構審查修正（已定案、尚未合併到 `develop`）：session 異動路由不收冪等鍵、變更 PIN 須舊 PIN 並重新登入、快速登入可能沒有目前角色、第一個角色自動選用、`/me.character` 帶 `code` 與 `updated_at`、移除 `party.status_changed`、只有空白的聊天回不帶 `data` 的 ack、重連或 `system.resync` 後隨機延遲重讀、預約改立即開始可送目前時間、對方離開私訊後仍可標記已讀、公會配對與偏好的數量上限；合併後由 F0.9 同步契約，並依各 flows 標註的項目核對
- 攻略（guide）不在本 Roadmap
