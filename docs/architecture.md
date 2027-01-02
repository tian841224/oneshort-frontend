---
description: 前端的分層、依賴方向、目錄與新檔案放置規則、頁面路由與文件索引；任何程式變更前先讀
doc_type: architecture
---

# 架構

前端為 Vite + React + TypeScript + TanStack Router 建置的純靜態 SPA，部署於 Vercel CDN（無前端應用伺服器、採靜態嚴格 CSP，見 [decisions/spa-vite-tanstack-router](decisions/spa-vite-tanstack-router.md)）。資料全部由瀏覽器直連後端取得：REST 經 TanStack Query 快取，WebSocket 事件預設只讓查詢失效、由 REST 重讀，聊天訊息與在線人數例外，直接寫入快取。理由見 [decisions/client-side-data](decisions/client-side-data.md) 與 [decisions/realtime-query-invalidation](decisions/realtime-query-invalidation.md)。

```text
瀏覽器（oneshort.tian1224.com）                       後端（oneshort-api.tian1224.com）
  routes/ 路由 ─► features/* ─► TanStack Query ─► shared/api ──fetch + cookie──► /api/v3
                             └► RealtimeClient ◄──事件（ID + revision）── /ws
                                  └─ 失效查詢（聊天與在線人數直接寫入）─► TanStack Query
Vercel CDN：提供靜態 SPA（index.html + JS/CSS）與靜態安全標頭（vercel.json）
```

## Layers

- 依賴方向固定為 `src/routes → src/features → src/shared`，`src/contract` 可被任何一層引用。
- `src/routes` 只組裝頁面與版面：取路由參數與搜尋參數、組合 features 的元件，不直接呼叫 API、不放業務判斷。
- `src/routeTree.gen.ts` 由 `@tanstack/router-plugin` 依 `src/routes/` 自動產生，禁止手改。
- `src/features/<功能>` 之間只透過各自 `index.ts` 匯出的項目互相使用，不深入對方的內部檔案。
- `src/features/<功能>` 不直接使用 `fetch` 或 WebSocket，一律經 `src/shared/api` 與 `src/shared/realtime`。
- `src/shared` 不引用 `src/features` 或 `src/routes`，也不認得任何業務事件或業務錯誤碼；唯一例外是 `src/shared/i18n/` 以後端錯誤碼為鍵存放文案對照表，不含處理邏輯。
- `src/contract` 只放後端契約快照（`openapi.json`）、來源紀錄（`source.json`）與由它產生的型別，禁止手改。
- 對外依賴：後端 `/api/v3`（REST）與 `/ws`（WebSocket）、Vercel 靜態託管，以及 F6 起的 Grafana Cloud（Faro 的收集端）；不連其他服務。

## Layout

