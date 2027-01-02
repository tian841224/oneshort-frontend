---
description: 前端五層測試（靜態、單元、元件、端對端、非功能）各自必測的場景、改到什麼要補什麼測試與跑什麼指令、撰寫規則、CI 關卡與完成的定義；寫測試、收工或開 PR 前先讀
covers:
  - src/
  - e2e/
  - scripts/
  - vercel.json
  - vite.config.ts
  - playwright.config.ts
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

所有檢查指令以 `package.json` 為準。

| 指令 | 內容 | 何時跑 |
|---|---|---|
| `pnpm check` | ESLint、Prettier 檢查、`tsc --noEmit`、契約一致性、產生碼一致、Vitest（單元＋元件，含覆蓋率門檻）、`vite build`、建置大小檢查 | 每次推送前；AI PR 自動修正的驗證 |
| `pnpm test <路徑或名稱>` | 只跑一次指定的 Vitest 測試；開發中持續跑用 `pnpm test:watch` | 開發中 |
| `pnpm test:coverage` | 跑全部 Vitest 測試並檢查 v8 覆蓋率 | 含在 `pnpm check`；單獨檢查覆蓋率時 |
| `pnpm contract:sync`（`--commit <sha>`） | 預設下載後端 `develop` 的最新 commit，或 `--commit` 指定的版本；寫回 `ref`、`commit` 與 `sha256`，產生型別。後端 repo 與契約路徑固定在 `scripts/contract-lib.ts`，`source.json` 的 `repository`、`path` 不同時拒絕 | 後端契約變更後 |
| `pnpm contract:check` | 不連網：快照 SHA-256 與 `source.json` 相同、重新產生的型別與 `src/routeTree.gen.ts` 與提交的相同 | 含在 `pnpm check` 與 CI 的 `check` job |
| `pnpm test:e2e` | 全部 Playwright 測試，三種裝置 | 依下方改動對照表；CI 每個 PR |
| `pnpm test:e2e --grep <標籤>` | 只跑某標籤（`@smoke`、`@realtime`、`@<功能>`）的端對端測試 | 依下方改動對照表 |

`pnpm check` 依序跑 `pnpm contract:check`、Prettier 檢查、`pnpm build --manifest`、`node scripts/check-size.ts`、ESLint、`tsc --noEmit`、`pnpm test:coverage`。先比對提交的 `src/routeTree.gen.ts`，再建置，避免路由外掛重寫檔案而掩蓋差異。ESLint 與型別檢查都依賴建置時產生的路由型別。

先以 `pnpm exec playwright install --with-deps chromium webkit` 安裝測試瀏覽器。`e2e/vite.config.ts` 沿用正式建置設定，另外編譯彈出層、遊戲主檔與 session 測試頁，輸出在 `node_modules/.cache/oneshort-ui`。靜態 UI 案例可用 `pnpm test:e2e --grep-invert '@catalog|@session|@realtime|@party'` 獨立執行，未指定憑證時走 HTTP。

全套測試與 `@smoke` 包含 `@catalog` 和 `@session`。先依 [local](../../.agents/skills/local/SKILL.md) 設定兩端的 TLS 憑證路徑、讓瀏覽器和 Node 信任測試 CA，啟動含主檔的本機 HTTPS 後端。Playwright 的 `webServer` 自動指定 `VITE_API_BASE_URL=https://localhost:8080/api/v3`、`VITE_WS_URL=wss://localhost:8080/ws`，建置後以 `vite preview` 在 `https://localhost:3000` 提供測試頁，不依賴 `.env.local`。不可忽略憑證錯誤、注入 cookie 或略過 WebKit。

## Flow

- 開發：先寫會失敗的測試 > 實作 > `pnpm test <路徑>` 通過 > 依改動對照表補跑 > `pnpm check` > 需要時 `pnpm test:e2e`
- CI：PR 與 push 到 `develop`、`master` > `check` job（`pnpm check`）與 `e2e` job（起後端後跑 `pnpm test:e2e`）> 全部通過才能合併

## Shared state

