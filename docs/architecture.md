---
description: 前端的分層、依賴方向、目錄與新檔案放置規則、頁面路由與文件索引；任何程式變更前先讀
doc_type: architecture
---

# 架構

Next.js 只負責頁面外殼與路由（每次請求動態渲染，以產生 CSP nonce，見 [decisions/csp-nonce](decisions/csp-nonce.md)），資料全部由瀏覽器直連後端取得：REST 經 TanStack Query 快取，WebSocket 事件只讓查詢失效、由 REST 重讀。理由見 [decisions/client-side-data](decisions/client-side-data.md) 與 [decisions/realtime-query-invalidation](decisions/realtime-query-invalidation.md)。

```text
瀏覽器（oneshort.tian1224.com）                       後端（oneshort-api.tian1224.com）
  app/ 路由 ─► features/* ─► TanStack Query ─► shared/api ──fetch + cookie──► /api/v3
                         └► RealtimeClient ◄──事件（ID + revision）── /ws
                              └─ 失效查詢 ─► TanStack Query
Vercel：每次請求渲染頁面外殼並注入 CSP nonce
```

## Layers

- 依賴方向固定為 `src/app → src/features → src/shared`，`src/contract` 可被任何一層引用。
- `src/app` 只組裝頁面與版面：取路由參數、組合 features 的元件，不呼叫 API、不放業務判斷。
- `src/app` 的 Server Component、Route Handler、Server Action 不呼叫後端 API（含 catalog），伺服器端只產生頁面外殼與 CSP nonce。
- `src/proxy.ts` 只負責產生 nonce 與設定 CSP 標頭，不做驗證、導向或代理後端請求。
- `src/features/<功能>` 之間只透過各自 `index.ts` 匯出的項目互相使用，不深入對方的內部檔案。
- `src/features/<功能>` 不直接使用 `fetch` 或 WebSocket，一律經 `src/shared/api` 與 `src/shared/realtime`。
- `src/shared` 不引用 `src/features` 或 `src/app`，也不認得任何業務事件或業務錯誤碼；唯一例外是 `src/shared/i18n/` 以後端錯誤碼為鍵存放文案對照表，不含處理邏輯。
- `src/contract` 只放由後端 `api/openapi.json` 產生的型別，禁止手改。
- 對外依賴：後端 `/api/v3`（REST）與 `/ws`（WebSocket）、Vercel 的託管，以及 F6 起的 Grafana Cloud（Faro 的收集端）；不連其他服務。

## Layout

```text
src/
├─ app/                 Next.js 路由與版面，只組裝頁面
├─ features/            依後端模組分的功能：identity、party、guild、messaging、moderation、catalog、stats
├─ shared/
│  ├─ api/              openapi-fetch client、problem+json 轉 ApiError、Idempotency-Key、X-Oneshort-Session 處理
│  ├─ realtime/         RealtimeClient、房間訂閱 hook、事件分派
│  ├─ ui/               shadcn/ui 元件與設計 token
│  ├─ text/             純文字、HTML 白名單、Markdown 的安全渲染
│  ├─ time/             Asia/Taipei 的格式化與輸入
│  ├─ monitoring/       Faro 初始化的 Client Component（F6）
│  └─ i18n/             錯誤碼對照的文案（zh-TW）
├─ mocks/               MSW 的共用 handler 與 server／browser 設定，只供測試與本機開發
├─ proxy.ts             每次請求產生 CSP nonce 並設定 CSP 標頭
└─ contract/            後端契約產生的型別，禁止手改
e2e/                    Playwright 端對端測試，接本機後端
scripts/                同步契約等開發腳本
.github/                PR 範本、CI workflow、Dependabot
docs/                   本 repo 的文件；docs/progress/log.md 是只能追加的工作紀錄
```

## Placement rules

- 新頁面放 `src/app/` 對應的路由目錄，頁面元件只引用 features 的公開項目。
- 某功能專用的 API 呼叫、查詢 hook、事件對照、元件放 `src/features/<功能>/`，檔名慣例：`api.ts`（呼叫）、`queries.ts`（查詢鍵與 hook）、`events.ts`（事件類型 → 要失效的查詢鍵）、`components/`、`hooks/`。
- 功能目錄名稱與後端模組一致；跨兩個以上功能都要用、且與業務無關的程式才放 `src/shared/`。
- 錯誤碼的使用者文案放 `src/shared/i18n/`，以後端錯誤碼為鍵；功能專屬的處理流程（例如 409 重讀）留在該功能。
- 測試檔與被測檔放同目錄，命名 `*.test.ts(x)`；端對端測試放 `e2e/`；多個測試共用的 MSW handler 放 `src/mocks/`，正式程式不引用它。
- 監控（Faro）由 `src/shared/monitoring/` 的一個 Client Component（`'use client'`）初始化，根版面引用它一次。Next.js 伺服器端目前不做追蹤（不使用 `@vercel/otel`）。

## Routes

存取等級對應後端路由的 `Access`：`public` 不擋；`session` 在第一次需要身分的操作時才建立訪客或登入；`member` 對訪客顯示升級提示；`admin` 對非管理員顯示 404。