```text
src/
├─ main.tsx             應用程式進入點（掛載 RouterProvider 與 QueryClientProvider）
├─ routes/              TanStack Router 檔案路由與根版面（__root.tsx），只組裝頁面
├─ routeTree.gen.ts     TanStack Router 外掛自動產生的路由樹，禁止手改
├─ features/            依後端模組分的功能：identity、party、guild、messaging、moderation、catalog、stats
├─ shared/
│  ├─ api/              openapi-fetch client、problem+json 轉 ApiError、Idempotency-Key、X-Oneshort-Session 處理
│  ├─ realtime/         RealtimeClient、房間訂閱 hook、事件分派
│  ├─ ui/               shadcn/ui 元件、設計 token 與應用外框（功能以 SidePanel 暫時取代右側欄內容。捲動位置由路由器依 main 的 data-scroll-restoration-id 保存與還原）
│  ├─ text/             純文字、HTML 白名單、Markdown 的安全渲染
│  ├─ time/             Asia/Taipei 的格式化與輸入
│  ├─ monitoring/       Faro 初始化模組（F6）
│  └─ i18n/             錯誤碼對照的文案與沒有錯誤碼時的通用文案（zh-TW）
├─ test-setup.ts        Vitest 的共用設定（每個測試後清除 Testing Library 渲染的 DOM，並以假 WebSocket 取代全域的 WebSocket），正式程式不引用
├─ mocks/               MSW 的共用 handler 與 server／browser 設定、假 WebSocket，只供測試與本機開發
└─ contract/            後端契約快照（openapi.json）、來源紀錄（source.json）與產生的型別（openapi.gen.ts），禁止手改
e2e/                    Playwright 端對端測試，涵蓋靜態畫面、共用元件、跨來源讀取主檔、session、大廳與即時連線驗證
playwright.config.ts    桌機、Android 與 iPhone 模擬設定及本機預覽啟動指令
scripts/                契約同步與檢查、首頁 JavaScript 大小檢查、部署標頭及主題初始化測試
tsr.config.json         TanStack Router 路由產生設定，Vite 外掛與 pnpm contract:check 共用
vite.config.ts          Vite 設定（固定本機 port 3000、TanStack Router 與 Tailwind 外掛）
vercel.json             Vercel SPA fallback rewrite 與靜態安全標頭
.agents/skills/         專案共用 skill（如 youtrack-sync）
.github/                PR 範本、CI workflow、Dependabot
public/                 同源靜態檔（如 theme-init.js 主題防閃爍腳本）
docs/                   本 repo 的文件：flows/ 業務規則與功能流程、modules/ 模組定位、conventions/ 慣例、decisions/ 決策；docs/progress/log.md 是只能追加的工作紀錄
```

## Placement rules

- 新頁面放 `src/routes/` 對應的檔案路由，頁面元件只引用 features 的公開項目；全站共用外框、Provider、跨頁訂閱、監控、全站錯誤邊界（`errorComponent`）與 404 頁（`notFoundComponent`）掛在 `src/routes/__root.tsx`。
- 用到搜尋參數的路由在路由檔以 `validateSearch` 驗證（[security](conventions/security.md)）。
- session 事件由 `src/shared/api` 統一發出，帶原因、不認得任何查詢鍵：
  - `changed`：回應標頭 `X-Oneshort-Session: changed`、其他分頁經 `BroadcastChannel` 的通知、`src/shared/realtime` 收到關閉碼 4401 後呼叫 `src/shared/api` 匯出的通知函式，或 `GET /me` 以外的讀取（GET）回 401 `ACCESS_SESSION_REQUIRED`。只有標頭觸發的 `changed` 會再廣播給其他分頁。短時間內的多次事件合併成一次處理（只讓 `/me` 失效一次、只重建一次 WebSocket）：第一個事件開始計 100 毫秒，時間到才通知，期間有 `expired` 就只通知 `expired`，否則依序通知收到的 `changed` 與 `member-required`。
  - `expired`：使用者觸發的寫入（非 GET）回 401 `ACCESS_SESSION_REQUIRED` 時，開啟登入對話框並說明登入已過期。聊天訊息（`chat.send`）收到同一個錯誤碼時，`src/features/messaging/api.ts` 先將錯誤交回聊天室，再呼叫 `src/shared/api` 的 `notifySessionExpired()` 發出相同通知。背景寫入加上單一請求的 middleware `asBackgroundWrite`，改發 `changed`。使用者直接觸發的讀取（例如按下「綁定 Discord」取得授權網址）加上 `asUserAction`，比照寫入發出 `expired`。
  - `member-required`：使用者觸發的寫入，或加上 `asUserAction` 的讀取回 403 `ACCESS_MEMBER_REQUIRED`。身分沒有改變，不讓 `/me` 失效，也不重建 WebSocket，只開啟快速登入說明需要會員身分。只有目前讀到的身分仍是會員時，才先重讀 `/me` 核對。
  - `identity` 查詢 `GET /me` 使用 `src/shared/api` 的 `withoutSessionEvents`，這次請求不再發出 session 事件。只有 401 `ACCESS_SESSION_REQUIRED` 轉成代表未登入的 `null`，其他 401 保留錯誤碼。
  - 接續操作或送出建角時，`identity` 會即時檢查查詢和 `isSessionEventPending()`（只計算 `changed` 與 `expired`）。事件還在合併、查詢重讀或因離線暫停時，先前的身分與期間抵達的舊回應都不能用來授權操作。讀取因人而異的資料時，先以 `sessionEventSettled()` 等通知送達再比對帳號，不當成讀取失敗。重新確認後仍以後端判斷為準。
  - 需要 session 的讀取（未讀數、我的申請、在隊跨頁訂閱等）只在 `/me` 已成功確認身分時啟用。未登入的 `null` 和尚未取得或正在重新確認身分的 `undefined` 都不啟用。隊伍聊天在身分未確認時保留對話狀態並隱藏內容，停止歷史讀取和隊聊訂閱。確認仍是同一個帳號且有在隊資格後，才重新訂閱並顯示對話。匿名使用者進入需要 session 的頁面時，頁面顯示「建立訪客或登入」的引導，不自動開對話框。唯一例外是直接開啟密碼房的網址，會回到大廳並開啟登入對話框（[party-join](flows/party-join.md)）。
  - `identity` 匯出的無畫面元件在 `src/routes/__root.tsx` 訂閱事件：`changed` 與 `expired` 都讓 `/me` 查詢失效；`expired` 與 `member-required` 開啟登入對話框。
  - `src/shared/realtime` 的 `useRealtimeConnection()` 掛在同一處，訂閱 `changed` 與 `expired` 重建 WebSocket。