- 端對端測試共用本機後端與資料庫。測試建角流程用正式的 `POST /guest-sessions`，其他需要預備身分的案例各自以 `POST /dev/sessions` 建立身分與資料。`@catalog` 使用匿名情境，不建立 session。各案例不依賴其他測試留下的狀態，不呼叫種子資料初始化以外的全域重置。
- `e2e/member.ts` 預備會員身分時共用同一個 IP 的匿名寫入額度。僅在 `POST /dev/sessions` 回 429 且附有 1 至 3 秒的 `Retry-After` 時，按指定秒數等待後用同一份資料重送一次。其他狀況直接讓測試失敗，產品操作與整個測試案例都不自動重送。
- `@session` 在建立身分前先核對前端實際來源與 API 目的地，任一端未使用指定的 HTTPS 網址時立即失敗。即使瀏覽器允許 localhost 在 HTTP 儲存 `Secure` cookie，也無法用 HTTP 通過驗收。
- 使用 MSW 的測試檔先匯入 `src/mocks/server.ts`，再匯入會建立 API client 的模組。client 會在建立時保留當下的 `fetch`。個別測試以 `server.use(...)` 設定回應，測試結束重設。

## Invariants and gotchas

**各層必測場景**

*靜態檢查*

- TypeScript strict，不允許 `any` 與 `@ts-ignore`（需要時用 `@ts-expect-error` 並寫原因）。
- ESLint 規則強制分層（[architecture](../architecture.md)）：`src/shared` 不引用 `src/features`、`src/routes`；功能之間只引用對方 `index.ts`；`dangerouslySetInnerHTML` 只允許出現在 `src/shared/text`；元件不直接引用 `api.ts`。
- 契約一致性：`openapi.json` 的 SHA-256 與 `source.json` 相同，重新產生的型別與提交的相同；`src/routeTree.gen.ts` 與路由檔一致。

*單元*

- 各功能 `rules.ts`：flows 文件中該〔共用〕規則的**每一個例子**都是一個測試案例，含邊界與 `null`。
- 各功能 `events.ts`：每種事件讓哪些查詢鍵失效；例外直接寫快取的事件：`chat.message_created` 的去重與寫入，`system.online_count` 寫入人數且不重讀，進行中的舊讀取也不覆蓋新人數。
- `src/shared/api`：problem+json 轉 `ApiError`；session 事件分類（多個讀取同時回 401 `ACCESS_SESSION_REQUIRED` 只讓 `/me` 失效一次、只重建一次 WebSocket；讀取回 401 但錯誤碼不同時不發事件；使用者觸發的寫入回 401 `ACCESS_SESSION_REQUIRED` 才開登入對話框；寫入回 401 但錯誤碼不同（例如登入失敗）時不發事件、不開對話框；帶背景選項的寫入回 401 `ACCESS_SESSION_REQUIRED` 只發 `changed`，錯誤碼不同時不發事件；帶 `asUserAction` 的讀取比照使用者觸發的寫入；使用者觸發的操作回 403 `ACCESS_MEMBER_REQUIRED` 發 `member-required`，其他 403 不發事件；`GET /me` 不發事件，僅 401 `ACCESS_SESSION_REQUIRED` 轉為 `null`，其餘 401 保留錯誤碼）；讀取重試（4xx 不重試，只有 5xx 與網路錯誤重試）；`Idempotency-Key` 在網路失敗（含取消）、不是重放的 5xx 與 429、401 `ACCESS_SESSION_REQUIRED`、409 `REQUEST_IN_PROGRESS` 後沿用同一把，成功、其他 4xx 與重放的錯誤後換新；`BroadcastChannel` 只傳變更訊號。
- `src/shared/realtime`（以手寫假 WebSocket）：房間引用計數訂閱與退訂、`ref` 與 `ack` 對應、退避重連、關閉碼 4401／4429／1013／1009、`system.resync` 後重新訂閱並讓查詢失效、`subscription.revoked` 的 `room`／`rooms`／`room_prefixes`。
- `src/shared/text`：XSS 樣本（`<script>`、事件屬性、`javascript:` 連結、SVG）被清除；只保留後端白名單標籤；Markdown 連結只放行 `http:`、`https:`；原始 HTML 不渲染；Markdown 圖片不產生 `<img>`，只留下替代文字。
- `src/shared/time`：`Asia/Taipei` 換日邊界（UTC 15:59 與 16:00）、週起始、輸入轉 ISO 8601 帶 `+08:00`，不受執行環境時區影響（測試以不同 `TZ` 執行）。
- `src/shared/i18n`：契約 `ErrorCode` 的每個值都有文案，或確定走 `detail` fallback。
- 返回網址檢查（規則見 [security](security.md) 的「登入後導向」：先要求以單一 `/` 開頭且不是 `//`、`/\`，再以 `new URL(value, location.origin)` 解析並比對 `origin`）：`/`、`/parties/1` 接受；`//evil.com`、`\evil`、`/\evil.com`、含 tab 或換行的 `/\t/evil.com`、`https://evil.com`、`javascript:alert(1)` 改回 `/`。
- 路由搜尋參數的驗證：無效值改用預設值，不把原始值留在結果中。

