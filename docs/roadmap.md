# Roadmap — 開發順序

**目前狀態（2026-12-17）**　repo 剛建立，只有文件。F0 的前置條件是後端提供契約檔 `api/openapi.json`。

## 使用規則

1. 依序做：F0 → F1 → F2 → F3，F4 與 F5 可並行，最後 F6。
2. 每個里程碑先在 Penpot 定手機版主要畫面與狀態，再實作，最後以本機真實後端做端對端驗收。
3. 一個項目 = 一個分支、一個 PR；完成時把 `[ ]` 改成 `[x]`。
4. 依賴後端尚未開放路由的項目（契約標 `x-oneshort-mounted: false`），要等後端開放路由後才算完成。

| 里程碑 | 需要的後端能力 | 完成關卡 |
|---|---|---|
| F0 基礎與契約 | 契約檔 `api/openapi.json`、Demo 後端與自訂網域 | 型別可同步、跨網域登入可用 |
| F1 身分 | 訪客、快速登入、Discord、角色、帳號合併 API | 訪客到合併的端對端測試通過 |
| F2 即時與通知 | WebSocket、通知、大廳聊天 | 兩個瀏覽器互收聊天、resync 後自動恢復 |
| F3 隊伍 | 隊伍、申請、席位、隊聊 API | 建隊到關團的端對端測試通過 |
| F4 公會與配對 | 公會、公告、配對 API | 配對生成的端對端測試通過 |
| F5 管理與周邊 | 系統公告、回報、私訊、線上名單、管理 API 開放 | 管理後台的端對端測試通過 |
| F6 上線 | 後端 Demo 與正式環境上線 | 正式環境完整流程演練完成 |

---

## F0 — 基礎與契約

**前置**：後端提供 `api/openapi.json`。

- [ ] F0.1 專案骨架：Vite + React + TypeScript strict + TanStack Router（File-based Routing）、pnpm、ESLint + Prettier、`vite.config.ts` 固定本機 port 3000、一條指令跑完全部檢查（寫進 `AGENTS.md`）；套件依 [conventions/tech-stack](conventions/tech-stack.md)
- [ ] F0.2 契約同步：依指定後端 commit 下載 `api/openapi.json`、openapi-typescript 產生 `src/contract/`、CI 檢查一致
- [ ] F0.3 `src/shared/api`：openapi-fetch client、problem+json 轉 `ApiError`、`Idempotency-Key`、`X-Oneshort-Session` 處理、錯誤碼文案
- [ ] F0.4 UI 基礎（前置：Penpot 建立設計 token 與手機版版面）：Tailwind CSS v4 + shadcn/ui、lucide-react、Penpot token 對應 CSS 變數、手機優先的版面外框（含桌機右欄持久面板；手機單層 Drawer／多步驟 Full-screen Sheet 分流）、全站五款主題切換與 `localStorage` 偏好（`OS-36`，以 `public/theme-init.js` 外部腳本加 `try/catch` 與白名單驗證防閃爍，符合 `script-src 'self'`）
- [ ] F0.5 部署：Vercel 靜態 SPA 專案、`master` 為 Production、`demo` 分支指定 Demo 自訂網域與分支專屬環境變數（`VITE_*`）、`vercel.json` 設定 SPA fallback rewrite 與靜態安全標頭／CSP（依 [conventions/deployment](conventions/deployment.md)、[conventions/security](conventions/security.md)）
- [ ] F0.6 測試基礎：Vitest、Testing Library、MSW（型別取自 `src/contract/`）、Playwright 接本機後端（步驟見 [conventions/deployment](conventions/deployment.md)，以 `POST /dev/sessions` 取得測試 session）

