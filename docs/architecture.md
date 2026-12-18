---
description: 前端的分層、依賴方向、目錄與新檔案放置規則、頁面路由與文件索引；任何程式變更前先讀
doc_type: architecture
---

# 架構

前端為 Vite + React + TypeScript + TanStack Router 建置的純靜態 SPA，部署於 Vercel CDN（無前端應用伺服器、採靜態嚴格 CSP，見 [decisions/spa-vite-tanstack-router](decisions/spa-vite-tanstack-router.md)）。資料全部由瀏覽器直連後端取得：REST 經 TanStack Query 快取，WebSocket 事件只讓查詢失效、由 REST 重讀。理由見 [decisions/client-side-data](decisions/client-side-data.md) 與 [decisions/realtime-query-invalidation](decisions/realtime-query-invalidation.md)。

```text
瀏覽器（oneshort.tian1224.com）                       後端（oneshort-api.tian1224.com）
  routes/ 路由 ─► features/* ─► TanStack Query ─► shared/api ──fetch + cookie──► /api/v3
                             └► RealtimeClient ◄──事件（ID + revision）── /ws
                                  └─ 失效查詢 ─► TanStack Query
Vercel CDN：提供靜態 SPA（index.html + JS/CSS）與靜態安全標頭（vercel.json）
```

## Layers