*元件*

每個讀取資料或可操作的元件至少涵蓋：

- 狀態：載入（骨架）、空、錯誤（含重試）、成功。
- 身分與權限：未登入、訪客、會員，以及該畫面相關的角色（房主、幹部、管理員），依後端回應的能力欄位顯示或停用操作。
- 錯誤碼：401（依 session 事件規則）、403 `ACCESS_MEMBER_REQUIRED` 顯示升級引導、409 重讀並保留輸入、429 依 `Retry-After` 倒數（使用假計時器）、5xx 與離線。
- 失去資格、舊回覆、倒數與沒收到結果：依[後端契約慣例](backend-contract.md)的五條規則，受影響的每一條都測兩面，該處理的有處理，範圍外的維持原樣。
- 表單：〔共用〕規則的即時提示與停用送出、後端 `errors` 欄位對應到欄位、送出中停用避免重複送出。
- flows 文件中該畫面的〔前端〕互動規則（視窗開關、取消保留原值、原地更新、草稿保留）。
- 基本無障礙：以 role 與 label 找得到元素；對話框的焦點移入、Esc 關閉、焦點歸還。

*端對端*

- 每個 Roadmap 里程碑的「完成標準」至少一條端對端測試。
- 每個 flows 文件的主要流程至少一條「成功路徑」；失敗分支交給元件測試，不在端對端重複。
- 即時功能用兩個瀏覽器情境（例如兩人互收聊天、房主踢人後對方畫面退出）；跨分頁 session 同步用同一情境的兩個分頁。
- 在三種裝置專案執行：桌機 Chromium、手機 Chrome 模擬、iPhone WebKit。
- 標籤：`@smoke`（測試專用頁面跨來源讀取三類遊戲主檔、登入、建房與加入，保持在 5 分鐘內跑完）、`@realtime`（含即時事件）、`@<功能>`（例如 `@party`）。
- `pnpm test:e2e --grep '@guild-community'` 以會長和幹部驗證公告的置頂與展開、富文字、刪除確認和權限。另用兩名會員確認公會分頁沒有聊天入口、從聊天室清單切換才改變對話、來回切換保留草稿，以及移除會籍後收起對話。手機從公會介紹切到聊天時，確認隊伍一則加公會四則合計五則未讀，讀完公會後剩一則。回到公會時仍顯示介紹，再次開啟聊天保留草稿。向上載入失敗後重試時，比對原先第一則訊息的畫面位置。直接開啟公會設定時，延後回覆 `GET /me/guilds`，確認清單核對完成才可編輯或解散。同一會籍重連後能繼續編輯，核對遺失回應的請求時沿用原鍵與內容。由另一台裝置離會後立即重新加入，原裝置重連時必須清除舊離會確認與聊天草稿。`@guild` 包含這些案例與公會、成員管理流程。
- 公會重連驗收包含兩種情境。中斷會籍讀取時，先隱藏原公會的聊天，重試成功後恢復同一會籍的草稿。若另一台裝置在離線期間離會再加入，原裝置須留在成員名單、關閉舊離會確認，回到大廳聊天，重新選取該公會時輸入框為空。
- 公告刪除驗收時，會長在另一個裝置將開著刪除確認的幹部降為成員。確認視窗與管理入口應消失，公告仍可閱讀。再次升為幹部後，舊確認不得恢復，必須重新選取公告並確認後才刪除。
- `pnpm test:e2e --grep '@guild-party'` 以本機後端驗證：成員從公會頁建立隊伍，後端存成本會專屬的一般隊伍，會長的清單不重新整理就出現，再從清單入隊。未登入時大廳沒有這支隊伍，直接讀取回 404。密碼房對非成員說明房間不再公開，不出現密碼視窗，入會後在公會頁輸入密碼，進房後入隊不用再輸入。成員查看審核房時升為幹部，不重新整理就出現管理操作，空位仍是「加入申請」。成員在其他裝置離會後，開著的公會房立即收起，重新開啟房間與隊伍分頁的網址也看不到。
- `pnpm test:e2e --grep '@guild-calendar'` 以本機後端驗證：會長建立本會的 BOSS 預約後，自己的行事曆不重新整理就出現，公開隊伍不列入，還沒入隊的成員看不到。該成員入隊後出現自己的場次，按下進入房間。房間關閉後場次消失。用滑鼠、觸控或鍵盤換週後，焦點都移到另一個方向的按鈕，只有鍵盤操作顯示焦點外框。離會後行事曆立即收起，直接讀取遭拒。
- `pnpm test:e2e --grep '@catalog'` 在三種裝置以匿名身分開啟 `/e2e/catalog.html`，透過正式的查詢 hook 讀取本機後端，核對職業、地圖與副本／BOSS 的種子資料。測試前在一次性本機後端執行 migration 與 `seed-catalog`。測試頁只由 `e2e/vite.config.ts` 建置，不放入部署用的 `dist`。
- `pnpm test:e2e --grep '@session'` 涵蓋建立測試身分與下列站內身分流程。`/e2e/session.html` 透過共用 API client 跨來源呼叫 `POST /dev/sessions`，由瀏覽器帶同一個 cookie 呼叫 `GET /me`。檢查核發時的 `Secure`、`HttpOnly` 屬性，比對 `/me` 實際送出的 cookie、帳號與角色代碼，並驗證允許憑證的 CORS 標頭與 session 變更事件。cookie 比對只回傳布林結果。Discord 登入與綁定案例的授權網址取自實際後端，瀏覽器到 `discord.com` 的導覽、後端回呼與綁定的回應由測試攔截，不連線到 Discord。真正的授權須在部署後以實際帳號驗收。
- `pnpm test:e2e --grep '@identity'` 從正式首頁驗證頂列登入、同一視窗切換到訪客建角、取消、離線與小螢幕。測試頁 `/e2e/guest.html` 掛載相同元件，驗證延遲建角、保留篩選與所選對象、跨分頁同步及重新整理。升級前後比對帳號及角色 ID，驗證角色代碼正規化。另驗證註冊只產生帳號、略過空清單、關閉後再建角、角色清單、獨立瀏覽器環境登入、角色選單、設定焦點、訪客編輯角色，登出後各分頁同步，會員新增、切換、編輯、停用、啟用與刪除角色，變更 PIN 後重新登入，以及綁定 Discord 取消與失敗後返回。三種裝置共用本機 IP，若後端回 429，等 `Retry-After` 倒數結束才再次點擊。視窗另依核准畫板驗收。
- `pnpm test:e2e --grep '@realtime'` 以本機後端驗證：另一個瀏覽器連線後，大廳依推送的事件更新在線人數（手機在頂列，桌機在「線上成員」標題旁）。登出後換成新身分的連線，離線恢復後重新連線。同帳號連線滿 10 條時顯示暫停提示，釋出後恢復。另外檢查頂列在各種寬度都不重疊，人數多寡會影響寬度，因此只有這個排版案例攔截 `GET /stats/online` 與即時連線，固定人數。大廳聊天由兩個瀏覽器互收訊息，連續送出時鎖定並自動重送，重新整理後讀回同一份紀錄。看舊訊息時收到新訊息不捲動，手機切換分頁再回來時位置不變。沒有登入時送出會開啟登入視窗並保留文字。隊伍聊天由隊長與隊員在各自的頁面互收，隊長沒在看時顯示未讀數，隊員被踢出與房間關閉後入口消失。點選訊息 tag 對方後，對方在別的聊天室看到大廳的則數，打開後標示那一則。其他分頁切換角色後送出時，文字放回輸入框，再按一次以新的角色發言。在其他裝置改名後，頂列、房間席位與說過的話不重新整理就更新。桌機的線上成員以真實連線列出，用角色代碼搜尋只剩本人。所有案例共用同一個大廳，訊息內容帶隨機字串。
- `pnpm test:e2e --grep '@party'` 以本機後端驗證：其他會員建立房間後，大廳不重新整理就出現新房間。篩選條件在重新整理後保留，等級格式錯誤時不能套用。桌機以游標與鍵盤預覽，手機以點選預覽，關閉預覽或進房後返回都恢復原本的畫面與捲動位置。另驗證看房、指定席位加入、離隊與離開房間，隊長關閉房間後回到大廳，密碼錯誤與正確，直接開啟密碼房時回到大廳輸入密碼，看房中密碼變更後重新驗證，開啟不存在的房間時以通知說明，以及快速加入成功與沒有相符房間。審核案例分成兩邊：申請人取消後再次申請，依序被婉拒、接受與踢出，每一步都不重新整理就更新並說明原因。房主從畫面看到新的申請，接受後踢出該隊員。密碼房的隊員被踢出後回到大廳，不要求輸入密碼。建房案例從畫面操作：設定密碼、分身與批次條件後建立一般隊伍，後端已經建好但回應傳到一半中斷，再按一次以同一把冪等鍵進入同一間，在房間頁核對空位備註、移除分身後關閉，另以鍵盤搜尋地圖並建立快速隊伍。編輯案例由房主切換招募、調整空位，送出途中讓其他會員先加入，確認成員與其他修改都保留。後端已經存好但回應中斷時，重送後只多一席。另把審核房改成密碼房，核對待審申請隨之取消。隱藏案例由房主隱藏房間，確認其他人看不到，重新公開後恢復，隊員離開隱藏的房間後直接回到大廳。關閉案例由另一個會員關閉房間，隊員在同一頁與重新整理後都能查看原因與名單，再按「回到紀錄」前往參與紀錄。隊伍頁案例取消一筆申請後，件數隨之更新，另一筆由房主接受後移到「我的隊伍」，關閉後移到「最近關閉」，再從房間頁按「回到紀錄」，全程不重新整理。另一個案例由房主踢出隊員，參與紀錄改為「已離隊」。閒置案例在大廳跳出確認，後端要閒置 1 小時才會提醒，因此攔截通知列表與房間詳情，只替換提醒與房間狀態，確認仍送到後端。每個案例用不同的目標名稱或房間名稱建立房間，結束時關閉。匿名寫入依 IP 每分鐘最多 20 次，因此一個案例只建立一個測試會員，開房的隊長由同一種裝置的案例共用，以錯開時間的預約房取得多間房。
- `pnpm test:e2e --grep '@notification'` 以本機後端驗證：頁面開著時其他會員加入隊伍，未讀數不重新整理就更新，點選通知後進入房間並標為已讀。清單開著時收到的通知直接出現，全部已讀與全部清除後重新整理仍是清除的結果。另一個案例由隊長關閉房間，隊員點選通知後留在原畫面說明，並確認很長的隊伍名稱截斷後，時間仍完整顯示。桌機由頂列展開，手機為底部的分頁，都檢查無障礙。

