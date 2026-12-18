---
description: identity 模組的定位、契約範圍、開發內容與商業邏輯；實作登入、訪客、角色管理、Discord 綁定或帳號合併前先讀
covers:
  - src/features/identity/
doc_type: module
---

# `features/identity` — 身分與角色

## 定位與邊界

- **負責**：全站唯一身分狀態（`GET /me`）、訪客建立、代碼＋PIN 登入與註冊、Discord OAuth 登入／回呼／綁定／解除、登出、帳號合併、多角色 CRUD 與切換目前角色、全站 401／403 身分引導。
- **不負責**：隊伍／公會等業務權限計算（一律以後端回應為準）、表單以外的密碼或 token 本地儲存。

## 契約範圍

| 類型 | 項目 | 備註 |
|---|---|---|
| 身分與認證 | `GET /me`、`POST /guest-sessions`、`POST /auth/quick-login`、`GET /auth/quick-login/status`、`GET /auth/discord/authorize`、`GET /auth/discord/callback`、`POST /auth/logout`、`PUT /me/pin`、`PATCH /me/session` | `POST /dev/sessions` 標 `x-oneshort-dev: true`，僅供測試 |
| 角色管理 | `GET /me/characters`、`POST /me/characters`、`PATCH /me/characters/{characterId}`、`DELETE /me/characters/{characterId}` | — |
| 綁定與合併 | `POST /me/identities/discord`、`DELETE /me/identities/discord`、`POST /me/account-merges` | — |
| 即時事件 | `character.updated`、`subscription.revoked` | `account:{id}` 連線後自動訂閱 |

## 開發內容與對照

| Roadmap | 內容 | YouTrack |
|---|---|---|
| F1.1 | `/me` 與身分狀態、延遲建立訪客（暱稱、職業、等級） | `OS-3` |
| F1.2 | 代碼＋PIN 登入與註冊、PIN 錯誤節流倒數（429 `Retry-After`） | `OS-3` |
| F1.3 | Discord 登入與回呼頁（`/auth/discord/callback`）、`guest_ended` 一次性提示、登出 | `OS-3` |
| F1.4 | 角色管理視窗（新增、編輯、刪除、切換目前角色）、PIN 更新 | `OS-3` |
| F1.5 | Discord 綁定與解除、帳號合併預覽與確認 | `OS-3` |
| F1.6 | 全站 401／403 統一處理 | `OS-3` |
| F2.5 | 收到 `character.updated` 更新角色顯示 | `OS-3` |
| 待後端定案 | 角色頭像自訂網址與驗證 | `OS-37` |

## 商業邏輯與互動規則

### 延遲建立訪客與返回原操作（`OS-3`）

- 進站時**不自動建立訪客**；瀏覽大廳、篩選房間、看公開詳情皆不要求身分。
- 第一次觸發需身分的操作（建房、申請、進房隊聊、大廳發言、發起私訊）時，於原畫面開啟「建立訪客或登入」視窗。
- 站內完成建訪客或代碼登入後，關閉視窗並接續原操作；若採 Discord 整頁跳轉，登入後依經驗證的站內 `returnTo` 回到原頁面（不保證自動重送原寫入）。
- `returnTo` 僅接受單一 `/` 開頭的同源路徑；不合法值一律退回 `/`（見 [security.md](../conventions/security.md)）。

### Session 異動、401／403 與 `guest_ended`

- 任何回應帶 `X-Oneshort-Session: changed` 時，由 `shared/api` 讓 `/me` 失效並重建 WebSocket。
- 遇 401 `ACCESS_SESSION_REQUIRED`：讓 `/me` 失效並開啟登入對話框。
- 訪客操作會員功能遇 403 `ACCESS_MEMBER_REQUIRED`：顯示升級引導（代碼＋PIN 註冊或綁定 Discord），不顯示一般錯誤訊息。
- 登入或升級回應的 `guest_ended` 不為 `null` 時，**只提示一次**被離開的隊伍與取消的申請。
- Discord 回呼頁讀完網址上的 `code`、`state` 後，立即以 `history.replaceState` 清除參數，並以 `credentials: 'include'` 呼叫後端回呼端點。

### 角色管理與頭像（`OS-3`、`OS-37`）

- 「我的角色」於原畫面開啟管理視窗（桌機 Dialog／手機 Drawer），不另開路由；支援新增、編輯、刪除與切換目前角色。
- 角色頭像（`OS-37`，待後端圖片驗證定案）：僅接受公開 HTTPS 圖片直連，單張容量上限 512 KB（524,288 位元組），超限拒絕儲存；顯示時等比例填滿並置中裁切（角色管理兩端為 34 × 34 px），網址只能放入 `<img src>`。
