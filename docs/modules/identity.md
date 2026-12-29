---
description: identity 模組的定位、契約範圍、共用狀態與技術限制；實作登入、訪客、角色、Discord 綁定或解除前先讀（業務規則見 docs/flows/identity-session.md、characters.md）
covers:
  - src/features/identity/
doc_type: module
---

# `features/identity` — 身分與角色

## Responsibility

- 負責：全站唯一的身分狀態（`GET /me`）、訪客建立、帳號＋PIN 登入與註冊、Discord 登入／回呼／綁定／解除、登出、多角色 CRUD 與切換目前角色、全站 401／403 的身分引導。
- 不負責：隊伍、公會等業務權限（以後端回應為準）；任何 token 或密碼的本地儲存。
- 業務規則：[identity-session](../flows/identity-session.md)、[characters](../flows/characters.md)。

## Entrypoints

| 類型 | 項目 | 備註 |
|---|---|---|
| 路由 | `/auth/discord/callback`、`/auth/login`、`/me` | 快速登入和註冊在原頁開啟。`/auth/login` 是 Discord 登入失敗的返回頁，`/me` 另行接入 |
| 身分與認證 | `GET /me`、`POST /guest-sessions`、`POST /auth/quick-login`、`GET /auth/quick-login/status`、`GET /auth/discord/authorize`、`GET /auth/discord/callback`、`POST /auth/discord/upgrade`、`POST /auth/logout`、`PUT /me/pin`、`PATCH /me/session` | `POST /dev/sessions` 標 `x-oneshort-dev: true`，只供測試 |
| 角色 | `GET`／`POST /me/characters`、`PATCH`／`DELETE /me/characters/{characterId}` | 切換目前角色使用 `PATCH /me/session` |
| 綁定 | `POST`／`DELETE /me/identities/discord` | 綁定使用 `intent=link` 取得的授權碼與 `state` |
| 頭像 | `GET /characters/{characterId}/avatar` | 寫入 `icon_base64`，依 `icon_version` 讀取圖片 |
| 即時事件 | `character.updated`、`subscription.revoked` | `account:{id}` 連線後自動訂閱 |
| 對其他模組 | `useMe()` 取得目前帳號與角色，`useOwnCharacters()` 取得本人全部角色（目前角色在前，含停用中與清單仍列出的已刪除角色，讓使用者選擇時只取 `is_active`），清單讀取失敗時只有目前角色。`useKnowsOwnCharacters()` 確認清單已讀到，要判斷某個角色不是本人的之前先確認。`useRequestIdentity()` 在需要身分時交給共用流程，`useReadMeState()` 在事件或非同步流程中讀取當下的身分，不受渲染時間影響。身分變動的事件合併期間，`data` 可能仍屬於前一個帳號，要據此授權操作時須確認 `ready`。`pendingIdentityRead()` 等到身分變動的通知都已送達，且 `/me` 沒有進行中的重讀（含暫停或被新的重讀取代），讀取因人而異的資料時先等待再比對帳號。重讀失敗時 `data` 仍是先前的帳號，不能放行時改用 `useConfirmAccount()`：`/me` 最近一次讀取成功，而且是同一個帳號才通過，讀取失敗就不通過。通知的讀取、全部已讀與全部清除使用它，隊伍的讀取在身分讀不到時仍繼續。`useIsSwitchingCharacter()` 在切換目前角色的請求進行中為真，由後端依目前角色認定執行者的操作須先停止。`useIdentitySettled()` 在 `/me` 沒有重讀且沒有開啟身分視窗時為真，不是由使用者按下的接續操作等到這時才開始 | 與根層的 `IdentityProvider` 一起由 `index.ts` 匯出。`DiscordCallback`、`LoginPage` 與 `returnPath()` 只供路由檔使用 |

## Flow