*非功能*

- 無障礙：端對端測試走過的每個主要頁面都跑 axe，serious、critical 違規為 0。
- 版面：三種裝置專案都要通過；畫面變更的 PR 附手機與桌機截圖（PR 範本「驗證」區段）。
- 首頁 JavaScript 大小：`scripts/check-size.ts` 核對建置後的 `index.html` 和 Vite 建置清單，計入直接載入的腳本（含 `theme-init.js`）、入口、首頁路由及遞迴靜態匯入。同檔只計一次，逐檔 gzip 後加總。輸出[首頁大小](ui-quality.md)供開發時參考，大小不影響檢查結果，理由見 [home-javascript-size](../decisions/home-javascript-size.md)。必要檔案缺失或來源無法核對時仍會失敗。一般 `pnpm build` 不額外輸出清單。
- 首頁不含 DOMPurify 與 Tiptap：同一支腳本在首頁的檔案裡找到 `dompurify` 或 `ProseMirror` 即失敗。建置清單看不出檔案內含哪些套件，因此靠套件內部的字串辨認。任一個字串在其他建置檔案裡找不到時也會失敗，代表套件改版後字串失效，要更新腳本的辨認字串，不是首頁有問題。react-markdown 與 `/admin/*` 沒有自動檢查。
- 首頁字型與效能：`pnpm test:e2e --grep '@performance'` 在首次進入首頁、尚未互動時確認 [Noto Sans TC](../decisions/web-font-noto-sans-tc.md) 字重 400 和 700 已載入，檢查導覽開始至字型就緒後的 LCP（≤ 2,500 毫秒）與 CLS（≤ 0.1）。Chromium 必須取得兩項指標。WebKit 依支援的指標檢查，缺少的指標記為 `null`。本機測試不代表正式環境的手機網路量測。
- 安全標頭與 CSP：`scripts/vercel-headers.test.ts` 檢查 `vercel.json` 對所有路徑的 `X-Content-Type-Options`、`Referrer-Policy`、依 Host 區分的完整 CSP，以及只適用非正式 Host 的 `X-Robots-Tag`。端對端預覽的 CSP 只把正式環境的 `connect-src` 與 `img-src` 後端來源換成本機後端（HTTPS／WSS 或 HTTP／WS）。測試比對兩種模式，正式 `vercel.json` 不得加入 localhost。頁面發生 `securitypolicyviolation` 即失敗。F0.5 部署後另外核對 Demo 的實際回應標頭。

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
| `scripts/`（契約同步、建置大小等腳本） | 單元：輸出實際建置大小，首頁混入延後載入的套件、辨認字串失效、缺檔、路徑不安全或契約 SHA-256 不符時失敗 | `pnpm check` |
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
- MSW 只用在元件測試。模擬回應的型別取自 `src/contract/`，不手寫回應型別。端對端測試使用實際後端，例外限於需要固定數值的排版檢查、Discord 授權、閒置提醒，以及下列 `@party` 的讀取限制、操作遭拒與關房核對案例。
- `@party` 先用實際帳號與房間取得後端的跨來源標頭。跨入口倒數只將指定房間的詳情回覆換成 429 和 `Retry-After: 60`。關房核對只攔截該房間的關閉請求與後續詳情讀取，先回覆關房 404，接著核對被拒，或核對已不在隊後重讀 429。自動補讀只將第一次詳情回覆換成 429 和 `Retry-After: 5`。仍可管理的關房案例只改寫關閉請求，核對讀取實際的房間。離隊後受限的案例從離隊起 6 秒內將該房詳情換成 429，另在本人仍在隊時改寫備註，用來確認舊內容沒有留下。只讓分身離隊的案例另將這段期間的在隊清單換成 429，用來確認隊聊先收起再恢復。踢人遭拒的案例將踢人的回覆換成 403，並從那時起 6 秒內將詳情換成 429，之後讀取實際的房間。保留真實的跨來源標頭，確認瀏覽器能讀取等待時間，並檢查畫面上的備註、席位及操作資格。其餘請求仍送到實際後端。
- 不 mock TanStack Query 與 React；需要替身時用手寫 fake（例如假 WebSocket），不引入 mock 產生工具。
- 覆蓋率門檻：Vitest v8 計入未被測試匯入的檔案。`src/features/*/rules.ts` 分支須達 100%，`src/shared/{api,realtime,text,time,i18n}/` 下的共用邏輯（含子目錄的 `.ts`，排除測試與型別宣告）整體行數須達 90%。`src/shared/ui/`、`src/shared/monitoring/` 與元件（`.tsx`）不設百分比，以上列必測場景為準。
- 執行順序：`playwright.config.ts` 固定逐一執行。所有測試共用本機 IP，後端限制匿名讀取每分鐘 100 次，同時執行會用完額度而收到 429。
- 不穩定的測試：本機不重試；CI 端對端重試 1 次，禁止 `test.only`，重試才通過也會讓 CI 失敗。在同一個 Roadmap 項目內修好不穩定的測試；暫時無法修好時標 `test.fixme` 並開 Issue 記錄，不直接刪除。