- 依賴方向固定為 `src/routes → src/features → src/shared`，`src/contract` 可被任何一層引用。
- `src/routes` 只組裝頁面與版面：取路由參數與搜尋參數、組合 features 的元件，不直接呼叫 API、不放業務判斷。
- `src/routeTree.gen.ts` 由 `@tanstack/router-plugin` 依 `src/routes/` 自動產生，禁止手改。
- `src/features/<功能>` 之間只透過各自 `index.ts` 匯出的項目互相使用，不深入對方的內部檔案。
- `src/features/<功能>` 不直接使用 `fetch` 或 WebSocket，一律經 `src/shared/api` 與 `src/shared/realtime`。
- `src/shared` 不引用 `src/features` 或 `src/routes`，也不認得任何業務事件或業務錯誤碼；唯一例外是 `src/shared/i18n/` 以後端錯誤碼為鍵存放文案對照表，不含處理邏輯。
- `src/contract` 只放由後端 `api/openapi.json` 產生的型別，禁止手改。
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
│  ├─ ui/               shadcn/ui 元件與設計 token
│  ├─ text/             純文字、HTML 白名單、Markdown 的安全渲染
│  ├─ time/             Asia/Taipei 的格式化與輸入
│  ├─ monitoring/       Faro 初始化模組（F6）
│  └─ i18n/             錯誤碼對照的文案（zh-TW）
├─ mocks/               MSW 的共用 handler 與 server／browser 設定，只供測試與本機開發
└─ contract/            後端契約產生的型別，禁止手改
e2e/                    Playwright 端對端測試，接本機後端
scripts/                同步契約等開發腳本
vite.config.ts          Vite 設定（固定本機 port 3000、TanStack Router 與 Tailwind 外掛）
vercel.json             Vercel SPA fallback rewrite 與靜態安全標頭
.agents/skills/         專案共用 skill（如 youtrack-sync）
.github/                PR 範本、CI workflow、Dependabot
docs/                   本 repo 的文件；docs/progress/log.md 是只能追加的工作紀錄
```

## Placement rules

- 新頁面放 `src/routes/` 對應的檔案路由，頁面元件只引用 features 的公開項目；全站共用外框、Provider、跨頁訂閱與監控掛在 `src/routes/__root.tsx`。
- 某功能專用的 API 呼叫、查詢 hook、事件處理、元件放 `src/features/<功能>/`，檔名慣例：`api.ts`（呼叫）、`queries.ts`（查詢鍵與 hook）、`events.ts`（即時事件處理：預設讓查詢鍵失效，例外情況直接更新快取）、`components/`、`hooks/`。
- 功能目錄名稱與後端模組一致；跨兩個以上功能都要用、且與業務無關的程式才放 `src/shared/`。
- 錯誤碼的使用者文案放 `src/shared/i18n/`，以後端錯誤碼為鍵；功能專屬的處理流程（例如 409 重讀）留在該功能。
- 測試檔與被測檔放同目錄，命名 `*.test.ts(x)`；端對端測試放 `e2e/`；多個測試共用的 MSW handler 放 `src/mocks/`，正式程式不引用它。
- 跨頁持續訂閱（例如帳號在隊期間持續訂閱 `party:{id}:chat`）由對應功能匯出無畫面元件或 hook，掛在 `src/routes/__root.tsx` 內，不放進 `src/shared/realtime`。
- 監控（Faro）由 `src/shared/monitoring/` 初始化，於 `src/routes/__root.tsx`（或 `src/main.tsx`）啟動一次。

## Routes

存取等級對應後端路由的 `Access`：`public` 不擋；`session` 在第一次需要身分的操作時才建立訪客或登入；`member` 對訪客顯示升級提示；`admin` 對非管理員顯示 404。

路由與互動模型以 Penpot A.4 為準：

- **原畫面彈窗（不新增路由）**：建立與編輯房間、單席與批次空位條件調整、房間篩選、房間密碼驗證、我的角色管理、建立公會、公會配對偏好、設定 → 偏好 → 主題切換，一律在原畫面開啟視窗（桌機 Dialog／手機 Drawer），完成時原地更新、不切成功頁。
- **桌機右欄持久面板**：大廳聊天、隊聊、公會聊天、一對一私訊與房間卡即時預覽統一掛載於 `src/routes/__root.tsx` 的右側持久面板；在房內切換空位開關、調整條件或切換視圖時保留目前對話、草稿與捲動位置。手機版透過抽屜或對應視圖切換並共用同一份草稿狀態。

| 路由 | 內容 | 存取 | 訂閱的房間 |
|---|---|---|---|
| `/` | 組隊大廳（所有房間）：房間列表、篩選彈窗、跨房快速加入、在線人數、跑馬燈、最新公告彈窗；桌機右欄即時預覽與大廳聊天 | public | `lobby`、`broadcast`、`parties:public` |
| `/calendar` | 個人行事曆：彙整已入隊的各公會與一般預約隊伍（共用週曆元件） | session | — |
| `/parties/$partyId` | 隊伍房間：詳情與 viewer 遮罩、看房／進房、單席招募開關、調整條件彈窗、申請與審核、成員操作（私訊／踢出／移除分身）、閒置確認、關團；右欄切換本房隊聊 | public／session | `party:{id}`、`party:{id}:chat` |
| `/me` | 帳號設定與安全：PIN、Discord 綁定與解除、帳號合併（角色管理與主題設定另可於原畫面彈窗開啟） | session／member | `account:{id}`（自動） |
| `/me/applications` | 我的申請（卡片內直接取消） | session | — |
| `/me/parties` | 我的隊伍、參與歷史 | session | — |
| `/notifications` | 通知中心（全部接收、已讀、刪除、閒置確認） | session | `account:{id}` |
| `/online` | 線上成員搜尋與發起私訊入口（桌機點私訊直接切右欄，手機切至私訊檢視） | public／session | `broadcast` |
| `/messages` | 私訊清單與對話檢視（供手機版與深連結使用；桌機主操作於右欄直接切換） | session | `direct:{roomId}` |
| `/guilds` | 探索公會與我的公會（建立公會採原畫面彈窗） | public／member | — |
| `/guilds/$guildId` | 公會首頁、原地展開公告、成員（含加入時間）、入會審核、公會隊伍、公會行事曆、BOSS 配對（偏好採原畫面彈窗）；右欄切公會聊天 | public／member | `guild:{id}`、`guild:{id}:officers` |
| `/announcements`、`/bug-reports` | 系統公告、問題回報 | public | `broadcast` |
| `/auth/login`、`/auth/discord/callback` | 代碼 + PIN 登入或註冊、Discord 回呼 | public | — |
| `/admin/*` | 公告、跑馬燈、封禁、全站隊伍與公會、回報、統計 | admin | — |

## Documents

<!-- agent-workflow:doc-index:start -->
- [功能模組總覽與商業邏輯索引](modules/README.md)：7 個功能模組（`src/features/*`）與 `src/shared/` 的定位、分類邊界、Roadmap 與 YouTrack 總對照表，以及各模組商業邏輯分檔入口（covers: src/features/, src/shared/）
- [後端契約的前端處理慣例](conventions/backend-contract.md)：前端必須照後端行為處理的跨功能規則：session、錯誤碼、冪等、限流、文字渲染、時間、分頁與 WebSocket；呼叫 API 或處理即時事件前先讀（covers: src/shared/api/, src/shared/realtime/, src/shared/text/, src/shared/time/, src/features/）
- [部署、設定與本機開發](conventions/deployment.md)：前端的環境、分支與部署對應、Vercel 設定、環境變數與本機啟動步驟；改部署設定、環境變數或要在本機跑前端前先讀（covers: vite.config.ts, vercel.json, package.json, .github/workflows/）
- [功能模組的寫法](conventions/feature-module.md)：功能目錄（src/features/&lt;功能&gt;）內部的檔案分工、命名與相依規則；新增或修改功能程式前先讀（covers: src/features/）
- [前端資安規則](conventions/security.md)：前端的安全規則：CSP、網址與連結、登入後導向、機密、安全標頭與供應鏈檢查；改頁面設定、處理網址或開 PR 前先讀（covers: src/, vercel.json, vite.config.ts, .github/）
- [技術棧](conventions/tech-stack.md)：前端允許使用的框架、函式庫與工具（2026-12-18 定案），以及各自的使用限制；新增依賴或選用套件前先讀（covers: package.json, src/, e2e/）
- [測試、CI 與完成的定義](conventions/testing.md)：前端的測試分層、什麼可以 mock、本機驗證範圍、CI 關卡與完成的定義；寫測試、收工或開 PR 前先讀（covers: src/, e2e/, .github/workflows/）
- [所有後端資料只在瀏覽器抓](decisions/client-side-data.md)：為什麼所有後端資料只在瀏覽器抓、不設前端伺服器或代理；修改資料取得方式前先讀（covers: src/routes/, src/shared/api/）
- [API 型別只從後端匯出的 OpenAPI 產生](decisions/contract-from-backend-openapi.md)：為什麼 API 型別只從後端匯出的 OpenAPI 產生、如何同步與呼叫；改 API 呼叫方式或契約同步前先讀（covers: src/contract/, src/shared/api/, scripts/）
- [Vite + React + TanStack Router（純 SPA）與靜態嚴格 CSP](decisions/spa-vite-tanstack-router.md)：為什麼選 Vite + React + TanStack Router（純 SPA）與靜態嚴格 CSP；改建置工具、路由架構或 CSP 策略前先讀（covers: src/routes/, src/routeTree.gen.ts, vite.config.ts, vercel.json, src/features/catalog/）
- [REST 資料經 TanStack Query，WebSocket 事件只讓查詢失效](decisions/realtime-query-invalidation.md)：為什麼 REST 資料一律經 TanStack Query、WebSocket 事件只讓查詢失效，以及單一 RealtimeClient 的責任；改資料快取或即時事件處理前先讀（covers: src/shared/realtime/, src/features/）
- [Tailwind CSS v4 + shadcn/ui，手機優先](decisions/ui-stack-mobile-first.md)：為什麼選 Tailwind CSS v4 + shadcn/ui、手機優先，以及 Penpot 設計 token 的對應方式；加元件、改樣式或主題前先讀（covers: src/shared/ui/, src/routes/）
<!-- agent-workflow:doc-index:end -->

## Unverified

- 全部分層、目錄與路由都是 2026-12-18 定案的規劃，`src/` 尚未建立；F0 建立骨架後依實際程式核對本文件。
- 技術棧已定案（[conventions/tech-stack](conventions/tech-stack.md)），但實際的檢查指令與設定要到 F0 建立 `package.json` 後才有，屆時寫進 `AGENTS.md`。