- 身分查詢由 `useMe()` 經 `api.ts` 呼叫 `src/shared/api`。`GET /me` 關閉 session 事件，只有 401 `ACCESS_SESSION_REQUIRED` 轉為 `null`，其餘錯誤保留錯誤碼。
- 多份會籍清單同時完成時，讀取端先等身分查詢結束，核對本次回應及最新身分。寫入端不在持鎖期間等待其他查詢。
- 首次設定或變更 PIN 才載入表單程式。與通知面板一樣，下載失敗可重試，下載本身不包含帳號或 PIN。
- Discord 返回頁專用的登入、升級和綁定請求放在 `callback/queries.ts` 與 `callback/api.ts`，隨返回頁載入，和會員選單共用身分快取與限流倒數。
- 公會讀取會籍時，`useConfirmAccount()` 回傳的函式可指定第二個參數為 `true`，透過同一筆身分查詢向後端確認會員。公會寫入由 `useMemberWrite()` 核對原會員後才執行。若漏收分頁通知，重讀時發現帳號或身分類別改變，立即以目前身分重建即時連線，不重複觸發登入流程。
- 初次讀取身分或收到登出通知後，若身分尚未確認就遇到讀取失敗，無論自動或手動重試，成功後都重建一次即時連線。這段期間其他分頁可能已登入，沿用匿名連線會收不到公會職務異動。已確認的同一會員例行重讀時不重連。
- 同源分頁用 Web Locks 協調變更登入狀態的請求（建立訪客、快速登入、Discord 回呼與升級、登出及變更 PIN）與公會表單送出。送出與核對寫入結果時，從讀取身分到寫入完成共用同一把鎖，避免身分回應在途中時 Cookie 被另一個分頁換掉。直接操作 Cookie 或未使用這把鎖的其他用戶端不在協調範圍內，授權仍由後端判斷。
- 若另一分頁已在操作，這次請求不排隊，待使用者重試。會員寫入在取得鎖前先等既有的身分查詢結束，持鎖時只做不會自動重試的核對。快速登入須比對原本的訪客或未登入狀態，設定 PIN 與公會表單須比對原會員。換人或無法核對就不送出。
- `useIdentityFlow()` 管理一次身分請求的來源與接續動作。`useGuestForm()` 在建角時讀取職業清單，以 React Hook Form 管理輸入，再透過 `useCreateGuest()` 送出。建立回應只供比對，完整身分以重讀的 `/me` 為準。
- `useQuickForm()` 僅在註冊時透過 `useQuickAuth()` 查詢登入帳號狀態。登入與註冊均以 `account_name`、`pin` 和必填的 `intent`（`login` 或 `register`）送出。訪客升級確認與會員建角共用 `useMemberFields()`，與訪客建角共用 `useProfileFields()`。顯示角色資料才讀取職業清單。
- `useDiscordRedirect()` 取得授權網址並檢查網域，把返回位置和用途（登入或綁定）存入 `sessionStorage` 後整頁前往。`DiscordCallback` 在請求前清除網址參數。登入時依回應返回原頁、開啟升級確認或前往 `/auth/login`。綁定時返回原頁，成功則展開會員選單，失敗則由 `IdentityDialog` 說明原因。
- `CharacterMenu` 管理會員選單與它開啟的視窗。`MemberRoles` 列出角色，`useRoleActions()` 執行切換與啟用，並保存最近一次操作的狀態。新增、編輯、補代碼、停用與刪除在 `member-role-dialog.tsx`，登入帳號與 PIN 在 `PinDialog`，解除綁定在 `UnlinkDiscordDialog`。只有一組欄位的視窗共用 `src/shared/ui` 的 `FormDialog`，只需確認的視窗共用 `ConfirmDialog`。
- `useLogout()` 以背景寫入送出登出。session 已失效時視為已登出，不開啟登入引導。
- `__root.tsx` 只掛載一個 `IdentityProvider`。它接收 `src/shared/api` 發出的 `changed` 與 `expired` 事件，先清除舊身分再重讀 `/me`。`expired` 另啟動登入引導。`member-required` 只開啟快速登入，不清除身分。來源元件卸載時取消該來源的接續動作。首次查詢期間收到身分變更、無法比對原帳號時也停止接續。
- 根版面將 `IdentityEntry` 傳給 `AppShell` 的頂列。快速登入、註冊、建角、角色清單與身分確認共用同一個 `IdentityDialog`，由 `IdentityProvider` 統一掛載。需要接回原操作時呼叫 `useRequestIdentity()` 傳回的函式並提供接續動作，私訊來源指定 `guest`。Discord 登入後不回到目前頁面時，另外提供返回位置。

## Shared state

