---
description: identity 模組的定位、契約範圍、共用狀態與技術限制；實作登入、訪客、角色、Discord 綁定或解除前先讀（業務規則見 docs/flows/identity-session.md、characters.md）
covers:
  - src/features/identity/
doc_type: module
---

# `features/identity` — 身分與角色

## Responsibility

- 負責：全站唯一的身分狀態（`GET /me`）、訪客建立、代碼＋PIN 登入與註冊、Discord 登入／回呼／綁定／解除、登出、多角色 CRUD 與切換目前角色、全站 401／403 的身分引導。
- 不負責：隊伍、公會等業務權限（以後端回應為準）；任何 token 或密碼的本地儲存。
- 業務規則：[identity-session](../flows/identity-session.md)、[characters](../flows/characters.md)。

## Entrypoints

| 類型 | 項目 | 備註 |
|---|---|---|
| 路由 | `/auth/login`、`/auth/discord/callback`、`/me` | — |
| 身分與認證 | `GET /me`、`POST /guest-sessions`、`POST /auth/quick-login`、`GET /auth/quick-login/status`、`GET /auth/discord/authorize`、`GET /auth/discord/callback`、`POST /auth/logout`、`PUT /me/pin`、`PATCH /me/session` | `POST /dev/sessions` 標 `x-oneshort-dev: true`，只供測試 |
| 角色 | `GET`／`POST /me/characters`、`PATCH`／`DELETE /me/characters/{characterId}` | — |
| 綁定 | `POST`／`DELETE /me/identities/discord` | 綁定使用 `intent=link` 取得的授權碼與 `state` |
| 頭像 | `GET /characters/{characterId}/avatar`、`POST /media/previews` | 代理與預覽回傳圖片二進位 |
| 即時事件 | `character.updated`、`subscription.revoked` | `account:{id}` 連線後自動訂閱 |
| 對其他模組 | 目前帳號與角色的查詢 hook、開啟「建立訪客或登入」對話框的介面 | 由 `index.ts` 匯出 |

## Flow

- 身分：元件 > `useMe()` > `api.ts` > `src/shared/api`（`GET /me` 關閉 session 事件，401 轉為 `null` 表示未登入）
- session 異動：`src/shared/api` 發出 session 事件（`changed`／`expired`）> identity 掛在 `__root.tsx` 的無畫面元件 > 讓 `['identity', 'me']` 失效、重建 WebSocket；`expired` 另開登入對話框

## Shared state

- `['identity', 'me']` 是全站唯一的身分來源，只由 identity 自己讓它失效；`src/shared/api` 不引用這個查詢鍵，只發出 session 變更事件（[architecture](../architecture.md)）。
- `GET /me` 的 `character` 使用 `IdentityMeCurrentCharacter`，含 `updated_at`。Discord 登入仍用 `IdentityMeCharacter`，快速登入用 `IdentityQuickLoginCharacterItem`。三者都可能為 `null`，登入後重新讀取 `/me`。

## Invariants and gotchas

- 回呼頁讀完 `code`、`state` 後立即以 `history.replaceState` 清除網址參數，再呼叫後端回呼端點（[security](../conventions/security.md)）。
- 登入對話框必須能從任何模組開啟並在完成後接續原操作，因此以 `index.ts` 匯出的介面提供，不讓其他模組直接操作 identity 的內部狀態。

## 開發內容與對照

| Roadmap | 內容 | YouTrack |
|---|---|---|
| F1.1 | `/me` 與身分狀態、延遲建立訪客 | `OS-3` |
| F1.2 | 代碼＋PIN 登入與註冊、PIN 錯誤節流倒數 | `OS-3` |
| F1.3 | Discord 登入與回呼頁、退出訪客前確認、登出 | `OS-3` |
| F1.4 | 角色管理視窗、角色頭像、PIN 更新 | `OS-3`、`OS-37` |
| F1.5 | Discord 綁定、解除與衝突提示 | `OS-3` |
| F1.6 | 全站 401／403 處理 | `OS-3` |
| F2.5 | `character.updated` 更新角色顯示 | `OS-3` |
| 待後端定案 | 頭像版本欄位 | `OS-37` |

## Unverified

- 尚無程式；F1 依實作核對查詢鍵與匯出介面。