- 業務規則與功能流程寫在 `docs/flows/`；`docs/modules/` 只寫模組定位、契約範圍與技術限制。
- 某功能專用的 API 呼叫、查詢 hook、事件處理、元件放 `src/features/<功能>/`，檔名慣例：`api.ts`（呼叫）、`queries.ts`（查詢鍵與 hook）、`events.ts`（即時事件處理：預設讓查詢鍵失效，例外情況直接更新快取）、`components/`、`hooks/`。
- 功能目錄名稱與後端模組一致；跨兩個以上功能都要用、且與業務無關的程式才放 `src/shared/`。
- 錯誤碼的使用者文案放 `src/shared/i18n/`，以後端錯誤碼為鍵；沒有錯誤碼可查時（網路失敗、閘道錯誤）的通用文案也放這裡；多個功能共用的狀態文案（離線、限流倒數）放同目錄的 `common-copy.ts`；功能專屬的處理流程（例如 409 重讀）留在該功能。
- 測試檔與被測檔放同目錄，命名 `*.test.ts(x)`；端對端測試放 `e2e/`；多個測試共用的 MSW handler 放 `src/mocks/`，正式程式不引用它。
- 跨頁持續訂閱（例如帳號在隊期間持續訂閱 `party:{id}:chat`）由對應功能匯出元件或 hook，在 `src/routes/__root.tsx` 底下一直保持掛載，不放進 `src/shared/realtime`。隊伍聊天的訂閱由右欄的 `ChatPanel` 負責。
- 監控（Faro）由 `src/shared/monitoring/` 初始化，於 `src/routes/__root.tsx`（或 `src/main.tsx`）啟動一次。

## Routes

存取等級對應後端路由的 `Access`：`public` 不擋；`session` 在第一次需要身分的操作時才建立訪客或登入；`member` 對訪客顯示升級提示；`admin` 對非管理員顯示 404。

路由與互動模型以 Penpot 設計 A.4 為準（[conventions/design](conventions/design.md)）：