**CI 關卡**（所有 PR 與 push 到 `develop`、`master` 時執行；`develop` 的 ruleset 列為必要檢查的 job 全部通過才能合併，AI PR 的自動合併也會等它們通過）

1. `check` job：`pnpm check`（靜態檢查、契約一致性、單元與元件測試含覆蓋率、建置與大小檢查）。契約一致性不需要後端 repo 權杖，見 [contract-from-backend-openapi](../decisions/contract-from-backend-openapi.md)。
2. `e2e` job：依 `src/contract/source.json` 的 commit checkout 支援本機 HTTPS 的後端，以後端的 `deploy/compose.local.yaml` 起資料庫，執行 migrate 與 seed-catalog。用 `scripts/ci-https.sh` 在隔離環境簽發 localhost 測試憑證，僅在該環境讓 Node 和測試瀏覽器信任簽發 CA。設定兩端的 TLS 路徑後啟動後端，等 `/readyz` 回應成功再跑 `pnpm test:e2e`（三種裝置、axe、CSP 違規偵測）。失敗時僅上傳 Playwright HTML 報告，保留 3 天。只有匿名的 `ui.spec.ts` 會附失敗時的 trace。凡會建立身分的測試都要停用 trace，避免記錄 Cookie 和 Set-Cookie。憑證與私鑰留在 runner 暫存目錄。全部端對端測試超過 15 分鐘時，再改為 PR 只跑 `@smoke` 並另排每日完整執行，屆時寫決策文件。
3. 資安檢查（`ci.yml` 的 `gitleaks`、`Workflow lint`、`Dependency review`、`pnpm audit`，以及 `codeql.yml`）見 [security](security.md) 的「供應鏈與 CI 檢查」；F0.0 建立，`pnpm audit` 於 F0.1 補上。

