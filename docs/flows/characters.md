---
description: 角色新增、編輯、刪除、切換目前角色與角色頭像的流程與業務規則；改角色管理或頭像前先讀
covers:
  - src/features/identity/
doc_type: flow
---

# 角色管理與頭像

## Trigger

- 使用者從「我的角色」開啟角色管理視窗。
- 收到 `character.updated` 事件（`account:{id}` 連線後自動訂閱）。

## Steps

- 我的角色 > 管理視窗（桌機 Dialog／手機 Drawer）> `POST`／`PATCH`／`DELETE /me/characters…` > 成功後 `/me` 與角色列表查詢失效
- `character.updated` > `identity` 的 `events.ts` > 角色相關查詢失效 > 各處角色顯示更新

## Business rules

- 〔前端〕角色管理在原畫面視窗進行，不新增路由；完成後原地更新。
- 〔共用〕角色欄位（暱稱、代碼、職業、等級）的必填 → 任一欄為空字串或未選時即時提示並停用儲存；只有空白字元的值由後端判斷。例子：暱稱為空字串 → 提示「請輸入暱稱」；職業未選 → 提示「請選擇職業」；四個欄位都有值 → 可儲存。
- 〔後端〕角色欄位的長度與等級範圍 → 契約目前沒有限制值（已列入 Roadmap「待後端定案」），前端不自訂；以後端錯誤碼與 `errors` 欄位標示。契約補上後改為〔共用〕並補例子。
- 〔後端〕角色能否刪除 → 以後端回應為準。
- 〔後端〕停用帳號最後一個啟用中的角色 → 視同離開所有私訊：私訊房全部停止收送，之後重新啟用角色也不能再與原對象開啟私訊。〔前端〕停用時若這是帳號最後一個啟用中的角色，先開確認視窗說明這個後果，使用者確認後才送出；還有其他啟用角色時直接停用。例子：帳號有雨音（啟用）、星野凜（啟用）→ 停用雨音不跳確認；只剩雨音啟用 → 停用雨音前跳確認。
- 〔後端〕帳號沒有任何啟用中的角色時，新建的角色自動成為主角色與目前角色 → 建立後只讓 `/me` 與角色列表失效，不再呼叫 `PATCH /me/session`；已有啟用角色時新角色不自動切換。（後端 `develop` 已於 `523dbfb` 合併，F0.9 同步契約後核對）
- 〔前端〕切換目前角色（`PATCH /me/session`）→ 只讓 `/me` 與依目前角色計算的查詢失效，不重建 WebSocket；回應不帶 `X-Oneshort-Session`。（後端 `develop` 已於 `523dbfb` 合併，F0.9 同步契約後核對）
- 〔後端〕`PUT /me/pin`：帳號第一次設定 PIN 只送 `pin`，成功後 session 不變；已有 PIN 時必須同時送 `current_pin`（4–6 位半形數字），成功後帳號所有 session（含目前這個）失效並帶 `X-Oneshort-Session: changed`，前端關閉視窗並引導重新登入。舊 PIN 錯誤回 401 `IDENTITY_INVALID_CREDENTIALS`（錯誤碼不是 `ACCESS_SESSION_REQUIRED`，不影響身分狀態，留在視窗標示欄位）；缺少或格式不對回 400 `IDENTITY_PIN_INVALID`（`errors[].field` 為 `current_pin`）；錯太多次回 429 `IDENTITY_TOO_MANY_ATTEMPTS`，與快速登入共用倒數。這個路由不帶 `Idempotency-Key`。（後端 `develop` 已於 `523dbfb` 合併，F0.9 同步契約後核對）
- 〔共用〕PIN 欄位 → 依契約 `^[0-9]{4,6}$`，不去除空白；不符時即時提示並停用送出。例子：`1234` → 可送出；`123` → 提示「PIN 為 4–6 位數字」；`12a4` → 同上；` 1234`（前有空白）→ 同上；`123456` → 可送出。已有 PIN 時舊 PIN 欄位套用同一規則。
- 〔後端〕角色頭像 `avatar_url` 只接受 `https://` 開頭、最多 512 字的圖片直連，傳 `null` 清除。儲存前後端實際讀取圖片：原始檔超過 524,288 位元組回 400 `MEDIA_IMAGE_TOO_LARGE`，其他讀取失敗（不是 PNG、JPEG、GIF、WebP，或無法讀取）回 400 `MEDIA_IMAGE_UNREADABLE`，依 `errors` 標示欄位。前端不自行下載圖片檢查大小（`OS-42`，後端 `4864e8b`）。
- 〔前端〕儲存前預覽 → 以 `POST /media/previews`（`{url}`，需要 session）取得後端驗證過的圖片二進位，轉成 `blob:` 網址顯示；失敗依同一組錯誤碼標示欄位，不能套用。只採用最後一次輸入的連結結果。預覽與儲存新連結共用每個 IP 每分鐘 10 次的額度，超過回 429，依 `Retry-After` 倒數。
- 〔前端〕頭像顯示 → 一律請求後端代理 `GET /characters/{characterId}/avatar`，不直接載入 `avatar_url`；等比例填滿並置中裁切，角色管理處為 34 × 34 px，`<img>` 加 `referrerpolicy="no-referrer"`。代理回 404 `MEDIA_IMAGE_NOT_AVAILABLE`（沒有頭像或讀取失敗）時顯示預設頭像，不顯示破圖。代理回應快取 1 小時，原圖變更最多 1 小時才反映。
- 〔前端〕導覽列目前角色的頭像網址加 `?v=<updated_at>`（`/me.character.updated_at`）避開舊快取。（後端 `develop` 已於 `523dbfb` 合併，F0.9 同步契約後核對）後端另已決定在回應加上圖片版本欄位（沒有頭像為 `null`，前端不發請求），取代 404 fallback 與 `?v=` 的做法，後端實作後改用該欄位。

## Failure modes

- 儲存時遇欄位驗證錯誤 → 依 problem+json 的 `errors` 標示欄位，視窗不關閉。

## Unverified

- 刪除目前角色後的目前角色如何決定，F1.4 依契約核對。
- 頭像版本欄位的名稱與各回應的位置，等後端實作後補上（見 Roadmap「待後端定案才排入」）。