- [ ] F0.7 CI 與資安檢查：依 [conventions/testing](conventions/testing.md) 的 CI 關卡（含 AI PR 審查）與 [conventions/security](conventions/security.md) 的供應鏈檢查、CI 規則建立 workflow 與 Dependabot；分支保護依 security 文件由 repo 擁有者在 GitHub 後台設定
- [ ] F0.8 專案 skill：補建收工（finish-task）、開 PR（open-pr）、本機啟動（local）三個 skill（`youtrack-sync` 已建立於 `.agents/skills/youtrack-sync/`）

**完成標準**：Demo 前端在自訂網域顯示 catalog；本機以 `/dev/sessions` 的 session 跨主機呼叫 `/me` 成功；CI 全綠。

## F1 — 身分

- [ ] F1.1 `/me` 與身分狀態、建立訪客流程（暱稱、職業、等級），第一次需要身分時才建立
- [ ] F1.2 代碼 + PIN 登入與註冊、PIN 錯誤節流的倒數提示
- [ ] F1.3 Discord 登入與回呼頁、`guest_ended` 一次性提示、登出
- [ ] F1.4 角色新增、更新、刪除、切換目前角色、PIN 更新
- [ ] F1.5 Discord 綁定與解除、帳號合併預覽與確認
- [ ] F1.6 全站 401／403 處理

**完成標準**：端對端走完「建立訪客 → 升級 → 登出 → 登入 → 合併」。

## F2 — 即時與通知

- [ ] F2.1 `RealtimeClient`：訂閱、ack、退避重連、關閉碼、resync、事件分派
- [ ] F2.2 在線人數、跑馬燈、最新公告彈窗
- [ ] F2.3 通知列表、已讀、刪除、未讀徽章（`notification.created`）
- [ ] F2.4 大廳聊天：`chat.send`、`client_msg_id` 重送、歷史讀取、訪客發言規則
- [ ] F2.5 `character.updated` 更新角色顯示

**完成標準**：兩個瀏覽器互收大廳聊天；後端 Redis 重啟後前端收到 `system.resync` 並自動恢復訂閱；未讀數與後端一致。

## F3 — 隊伍

- [ ] F3.1 大廳所有房間列表與篩選彈窗、`preview` 缺額與桌機右欄即時預覽、`parties.changed` 節流失效、跨房快速加入（待 `OS-32`）
- [ ] F3.2 詳情與 viewer 遮罩、密碼驗證、看房進房與離房
- [ ] F3.3 建立隊伍：席位條件、放入自己的其他角色
- [ ] F3.4 申請、審核、取消、直接加入；離隊與踢人
- [ ] F3.5 席位新增、更新、刪除；整隊編輯與 409 衝突處理
- [ ] F3.6 閒置提醒與確認、隱藏、關團、關團後 72 小時唯讀詳情
- [ ] F3.7 隊聊與房外提示（在隊期間持續訂閱；右欄與隊員列預留 `messaging` 私訊切換插槽，待後端掛載路由後於 F5.2 啟用）
- [ ] F3.8 我的隊伍、待審申請、參與歷史

**完成標準**：端對端覆蓋「建隊 → 申請 → 審核 → 隊聊 → 關團」、「快速隊看房 → 直接加入 → 被踢」、「訪客建隊 → 登入既有會員 → 隊長交接」；收到 `subscription.revoked` 後畫面正確退出或重讀。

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

FQ6（只做 zh-TW）、FQ7（Grafana Faro）、FQ9（Tiptap）已於 2026-12-17 隨技術棧定案；2026-12-18 定案改採 Vite + React + TypeScript + TanStack Router 純 SPA 與靜態嚴格 CSP（[decisions/spa-vite-tanstack-router](decisions/spa-vite-tanstack-router.md)）。

## 待後端定案才排入

- OS-32 公開頻道與跨房快速加入、OS-33 席位開關與指定席位加入（F3）
- OS-34 站內通知全部接收（F2；定案前不做通知偏好頁）
- OS-37 角色頭像與圖片驗證（F1、F4）
- 攻略（guide）不在本 Roadmap