`develop` 應要求 `check`、`e2e`、`gitleaks`、`Workflow lint`、`Dependency review`、`pnpm audit`、`Analyze (actions)`、`Analyze (javascript-typescript)`、`CodeQL` 全部通過。變更規則時保留其他既有保護，核對實際檢查名稱與最新提交結果後才啟用自動修正。

另有 AI PR 審查：`.github/workflows/ai-pr.yml` 呼叫共用流程 `tian841224/ai-pr-workflow`（引用版本 tag `@v1`，例外理由見 [security](security.md)），負責 Claude PR 審查、自動修正、逐項開 Issue、自動合併與分支清理。它**不是**必過檢查，不列入分支保護；審查 verdict 為 pass 時才啟用 auto-merge，且自動合併前會先等 `develop` 的必要檢查全部通過；它不取代本機 `/security-review`。自動修正由 `oneshort-autofix[bot]` 推送，例外規則見 `AGENTS.md` §6、§7。

AI PR 分階段啟用（以 repo 的 Actions 變數控制，不改 workflow）：

| 階段 | 啟用 | 前提 |
|---|---|---|
| F0.0 | 審查留言、合併後刪除來源分支（`develop`、`demo`、`master` 一律保留）；逐項開 Issue 與自動合併：`AI_PR_TRACK_ISSUES=true`、`AI_PR_AUTO_MERGE=true`（2026-12-19 由擁有者決定提前開啟，自動合併要兩個變數都設定才會開啟） | Secrets `ANTHROPIC_API_KEY`；自動合併以 App token 執行，需安裝 `oneshort-autofix` App（Contents、Pull requests 寫入權限）並設定 Secrets `AUTOFIX_APP_ID`、`AUTOFIX_APP_PRIVATE_KEY`；repo 啟用 Issues、Allow auto-merge 與 merge commit；repo 的「Automatically delete head branches」關閉，只由 AI PR 依保留清單刪分支。自動合併會先等 `develop` 的必要檢查全部通過；`develop` 沒有任何必要檢查時，共用流程不會開單也不會合併 |
| F0.7（2026-12-21 已啟用） | 自動修正：變數 `AUTOFIX_ENABLED=true`（自動合併已提前開啟，因此自動修正延到決定性掃描全部建立並設為必要檢查後才開，避免 bot 提交未經本機資安審查就被自動合併） | `pnpm check` 已建立；決定性掃描全部設為 `develop` 必要檢查；`oneshort-autofix` App 可推送 PR 分支。bot 提交的資安審查方式依 `AGENTS.md` §7 第 4 點 |
| 必要檢查 | `develop` 的 ruleset 禁止刪除與強制推送，不設繞過。必要檢查以上方「CI 關卡」列出的九項為準。 | 新增或改名 CI job 時，同步更新 ruleset 的必要檢查名稱 |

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