- **原畫面彈窗（不新增路由）**：建立與編輯房間、單席與批次空位條件調整、房間篩選、房間密碼驗證、我的角色管理、建立公會、公會配對偏好、設定（主題切換），一律在原畫面開啟視窗（版面見 [ui-stack-mobile-first](decisions/ui-stack-mobile-first.md)），完成時原地更新、不切成功頁。
- **通知中心（不新增路由）**：桌機由頂列的鈴鐺展開，手機為底部的「通知」分頁，在 `src/routes/__root.tsx` 組合，每一頁都能開啟。
- **桌機右欄持久面板**統一掛載於 `src/routes/__root.tsx`，包含大廳聊天、隊聊、公會聊天、一對一私訊與房間卡即時預覽。在房內切換空位開關、調整條件、切換視圖或瀏覽公會各分頁時保留目前對話、草稿與捲動位置。手機版以底部的「聊天」切換並共用同一份草稿狀態，沒有登入時第一次開啟才載入大廳聊天。因此桌機與登入後的手機，每一頁都會訂閱 `lobby`，帳號在隊期間每一頁都會訂閱各隊伍的 `party:{id}:chat`。確認會籍後訂閱各公會的 `guild:{id}`。只有從全站聊天室清單手動選取公會才切換至該公會的對話。

| 路由 | 內容 | 存取 | 訂閱的房間 |
|---|---|---|---|
| `/` | 組隊大廳（所有房間）：房間列表、篩選彈窗、跨房快速加入、建房視窗、在線人數、跑馬燈、最新公告彈窗；桌機右欄即時預覽與大廳聊天 | public | `lobby`、`broadcast`、`parties:public` |
| `/calendar` | 個人行事曆：彙整已入隊的各公會與一般預約隊伍（共用週曆元件） | session | — |
| `/parties/$partyId` | 隊伍房間：詳情與 viewer 遮罩、看房／進房、單席招募開關、調整條件彈窗、申請與審核、成員操作（私訊／踢出／移除分身）、隱藏、關團；入隊後右欄切換到本房的隊伍聊天 | public／session | `party:{id}`（隊員、管理者與看房者）、公開隊伍 `parties:public`、公會隊伍 `guild:{id}` |
| `/me` | 帳號設定與安全：PIN、Discord 綁定與解除（角色管理與主題設定另可於原畫面彈窗開啟） | session／member | `account:{id}`（自動） |
| `/me/applications` | 我的申請（卡片內直接取消），和 `/me/parties` 是同一個畫面的不同分頁 | session | `parties:public`、隱藏中的在隊房間 `party:{id}` |
| `/me/parties` | 我的隊伍，`?view=history` 為參與紀錄 | session | 同上 |
| `/online` | 線上成員搜尋與發起私訊入口（桌機點私訊直接切右欄，手機切至私訊檢視） | public／session | `broadcast` |
| `/messages` | 私訊清單與對話檢視（供手機版與深連結使用；桌機主操作於右欄直接切換） | session | `direct:{roomId}` |
| `/guilds` | 探索公會、已加入的公會、建立公會視窗 | public（已加入清單與建立限會員） | `account:{id}`（自動接收入會審核結果） |
| `/guilds/$guildId` | 公會首頁。已加入者預設顯示公告，`?view=intro` 顯示介紹與主要成員，`?view=parties` 顯示公會隊伍，`?view=calendar` 顯示本人在本會的 BOSS 預約（都限該公會成員），`?view=settings` 顯示設定與解散。未加入者看公開介紹與入會操作 | public（入會限會員，設定與解散限會長） | `account:{id}`（自動接收入會審核結果）、`guild:{id}`（該公會成員） |
| `/guilds/$guildId/announcements` | 直接開啟公告分頁。依職務與作者顯示建立、編輯、置頂與刪除操作 | member（限該公會成員） | `guild:{id}` |
| `/guilds/$guildId/members` | 成員名單與加入時間、離會。會長與幹部可審核入會、依職務移除成員，會長可調整職務與轉讓會長 | member（限該公會成員） | `guild:{id}`，會長與幹部另訂閱 `guild:{id}:officers` |
| `/announcements`、`/bug-reports` | 系統公告、問題回報 | public | `broadcast` |
| `/auth/login`、`/auth/discord/callback` | Discord 登入失敗的返回頁與回呼，站內帳號登入、註冊在原頁開啟視窗 | public | — |
| `/admin/*` | 公告、跑馬燈、封禁、全站隊伍與公會、回報、統計 | admin | — |