- `['identity', 'me']` 是全站唯一的身分來源，只由 identity 自己讓它失效。`src/shared/api` 提供 session 事件與是否正在合併事件的唯讀狀態，不引用查詢鍵。接續及建角前從 QueryClient 取最新狀態，避免誤用上一次渲染的身分（[architecture](../architecture.md)）。
- 跨分頁通知與建角回覆 `IDENTITY_ALREADY_AUTHENTICATED` 共用重讀流程。清空查詢時以帳號 ID、身分類型與角色 ID 比對，區分已確認未登入和原身分未知。升級視窗只保留比對與預填所需的訪客角色資料。接續動作只接收最新查詢結果。
- 訪客建角、快速登入、會員建角、編輯角色和 Discord 授權各有一個 `['identity', '<用途>-retry-at']` 鍵，保存這個分頁收到 429 後可重新送出的時間，關閉視窗不會清除倒數。角色管理、變更 PIN 與解除綁定共用編輯角色的倒數。舊 PIN 連續輸錯則與快速登入共用倒數。後端仍會依請求來源判斷是否限流。
- `GET /me` 的 `character` 使用 `IdentityMeCurrentCharacter`，含 `updated_at`、`player_code` 與 `icon_version`。快速登入與 Discord 登入均用 `IdentityCharacterItem`。三者都可能為 `null`，登入後重新讀取 `/me`。登入方式從 `login_methods` 取得。
- `useCharacters()` 依帳號 ID 查詢角色清單。`useCreateCharacter()` 以每次意圖的冪等鍵建立角色。成功後讓 `/me` 與角色清單失效，依 `character.id` 確認目前角色。清單要等會員身分確認後才能讀取，因此先重讀 `/me` 再讓清單失效。身分事件會清除角色清單。每次成功重讀 `/me` 後，只保留目前會員的角色清單。`character.updated` 由 `IdentityProvider` 掛載的 `events.ts` 處理，重讀順序相同。其他模組顯示的角色資料由各自的 `events.ts` 重讀。

## Invariants and gotchas

- `sessionStorage` 的 `oneshort.return-to` 只存站內路徑，讀取時再驗證一次。`oneshort.discord-intent` 只存 `login` 或 `link`。兩者使用後即清除。
- 變更 PIN 沒收到結果時不重送。後端可能已換成新的 PIN 並清除所有 session，處理方式見[角色管理](../flows/characters.md)。
- PIN 與 Discord 授權碼不放入查詢鍵、mutation 變數、跨分頁通知、網址或持久化儲存。登入帳號僅用於查詢狀態及本人登入設定，狀態查詢不留快取。顯示角色一律使用 `name` 與 `player_code`。快速登入送出後即清除請求參照，重連時不重播寫入。
- 回呼頁讀完 `code`、`state` 後立即以 `history.replaceState` 清除網址參數，再呼叫後端回呼端點（[security](../conventions/security.md)）。
- 登入對話框必須能從任何模組開啟並在完成後接續原操作，因此以 `index.ts` 匯出的介面提供，不讓其他模組直接操作 identity 的內部狀態。
- 改到登入、建角或分頁同步時，依[身分流程的回歸測試](../conventions/testing.md#身分流程的回歸測試)核對回應先後與重送次數。

## 開發內容與對照

| Roadmap | 內容 | YouTrack |
|---|---|---|
| F1.1 | `/me` 與身分狀態、延遲建立訪客 | `OS-3` |
| F1.2 | 頂列角色選單、帳號與 PIN 登入、註冊、訪客升級、限流倒數、首次建角與角色清單 | `OS-3`、`OS-43` |
| F1.3 | Discord 登入與回呼頁、會員登出、訪客編輯角色、設定與角色選單改版 | `OS-3` |
| F1.4 | 會員選單切換角色、角色管理視窗、設定登入帳號與變更 PIN。角色頭像另行開發 | `OS-3`、`OS-37` |
| F1.5 | Discord 綁定、解除與衝突提示 | `OS-3` |
| F1.6 | 登入過期與會員限定時的登入引導 | `OS-3` |
| F2.5 | `character.updated` 更新角色顯示 | `OS-3` |

## Unverified

- B4.2 的桌機與手機均已核對頂列、登入、註冊、訪客升級、首次建角與角色清單。測試頁使用相同元件驗證原對象與跨分頁同步。實際的私訊來源待後續功能接入。