### 身分流程的回歸測試

開發中依修改內容挑選下表的案例。測試檔路徑相對於 `src/features/identity/`，例如只查註冊視窗就執行 `pnpm test src/features/identity/components/quick-dialog.test.tsx`。涉及主要流程時，接上本機 HTTPS 後端，執行 `pnpm test:e2e --grep '@identity'` 驗證[大廳與跨分頁操作](../../e2e/session.spec.ts)。收工範圍依上方改動對照表。

從實際按鈕、欄位或事件觸發操作。確認請求已送出後，用 [`pendingResponse()`](../../src/features/identity/fixtures.ts) 控制回應順序。舊回應已處理、新請求還在等待時就檢查畫面與請求次數。另驗證有效操作能成功一次，避免入口根本沒觸發也通過。預期行為依[身分流程](../flows/identity-session.md)與[角色流程](../flows/characters.md)。

| 改動與測試檔 | 如何重現 | 觀察重點 |
|---|---|---|
| 帳號查詢 `components/quick-dialog.test.tsx` | 離開帳號欄位後，分別卸載來源再重開、切到登入再切回、改值再還原。確認同帳號查了兩次，先放行舊查詢的 429 | 新表單沒有倒數，按「建立會員」仍等新結果。對照有效的 PIN 限流，重開仍倒數 |
| 註冊送出 `components/quick-dialog.test.tsx` | 離開欄位立即送出，分別回占用、可用，再測查到可用但寫入才撞號 | 同次只查一次。占用時不寫入，可用時只送一次註冊。撞號留在註冊，不改送登入 |
| 訪客建立與登入核對 `hooks/use-identity-flow.test.tsx`、`queries.test.tsx` | 以帳號甲完成寫入，讓 `/me` 失敗，再切回前景或送分頁通知。另讓重疊通知依序讀到乙、甲 | 背景讀回甲不自動建角或接續，手動重試只重讀身分。曾換人就不能恢復原操作。對照全程同帳號、同角色，只接續一次 |
| 角色清單 `components/character-dialog.test.tsx` | 通知後先回清單、再回換人結果，並交換回應順序。另測切回前景時同會員快速回應，以及觸發全站 `online` 事件 | 核對中不顯示新清單，換人不留舊帳號快取。全站重連先讀身分，同會員才重查清單，仍可按「完成」 |
| 首次建角 `components/character-dialog.test.tsx` | 收到 201 標頭後才中斷本文，另測空白及不完整本文。關閉重開，比對兩次請求的 `Idempotency-Key` | 核對失敗只重讀，已有角色不再建。確認原會員仍無角色後手動重送沿用原鍵，對照代碼重複修正後換鍵，見[重試規則](backend-contract.md) |
| 角色管理 `components/member-roles.test.tsx` | 切換、啟用、停用與刪除分別回成功與失敗。另讓後端完成切換或刪除後中斷回應，並在確認視窗開啟、送出與失敗後更新清單，讓目前角色變成受限制 | 頂列與「目前」標示以重讀的 `/me` 為準，失敗訊息顯示在該角色下方，送出期間其他項目停用。確認視窗留在原處說明原因並停用送出，不自行換畫面，也不遺失連線失敗的提示 |
| 登入帳號與 PIN `components/member-login.test.tsx` | 變更 PIN 分別回成功、舊 PIN 有誤、限流，以及沒收到結果 | 成功後帶入登入帳號重新登入。結果不明時不重送，說明先試新的 PIN |
| Discord 綁定 `components/member-discord.test.tsx`、`src/routes/auth/auth.test.tsx` | 綁定返回時分別成功、取消、已綁定其他帳號、登入過期、帳號遭封禁、沒收到結果。取得授權網址途中換成其他會員或讀不到身分 | 授權碼只送一次，網址參數已清除。成功展開選單，失敗只說明原因。遭封禁時更新為未登入並保留說明。換人後不前往 Discord，讀不到身分時留在選單說明 |
| 登入引導 `components/session-prompt.test.tsx` | 使用者觸發的寫入回 401 `ACCESS_SESSION_REQUIRED` 或 403 `ACCESS_MEMBER_REQUIRED`，另在身分重讀期間觸發 | 開啟登入視窗並說明原因。會員限定時取消後仍是原訪客 |

## Unverified

- 若後端改變本機 HTTPS 或 session 行為，同步契約後須重跑三種裝置的 [FQ11](../roadmap.md#待確認事項) 驗收。
- CI 的 `check` 已包含原 `Contract check` 的離線驗證。`e2e` 另需能讀取公開後端。GitHub 必要檢查與自動修正狀態以 `develop` 規則及 Actions 變數為準。
- 遊戲主檔僅需 `seed-catalog`，不依賴示範帳號或隊伍。CI 啟動後端時也須在 migration 後執行此步驟。端對端測試不自行寫入資料庫。
- 後端 repo 目前公開，CI 取得後端不需權杖；若改為私有，Dependabot 開的 PR 在 GitHub Actions 無法讀取一般 repo Secrets，須一併處理（例如 Dependabot secrets 或調整觸發條件）。