## Documents

<!-- agent-workflow:doc-index:start -->
- [後端契約的前端處理慣例](conventions/backend-contract.md)：前端必須照後端行為處理的跨功能規則：session、錯誤碼、冪等、限流、失去資格、文字渲染、時間、分頁與 WebSocket；呼叫 API 或處理即時事件前先讀（covers: src/shared/api/, src/shared/realtime/, src/shared/text/, src/shared/time/, src/features/）
- [部署、設定與本機開發](conventions/deployment.md)：前端的環境、分支與部署對應、Vercel 設定、環境變數與本機啟動步驟；改部署設定、環境變數或要在本機跑前端前先讀（covers: vite.config.ts, vercel.json, package.json, compose.yaml, scripts/compose-https.ts, scripts/local-https.ts, .env.example, .github/workflows/）
- [設計稿索引](conventions/design.md)：Penpot 設計稿的位置、版本與畫板命名、各 Roadmap 項目對應的需求與畫板、核准狀態與設計缺口；實作或驗收畫面前先讀（covers: src/routes/, src/features/, src/shared/ui/, public/theme-init.js）
- [功能模組的寫法](conventions/feature-module.md)：功能目錄（src/features/&lt;功能&gt;）內部的檔案分工、命名與相依規則；新增或修改功能程式前先讀（covers: src/features/）
- [前端資安規則](conventions/security.md)：前端的安全規則：CSP、網址與連結、登入後導向、機密、安全標頭與供應鏈檢查；改頁面設定、處理網址或開 PR 前先讀（covers: src/, vercel.json, vite.config.ts, .github/）
- [技術棧](conventions/tech-stack.md)：前端允許使用的框架、函式庫與工具（2026-12-18 定案、2026-12-19 補充），以及各自的使用限制；新增依賴或選用套件前先讀（covers: package.json, src/, e2e/）
- [測試、CI 與完成的定義](conventions/testing.md)：前端五層測試（靜態、單元、元件、端對端、非功能）各自必測的場景、改到什麼要補什麼測試與跑什麼指令、撰寫規則、CI 關卡與完成的定義；寫測試、收工或開 PR 前先讀（covers: src/, e2e/, scripts/, vercel.json, vite.config.ts, playwright.config.ts, .github/workflows/）
- [畫面狀態、無障礙與效能](conventions/ui-quality.md)：畫面的載入、空、錯誤與 404 狀態、無障礙標準、效能預算與瀏覽器支援；寫頁面、元件或收工驗收畫面前先讀（covers: src/routes/, src/features/, src/shared/ui/, e2e/）
- [所有後端資料只在瀏覽器抓](decisions/client-side-data.md)：為什麼所有後端資料只在瀏覽器抓、不設前端伺服器或代理；修改資料取得方式前先讀（covers: src/routes/, src/shared/api/）
- [API 型別只從後端匯出的 OpenAPI 產生](decisions/contract-from-backend-openapi.md)：為什麼 API 型別只從後端匯出的 OpenAPI 產生、如何同步與呼叫；改 API 呼叫方式或契約同步前先讀（covers: src/contract/, src/shared/api/, scripts/）
- [首頁 JavaScript 大小只供參考，不設上限](decisions/home-javascript-size.md)：為什麼首頁 JavaScript 大小不設上限、改用哪些檢查，以及哪些情況沒有自動檢查；調整首頁大小檢查或新增首頁匯入前先讀（covers: scripts/check-size.ts, scripts/check-size.test.ts）
- [REST 資料經 TanStack Query，WebSocket 事件只讓查詢失效](decisions/realtime-query-invalidation.md)：為什麼 REST 資料一律經 TanStack Query、WebSocket 事件只讓查詢失效，以及單一 RealtimeClient 的責任；改資料快取或即時事件處理前先讀（covers: src/shared/realtime/, src/features/）
- [Vite + React + TanStack Router（純 SPA）與靜態嚴格 CSP](decisions/spa-vite-tanstack-router.md)：為什麼選 Vite + React + TanStack Router（純 SPA）與靜態嚴格 CSP；改建置工具、路由架構或 CSP 策略前先讀（covers: src/routes/, src/routeTree.gen.ts, vite.config.ts, vercel.json, src/features/catalog/）
- [表單、搜尋參數、長列表與無障礙檢查的依賴選擇](decisions/supplementary-dependencies.md)：表單、網址搜尋參數、長列表與無障礙檢查的套件分工，調整這些工具前先讀（covers: src/routes/, src/features/identity/, src/features/messaging/, src/features/party/, src/features/stats/, e2e/）
- [Tailwind CSS v4 + shadcn/ui，手機優先](decisions/ui-stack-mobile-first.md)：為什麼選 Tailwind CSS v4 + shadcn/ui、手機優先，以及 Penpot 設計 token 的對應方式；加元件、改樣式或主題前先讀（covers: src/shared/ui/, src/routes/）
- [全站字型使用自架的 Noto Sans TC](decisions/web-font-noto-sans-tc.md)：為什麼全站字型用自架的 Noto Sans TC、怎麼載入，以及 Penpot 設計稿字型與實作不同時以哪個為準；加字型、改字重或調整字型載入前先讀（covers: src/main.tsx, src/shared/ui/, package.json）
- [角色管理與頭像](flows/characters.md)：角色新增、編輯、刪除、切換目前角色與角色頭像的流程與業務規則；改角色管理或頭像前先讀（covers: src/features/identity/）
- [大廳、隊伍與公會聊天](flows/chat.md)：大廳、隊伍與公會聊天的發送、去重、歷史補齊、看房隊聊權限、在隊跨頁訂閱與右欄狀態保留的流程與業務規則；改聊天功能前先讀（covers: src/features/messaging/, src/shared/realtime/）
- [私訊與線上成員](flows/direct-messages.md)：一對一私訊的發起、右欄切換、離開狀態，以及線上成員搜尋與私訊入口的流程與業務規則；改私訊或線上成員功能前先讀（covers: src/features/messaging/, src/features/stats/）
- [公會 BOSS 配對與公會行事曆](flows/guild-matching.md)：公會 BOSS 設定、成員配對偏好、幹部試算與確認生成，以及公會行事曆的流程與業務規則；改公會配對或行事曆前先讀（covers: src/features/guild/）
- [公會與入會](flows/guild.md)：公會探索、建立、入會審核、成員職務、公會公告、公會隊伍、即時權限收回與公會圖示的流程與業務規則；改公會功能前先讀（covers: src/features/guild/）
- [訪客、登入與 session](flows/identity-session.md)：延遲建立訪客、帳號＋PIN 與 Discord 登入、session 異動、401／403 與登出的流程與業務規則；改登入或身分流程前先讀（covers: src/features/identity/, src/shared/api/）
- [站內通知](flows/notifications.md)：站內通知清單、已讀、清除、前往房間與未讀數的流程與業務規則；改通知中心前先讀（covers: src/features/messaging/）
- [大廳找房與加入隊伍](flows/party-join.md)：大廳找房、篩選、預覽、跨房快速加入、密碼驗證、看房、申請加入、審核與取消申請的流程與業務規則；改大廳、加入或審核流程前先讀（covers: src/features/party/）
- [建房與房內管理](flows/party-room.md)：建房、編輯房間、席位條件、單席招募開關、成員操作、整隊編輯衝突、閒置提醒與關團的流程與業務規則；改建房或隊伍房內操作前先讀（covers: src/features/party/）
- [個人行事曆（`OS-35`）](flows/personal-calendar.md)：個人行事曆彙整本人已入隊的公會與一般預約隊伍的流程與業務規則；改 /calendar 或共用週曆前先讀（covers: src/features/party/）
- [系統公告、跑馬燈、問題回報與管理後台](flows/system-announcements.md)：系統公告、最新公告彈窗、跑馬燈、問題回報與管理後台存取的流程與業務規則；改公告、回報或 /admin 前先讀（covers: src/features/moderation/）
- [主題偏好（`OS-36`）](flows/theme-preference.md)：全站五款主題的預覽、儲存、取消與防閃爍初始化的流程與規則；改主題或 public/theme-init.js 前先讀（covers: src/shared/ui/, public/theme-init.js）
- [名詞表](glossary.md)：前端文件、畫面文案與程式共用的名詞定義，以及畫面用語與契約值的對照；看到同一概念有不同叫法，或命名、寫文案前先讀
- [功能模組總覽](modules/README.md)：前端 7 個功能模組（src/features/*）與 src/shared/ 的定位、分類邊界、跨模組依賴，以及 Roadmap、YouTrack 與業務規則文件的總對照；規劃功能或判斷程式歸屬前先讀（covers: src/features/, src/shared/）
- [`features/catalog` — 遊戲主檔](modules/catalog.md)：catalog 模組的定位、契約範圍、查詢快取與顯示 fallback；查詢或顯示職業、地圖、副本／BOSS 主檔前先讀（covers: src/features/catalog/）
- [`features/guild` — 公會與自動配對](modules/guild.md)：guild 模組的定位、契約範圍、共用狀態與技術限制；實作公會、入會、公告、行事曆或 BOSS 配對前先讀（業務規則見 docs/flows/guild.md、guild-matching.md）（covers: src/features/guild/）
- [`features/identity` — 身分與角色](modules/identity.md)：identity 模組的定位、契約範圍、共用狀態與技術限制；實作登入、訪客、角色、Discord 綁定或解除前先讀（業務規則見 docs/flows/identity-session.md、characters.md）（covers: src/features/identity/）
- [`features/messaging` — 聊天與站內通知](modules/messaging.md)：messaging 模組的定位、契約範圍、右欄面板狀態拆層與技術限制；實作聊天、私訊或通知中心前先讀（業務規則見 docs/flows/chat.md、direct-messages.md、notifications.md）（covers: src/features/messaging/）
- [`features/moderation` — 系統公告、跑馬燈、回報與管理後台](modules/moderation.md)：moderation 模組的定位、契約範圍與技術限制；實作系統公告、跑馬燈、問題回報或管理後台前先讀（業務規則見 docs/flows/system-announcements.md）（covers: src/features/moderation/）
- [`features/party` — 隊伍與個人行事曆](modules/party.md)：party 模組的定位、契約範圍、共用狀態與技術限制；實作大廳、建房、席位、申請審核、房內操作或個人行事曆前先讀（業務規則見 docs/flows/party-*.md、personal-calendar.md）（covers: src/features/party/）
- [`features/stats` — 在線統計與線上成員](modules/stats.md)：stats 模組的定位、契約範圍與技術限制；實作在線人數、線上成員搜尋或統計摘要前先讀（業務規則見 docs/flows/direct-messages.md）（covers: src/features/stats/）
<!-- agent-workflow:doc-index:end -->

## Unverified

- 已核對的項目包括應用程式入口 `src/main.tsx`、`src/routes/`、`src/routeTree.gen.ts`、`src/test-setup.ts`（F0.1）、`src/contract/` 與契約同步腳本（F0.2）、`src/shared/api/` 和 `src/shared/i18n/`（F0.3）。
- F0.4 已建立 `src/shared/ui/` 的共用元件與主題樣式，並以 `public/theme-init.js` 在畫面顯示前套用主題。
- 唯讀功能可參照 `src/features/catalog/` 的 `api.ts`、`queries.ts`、`index.ts` 與 `catalog.test.tsx`。`e2e/catalog.tsx` 僅供本機後端整合測試使用。其餘功能與共用目錄待建立時再核對。
- `pnpm check` 已包含契約、建置大小與覆蓋率檢查。CI 的 `check` 驗證前端，`e2e` 依固定版本啟動後端並跑三種裝置，詳見 [測試規範](conventions/testing.md)。
