# Roadmap — 開發順序

**目前狀態（2026-12-29）**　F0 已完成 10／10 項。F0.5 已驗收 Demo 公開存取與分支專屬設定。正式部署驗收與移除過渡設定排在 F6.3。F1.1 已完成訪客建角、分頁間的身分同步與手機、桌機畫面驗收。F1.2 已合併，帳號登入、註冊、訪客原地升級與首次建角通過驗收。F1.3 已合併，提供 Discord 登入、會員登出、訪客編輯角色及設定、選單改版。F1.4 至 F1.6 的角色管理、登入帳號與 PIN、Discord 綁定、登入過期與會員限定提示已合併。真正的 Discord 登入、綁定與解除待部署到 Demo 後以實際帳號驗收。角色頭像（`OS-37`）另行開發。F2.1 即時連線與 F2.2 的在線人數已合併，F2 其餘項目隨對應功能進行。F3.1 的大廳、F3.2 的房間頁與 F3.3 的建房已合併。F3.4 的審核申請、取消申請與踢人已合併。F3.5 的席位調整與編輯房間已合併。F3.6 的閒置確認、隱藏與已關閉的房間頁已合併。F2.4 的大廳聊天已合併。F3.7 的隊伍聊天已合併。F3.8 的我的隊伍、我的申請與參與紀錄已完成開發，待 PR 檢查與合併。F2.3 的通知中心與 F2.5 的角色更新已合併。F5.2 的桌機線上成員、聊天的 tag 與核對發言角色已提前開發並合併。F0.4 的 [PR #34](https://github.com/tian841224/oneshort-frontend/pull/34) 已合併至 `develop`，CI 通過。F0.6、F0.7 的 [PR #43](https://github.com/tian841224/oneshort-frontend/pull/43) 通過九項必要檢查，合併後已啟用自動修正。F0.9 已核對契約，固定版本見 [`source.json`](../src/contract/source.json)。

## 使用規則

1. 依序做：F0 → F1 → F2 → F3，F4 與 F5 可並行，最後 F6。
2. 每個里程碑先在 Penpot 定手機版主要畫面與狀態，再實作，最後以本機真實後端做端對端驗收。各項目對應的畫板與尚未設計的畫面見 [conventions/design](conventions/design.md)；列在「設計缺口」的畫面，補好畫板並核准後才開工。
3. 一個項目 = 一個分支、一個 PR；完成時把 `[ ]` 改成 `[x]`。已完成的項目下仍有未勾選的子項時，代表那部分另行開發或待部署後驗收，仍是待辦。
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
- [x] F0.2 契約同步：同步腳本（下載後端 `develop` 或指定 commit 的契約，把 `ref`、`commit`、SHA-256 寫回 `source.json`）、openapi-typescript 產生型別、CI 比對快照的 SHA-256 並以快照重新產生型別比對；SHA-256 一律以 LF 換行的內容計算（`.gitattributes` 固定 LF，Windows 本機的工作副本可能是 CRLF）
- [x] F0.3 `src/shared/api`：openapi-fetch client、problem+json 轉 `ApiError`、`Idempotency-Key`、`X-Oneshort-Session` 處理與跨分頁 `BroadcastChannel` 通知、5xx 與離線處理、錯誤碼文案
- [x] F0.4 UI 基礎已依[核准畫板](conventions/design.md#f04-全站狀態)實作。手機優先的版面外框、桌機右欄、單層抽屜與多步驟全螢幕彈出層沿用[元件與樣式決策](decisions/ui-stack-mobile-first.md)。五款主題支援預覽、取消與本機儲存（`OS-36`），由 `public/theme-init.js` 讀取 `localStorage` 偏好並在首次繪製前套用。全站錯誤、404、離線提示及正式 CSP 已通過端對端測試。
- [x] F0.5 [Vercel Demo 部署與驗收](conventions/deployment.md)
  - [x] Demo（[PR #37](https://github.com/tian841224/oneshort-frontend/pull/37)，`caf7248`）已核對分支與自訂網域、公開存取、API 與 WebSocket 網址、SPA 深層連結與重新整理、CSP 及安全標頭。
  - [x] 已設定並讀回 `demo` 分支專屬的 `VITE_API_BASE_URL` 與 `VITE_WS_URL`，網址與現行 Demo 建置產物一致。其他分支保留 Preview 共用值。
- [x] F0.6 測試基礎：依 [conventions/testing](conventions/testing.md) 建立五層測試，沿用 F0.4 的三種 Playwright 裝置、axe、CSP 違規偵測與 `pnpm test:e2e`。本機與 [CI](https://github.com/tian841224/oneshort-frontend/actions/runs/50764674420/job/156652329806) 都使用 `source.json` 指定的後端版本，三種裝置共 27 項測試全數通過。
  - [x] [Catalog 資料層](modules/catalog.md)與整合測試：三類主檔查詢、快取與 ID 對照，Testing Library 搭配 MSW 驗證查詢，測試專用頁面以三種裝置連接本機後端。預覽固定 port 3000，僅將正式 CSP 的 `connect-src` 與 `img-src` 後端來源換成本機。
  - [x] 三種裝置以本機 HTTPS 呼叫 `POST /dev/sessions` 取得測試 session，驗證瀏覽器跨來源帶同一個 `Secure` cookie 呼叫 `GET /me`。桌機、Android 與 iPhone WebKit 模擬均通過。
  - [x] Vitest v8 覆蓋率門檻、其餘 `vercel.json` 標頭斷言與建置大小檢查腳本。

- [x] F0.7 CI 與資安檢查：`check` 執行 `pnpm check`，`e2e` 依 `source.json` 取出後端，以 HTTPS 跑三種裝置。保留原有資安掃描與 Dependabot。已依[測試規範](conventions/testing.md)將九項檢查設為 `develop` 必要檢查，全數通過並確認規則生效後，已設定 `AUTOFIX_ENABLED=true`。
- [x] F0.8 專案 skill：`local`、`finish-task`、`open-pr` 已於 F0.0 建立於 `.agents/skills/`（`youtrack-sync` 先前已建立）
- [x] F0.9 契約與後端行為核對完成。F0.7 已同步契約並修正錯誤碼與冪等鍵測試，本次確認現有呼叫端相容。
  - `OS-40`、`OS-41` 已核對[席位條件、大廳篩選](flows/party-join.md)。`OS-42` 已核對[頭像](flows/characters.md)與[公會圖示](flows/guild.md)的舊版圖片契約。現行契約已改為上傳圖檔並依版本讀取。
  - 已核對[登入、PIN 與 session](conventions/backend-contract.md)。登出、更新 PIN、建立測試 session 不帶冪等鍵。`/me` 的角色使用 `IdentityMeCurrentCharacter`，快速登入與 Discord 登入使用 `IdentityCharacterItem`，三者皆允許 `null`。`party.status_changed` 只保留即時事件。
  - 已核對[預約改立即開始、整隊編輯招募權限](flows/party-room.md)及[快速加入最多嘗試前 10 間](flows/party-join.md)。
  - 契約已移除帳號合併預覽與 `POST /me/account-merges`，已區分[兩種 Discord 綁定衝突](flows/identity-session.md)。
  - 已核對[公會描述與公告](flows/guild.md)、[配對偏好上限與紀錄保留](flows/guild-matching.md)、[組隊紀錄](flows/party-room.md)及[公會聊天歷史](flows/chat.md)。

**完成標準**：本機端對端測試透過測試專用頁面，驗證前端可跨來源讀取[職業、地圖與副本／BOSS 主檔](modules/catalog.md)。正式首頁不加主檔畫面，顯示與操作由各功能實作。三種裝置均須透過本機 HTTPS 向後端發出 `POST /dev/sessions`，再由瀏覽器跨來源帶同一個 `Secure` session cookie 成功呼叫 `GET /me`。CI 全綠。

## F1 — 身分

**設計前置**　F1.1 曾核對第 282 版訪客流程。F1.2 以 [B4.2 第 14 版補圖](conventions/design.md#f12-角色選單與快速登入) 的 30 組手機、桌機畫面驗收，B15 僅供追溯，B31–B36 只作後續預覽。F1.3 依[改版稿](conventions/design.md#f13-設定我的角色與-discord-登入)驗收。F1.4–F1.6 依[改版稿](conventions/design.md#f14f16-角色管理登入設定與-discord-綁定)驗收。

- [x] F1.1 `/me` 與身分狀態、建立訪客流程（暱稱、職業、等級），第一次需要身分時才建立
  - [x] 建立訪客時驗收[職業主檔](modules/catalog.md)載入失敗與重試。分別模擬跨來源請求失敗、後端回傳 429 且附 `Retry-After`，確認錯誤提示與可重試時點符合[重試規則](conventions/backend-contract.md)。
- [x] F1.2 頂列文字設定與角色選單、帳號與 PIN 登入、註冊、訪客原地升級、錯誤倒數、首次建角與角色清單（`OS-3`、`OS-43`）
  - [x] [角色代碼](flows/characters.md)緊接角色名稱，訪客建角免填。登入及註冊均使用 4 至 16 碼的 `account_name` 與 PIN，必填 `intent`。登入後沒有角色就直接開建角，關閉後仍可從「會員」選單再開。
- [x] F1.3 [Discord 登入與回呼頁](flows/identity-session.md)、會員登出、[訪客編輯角色](flows/characters.md)、設定視窗與角色選單改版
  - [ ] 部署到 Demo 後以實際 Discord 帳號驗收登入、取消授權與訪客升級。
- [x] F1.4 會員的[多角色新增、更新、停用、刪除](flows/characters.md)、在選單直接切換並變更主角色、缺碼時補碼、設定登入帳號與 PIN、變更 PIN 後重新登入
  - [ ] 角色頭像（`icon_version`，`OS-37`）另行開發。
- [x] F1.5 [Discord 綁定與解除](flows/identity-session.md)、已綁定其他帳號或其他 Discord 時的提示
  - [ ] 部署到 Demo 後以實際 Discord 帳號驗收綁定、取消授權與解除。
- [x] F1.6 全站 401／403 處理：登入過期與會員限定時開啟快速登入並說明原因

**完成標準**：端對端走完「建立訪客 → 升級 → 登出 → 登入 → 綁定 Discord」。

## F2 — 即時與通知

**設計前置**：Penpot 補上跑馬燈與最新公告彈窗的畫面並核准（F2.2；在線人數已畫在 `UI-001`）。

- [x] F2.1 `RealtimeClient`：訂閱、ack、退避重連、關閉碼、resync、`subscription.revoked`（`room`、`rooms`、`room_prefixes`）、事件分派、多分頁超過連線上限的處理
- [ ] F2.2 在線人數（已完成）、跑馬燈、最新公告彈窗
- [x] F2.3 [站內通知](flows/notifications.md)：清單、已讀、全部清除、未讀數（`notification.created`）與前往房間，並顯示隊伍與公會名稱
- [x] F2.4 [大廳聊天](flows/chat.md)：`chat.send`、`client_msg_id` 重送、歷史讀取、訪客發言規則、傳送太頻繁時鎖定並自動重送
- [x] F2.5 `character.updated` [更新角色顯示](flows/characters.md)

**完成標準**：兩個瀏覽器互收大廳聊天；後端 Redis 重啟後前端收到 `system.resync` 並自動恢復訂閱；未讀數與後端一致。

## F3 — 隊伍

- [x] F3.1 大廳列表、篩選彈窗、`preview` 空位與桌機右欄即時預覽、`parties.changed` 節流失效、沿用篩選的[跨房快速加入](flows/party-join.md)
- [x] F3.2 詳情與 viewer 遮罩、密碼驗證、公開一般與快速隊伍的進房與離房（`OS-30`）、指定席位直接加入與送出申請（`OS-33`）、離隊
- [x] F3.3 建立一般與快速隊伍、加入方式三選一、設定席位條件與放入自己的其他角色（`OS-29`、`OS-31`）、房間頁的空位備註、關閉房間
- [x] F3.4 審核申請、取消申請與踢人（送出申請、指定席位加入與離隊已於 F3.2 完成）
- [x] F3.5 席位新增、更新、刪除、單席招募開關（`OS-33`）、編輯房間、整隊編輯與 409 衝突處理，房主的其他角色直接加入。手動佔位不開發
- [x] F3.6 閒置提醒與確認、隱藏與重新公開、關團後 72 小時唯讀詳情（關閉房間已於 F3.3 完成）
- [x] F3.7 [隊伍聊天](flows/chat.md)（`OS-30`）：在隊期間不論在哪一頁都持續訂閱並顯示未讀數，在大廳聊天與各隊伍之間切換。擁有者決定還沒入隊時不顯示隊伍聊天，看房期間也一樣。私訊入口於 F5.2 加入
- [x] F3.8 [我的隊伍、參與紀錄](flows/party-room.md)與[待審申請](flows/party-join.md)，共用同一個「隊伍」畫面。關團後的私訊入口於 F5.2 加入

**完成標準**包括「建隊 → 申請 → 審核 → 隊聊 → 關團」、「公開一般與快速房看房 → 指定席位加入 → 被踢」、「訪客建隊 → 登入既有會員 → 隊長交接」的端對端測試。驗收跨房快速加入時須涵蓋篩選、搶位、沒有相符房間及已有即時隊伍。收到 `subscription.revoked` 後畫面應依撤銷範圍退出或重讀。

## F4 — 公會與配對

- [x] F4.1 [公會列表、建立、設定、解散](flows/guild.md)與內建公會圖示。[畫面](conventions/design.md#f41-公會列表公會首頁建立與設定)已核准
- [x] F4.2 三種入會方式與審核、成員與職務、轉讓、離會
- [x] F4.3 公會公告（富文字只開放後端白名單內的格式）、公會聊天（`body_html`）
- [x] F4.4 公會隊伍、公會行事曆
  - [x] [公會隊伍](flows/guild.md#公會隊伍)
  - [x] [公會行事曆](flows/guild-matching.md#公會行事曆)（共用週曆元件在 `src/shared/ui/`）
- [ ] F4.5 配對偏好與週期確認、BOSS 設定、候選總覽、草案試算與確認生成、配對紀錄
- [ ] F4.6 個人行事曆（`OS-35`，歸屬 `features/party`、共用週曆元件，以 `GET /parties?mine=true` 搭配 `status`／`time_scope` 查詢參數彙整本人已入隊的各公會與一般預約隊伍）

**完成標準**：端對端「建會 → 加入 → 填偏好 → 試算 → 生成」，成員收到 `guild.match.assigned`；降職或離會後幹部畫面立即收回。

## F5 — 管理與周邊

**前置**：後端開放回報、統計摘要、私訊與管理路由（契約中目前標 `x-oneshort-mounted: false`）。

**設計前置**：Penpot 補上系統公告列表、問題回報表單（F5.1）與管理後台（F5.3）的畫面並核准（目前都沒有畫板）。

- [ ] F5.1 系統公告列表、問題回報（送出前提醒勿在標題或描述填個資）
- [ ] F5.2 私訊、線上成員
  - [x] 桌機左側的[線上成員](flows/direct-messages.md)與搜尋（`OS-76`），聊天的 [tag 發言人與核對發言角色](flows/chat.md)（`OS-80`）。後端已開放，提前開發。
  - [ ] 私訊，以及手機的 `/online`。
- [ ] F5.3 管理後台：公告、跑馬燈、封禁、全站隊伍與公會、回報、統計

**完成標準**：管理員端對端走完公告、封禁、強制關團；一般帳號進不了 `/admin`。

## F6 — 上線

- [ ] F6.1 核對本 Roadmap 各里程碑的完成標準、無障礙與效能檢查；確認前端已全面使用 `/api/v3`，沒有呼叫舊 API
- [ ] F6.2 前端監控：Grafana Faro（瀏覽器錯誤與 Web Vitals）
- [ ] F6.3 Demo 與正式環境部署（在後端兩個環境上線後），配合壓測與回滾演練
  - [ ] 下次部署 `demo` 時，比對新建置產物中的 API 與 WebSocket 網址和該分支的 `VITE_API_BASE_URL`、`VITE_WS_URL`，記錄部署版本及結果。若在 F6.3 前已驗收，當次即可勾選。
  - [ ] 依[部署規範](conventions/deployment.md)核對 `master` 的正式自訂網域、Production 環境變數、公開存取、SPA 路由、CSP 與安全標頭。
  - [ ] 確認 `develop`、`demo`、`master` 都有 `package.json` 後，移除 `vercel.json` 的 `ignoreCommand`，核對後續建置正常。

**完成標準**：正式環境以種子資料走完主要流程一次。

---

## 待確認事項

| # | 事項 | 目前建議 | 擋住 |
|---|---|---|---|
| FQ8 | 公開頁面 SEO／OG 預覽 | 先不做；需要時於邊緣層只對爬蟲導向後端輕量 OG 端點 | F3 |

FQ11 已於 2026-12-21 定案並完成本機驗收。採用[前後端直接支援 HTTPS](decisions/client-side-data.md#consequences)，WebSocket 使用 WSS，保留 session cookie 的 `Secure` 屬性。未指定憑證時保留 HTTP 開發模式。

FQ10（CSP `img-src` 只放行後端網域，見 [conventions/security](conventions/security.md)）已於 2026-12-20 定案。FQ6（只做 zh-TW）、FQ7（Grafana Faro）、FQ9（Tiptap）已於 2026-12-17 隨技術棧定案；2026-12-18 定案改採 Vite + React + TypeScript + TanStack Router 純 SPA 與靜態嚴格 CSP（[decisions/spa-vite-tanstack-router](decisions/spa-vite-tanstack-router.md)）。

## 待後端定案才排入

- 角色清單的已刪除欄位：目前契約的角色清單仍會回傳已刪除的角色，前端只能以「停用且沒有 `player_code`」推測，無法與停用後缺代碼的真實角色區分（見[角色管理](flows/characters.md)）。請後端在契約提供明確的已刪除欄位，或讓清單不回傳已刪除的角色，定案並同步契約後移除前端推測。
- 席位是不是本人的角色：房間詳情沒有標示，前端只能以本人的角色清單比對席位。刪除角色不會讓它離隊，清單不再回傳已刪除的角色後，房主自己已刪除的分身會誤顯示「踢出」，按下後端回 403，不影響資料（見[隊伍模組](modules/party.md)）。請後端在席位的成員資料標示是否為本人的角色，定案並同步契約後改用該欄位，移除前端比對。
- 公會圖示的版本算法：契約只說明 `icon_version` 是版本，前端依目前後端的行為，以內建圖檔的 SHA-256 比對要顯示哪一款（見[公會模組](modules/guild.md)）。請後端在契約寫明版本是圖檔內容的 SHA-256，定案前後端更改算法會讓所有公會顯示預設盾徽。
- 攻略（guide）不在本 Roadmap