| 路由 | 內容 | 存取 | 訂閱的房間 |
|---|---|---|---|
| `/` | 大廳：最新 5 筆隊伍、大廳聊天、在線人數、跑馬燈、最新公告彈窗 | public | `lobby`、`broadcast`、`parties:public` |
| `/parties` | 公開隊伍列表與篩選 | public | `parties:public` |
| `/parties/new` | 建立隊伍 | session | — |
| `/parties/[partyId]` | 詳情、密碼驗證、看房、申請或加入、席位、審核、整隊編輯、閒置確認、隱藏與關團、隊聊 | public／session | `party:{id}`、`party:{id}:chat` |
| `/me` | 角色、切換目前角色、PIN、Discord 綁定與合併 | session／member | `account:{id}`（自動） |
| `/me/parties` | 我的隊伍、待審申請、參與歷史 | session | — |
| `/me/notifications` | 通知列表 | session | `account:{id}` |
| `/messages` | 私訊 | session | `direct:{roomId}` |
| `/guilds`、`/guilds/new` | 公會列表、建立 | public／member | — |
| `/guilds/[guildId]` | 總覽、成員、入會申請、公告、聊天、公會隊伍、行事曆、配對 | public／member | `guild:{id}`、`guild:{id}:officers` |
| `/announcements`、`/bug-reports` | 系統公告、問題回報 | public | `broadcast` |
| `/auth/login`、`/auth/discord/callback` | 代碼 + PIN 登入或註冊、Discord 回呼 | public | — |
| `/admin/*` | 公告、跑馬燈、封禁、全站隊伍與公會、回報、統計 | admin | — |

## Documents

<!-- agent-workflow:doc-index:start -->
- [後端契約的前端處理慣例](conventions/backend-contract.md)：前端必須照後端行為處理的跨功能規則：session、錯誤碼、冪等、限流、文字渲染、時間、分頁與 WebSocket；呼叫 API 或處理即時事件前先讀（covers: src/shared/api/, src/shared/realtime/, src/shared/text/, src/shared/time/, src/features/）
- [部署、設定與本機開發](conventions/deployment.md)：前端的環境、分支與部署對應、Vercel 設定、環境變數與本機啟動步驟；改部署設定、環境變數或要在本機跑前端前先讀（covers: next.config.ts, package.json, .github/workflows/）
- [功能模組的寫法](conventions/feature-module.md)：功能目錄（src/features/&lt;功能&gt;）內部的檔案分工、命名與相依規則；新增或修改功能程式前先讀（covers: src/features/）
- [前端資安規則](conventions/security.md)：前端的安全規則：CSP、網址與連結、登入後導向、機密、安全標頭與供應鏈檢查；改頁面設定、處理網址或開 PR 前先讀（covers: src/, next.config.ts, .github/）
- [技術棧](conventions/tech-stack.md)：前端允許使用的框架、函式庫與工具（2026-12-17 定案），以及各自的使用限制；新增依賴或選用套件前先讀（covers: package.json, src/, e2e/）
- [測試、CI 與完成的定義](conventions/testing.md)：前端的測試分層、什麼可以 mock、本機驗證範圍、CI 關卡與完成的定義；寫測試、收工或開 PR 前先讀（covers: src/, e2e/, .github/workflows/）
- [所有後端資料只在瀏覽器抓](decisions/client-side-data.md)：為什麼所有後端資料只在瀏覽器抓、不經 Next.js 伺服器端或代理；新增伺服器端抓資料或 Route Handler 前先讀（covers: src/app/, src/shared/api/）
- [API 型別只從後端匯出的 OpenAPI 產生](decisions/contract-from-backend-openapi.md)：為什麼 API 型別只從後端匯出的 OpenAPI 產生、如何同步與呼叫；改 API 呼叫方式或契約同步前先讀（covers: src/contract/, src/shared/api/, scripts/）
- [CSP 採用 nonce，所有頁面動態渲染](decisions/csp-nonce.md)：為什麼 CSP 用每次請求產生的 nonce、所有頁面改為動態渲染，以及 catalog 改由瀏覽器抓取；改 CSP、渲染模式或頁面快取前先讀（covers: src/app/, src/proxy.ts, next.config.ts, src/features/catalog/）
- [REST 資料經 TanStack Query，WebSocket 事件只讓查詢失效](decisions/realtime-query-invalidation.md)：為什麼 REST 資料一律經 TanStack Query、WebSocket 事件只讓查詢失效，以及單一 RealtimeClient 的責任；改資料快取或即時事件處理前先讀（covers: src/shared/realtime/, src/features/）
- [Tailwind CSS v4 + shadcn/ui，手機優先](decisions/ui-stack-mobile-first.md)：為什麼選 Tailwind CSS v4 + shadcn/ui、手機優先，以及 Penpot 設計 token 的對應方式；加元件、改樣式或主題前先讀（covers: src/shared/ui/, src/app/）
<!-- agent-workflow:doc-index:end -->

## Unverified

- 請求攔截檔名 `src/proxy.ts` 依 F0 安裝的 Next.js 版本核對。
- 全部分層、目錄與路由都是 2026-12-17 定案的規劃，`src/` 尚未建立；F0 建立骨架後依實際程式核對本文件。
- 技術棧已定案（[conventions/tech-stack](conventions/tech-stack.md)），但實際的檢查指令與設定要到 F0 建立 `package.json` 後才有，屆時寫進 `AGENTS.md`。
