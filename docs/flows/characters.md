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
- 〔共用〕新增角色時必填暱稱、代碼、職業和等級，編輯時只檢查有傳的欄位。暱稱原文限 1–20 字，去掉前後空白後不能為空。代碼去掉前後空白後限 1–8 個半形英數字，後端將小寫轉為大寫。例如暱稱只有空白或原文 21 字時停用儲存，代碼 ` ab12 ` 儲存為 `AB12`。
- 〔共用〕職業須從職業主檔選取，等級為 1–200 的整數。例如 `job_class_id` 為 0 且主檔有這個職業時可選，未選職業或等級為 201 時停用儲存。
- 〔後端〕角色能否刪除 → 以後端回應為準。
- 〔後端〕停用帳號最後一個啟用中的角色 → 視同離開所有私訊：私訊房全部停止收送，之後重新啟用角色也不能再與原對象開啟私訊。〔前端〕停用時若這是帳號最後一個啟用中的角色，先開確認視窗說明這個後果，使用者確認後才送出；還有其他啟用角色時直接停用。例子：帳號有雨音（啟用）、星野凜（啟用）→ 停用雨音不跳確認；只剩雨音啟用 → 停用雨音前跳確認。
- 〔後端〕帳號沒有任何啟用中的角色時，新建的角色自動成為主角色與目前角色 → 建立後只讓 `/me` 與角色列表失效，不再呼叫 `PATCH /me/session`；已有啟用角色時新角色不自動切換。
- 〔前端〕切換目前角色（`PATCH /me/session`）→ 只讓 `/me` 與依目前角色計算的查詢失效，不重建 WebSocket；回應不帶 `X-Oneshort-Session`。
- 〔後端〕`PUT /me/pin`：帳號第一次設定 PIN 只送 `pin`，成功後 session 不變；已有 PIN 時必須同時送 `current_pin`（4–6 位半形數字），成功後帳號所有 session（含目前這個）失效並帶 `X-Oneshort-Session: changed`，前端關閉視窗並引導重新登入。舊 PIN 錯誤回 401 `IDENTITY_INVALID_CREDENTIALS`（錯誤碼不是 `ACCESS_SESSION_REQUIRED`，不影響身分狀態，留在視窗標示欄位）；缺少或格式不對回 400 `IDENTITY_PIN_INVALID`（`errors[].field` 為 `current_pin`）；錯太多次回 429 `IDENTITY_TOO_MANY_ATTEMPTS`，與快速登入共用倒數。這個路由不帶 `Idempotency-Key`。
- 〔共用〕PIN 欄位 → 依契約 `^[0-9]{4,6}$`，不去除空白；不符時即時提示並停用送出。例子：`1234` → 可送出；`123` → 提示「PIN 為 4–6 位數字」；`12a4` → 同上；` 1234`（前有空白）→ 同上；`123456` → 可送出。已有 PIN 時舊 PIN 欄位套用同一規則。
- 〔共用〕角色頭像 `avatar_url` 與預覽的 `url` 須為 HTTPS 圖片直連，最多 512 字，不含帳密。更新頭像時傳 `null` 清除，省略則保留。例如網址 513 字時停用預覽與套用，512 字仍須通過後端驗證。
- 〔後端〕新增或變更圖片連結時，後端儲存前實際讀取圖片，連結與已儲存的值相同時不重讀也不扣額度。PNG、JPEG、GIF、WebP 原始檔最多 524,288 位元組，寬高各最多 4096 px。前端不自行下載檢查（`OS-42`）。
- 〔後端〕超過檔案大小時圖片錯誤碼為 `MEDIA_IMAGE_TOO_LARGE`，尺寸超限、格式不符或無法讀取時為 `MEDIA_IMAGE_UNREADABLE`。預覽失敗直接回 400 和該錯誤碼。儲存頭像失敗則回 400 `IDENTITY_PROFILE_INVALID`，從 `errors` 中讀取 `field` 為 `avatar_url` 的 `code`。
- 〔前端〕儲存前預覽 → 以 `POST /media/previews`（`{url}`，需要 session）取得後端驗證過的圖片二進位資料（`Cache-Control: no-store`），轉成 `blob:` 網址顯示。失敗時依錯誤碼標示欄位，不能套用。只採用最後一次輸入的連結結果。預覽與儲存新連結共用每個 IP 每分鐘 10 次的額度，超過回 429，依 `Retry-After` 倒數。
- 〔前端〕頭像顯示 → 一律使用公開代理 `GET /characters/{characterId}/avatar`，不直接載入 `avatar_url`；等比例填滿並置中裁切，角色管理處為 34 × 34 px，`<img>` 加 `referrerpolicy="no-referrer"`。代理回 404 `MEDIA_IMAGE_NOT_AVAILABLE`（沒有頭像或讀取失敗）時顯示預設頭像，不顯示破圖。只有成功的代理回應可公開快取 1 小時，原圖變更最多 1 小時才反映。
- 〔前端〕目前只有 `/me.character.updated_at` 可用來更新導覽列頭像的快取網址（`?v=<updated_at>`）。F1.4 等後端提供專用圖片版本欄位再實作。版本為 `null` 時直接顯示預設頭像，有版本但代理讀取失敗時仍顯示預設頭像。

## Failure modes

- 儲存時遇欄位驗證錯誤 → 依 problem+json 的 `errors` 標示欄位，視窗不關閉。

## Unverified

- 刪除目前角色後的目前角色如何決定，F1.4 依契約核對。
- 頭像版本欄位的名稱與各回應的位置，等後端實作後補上（見 Roadmap「待後端定案才排入」）。
