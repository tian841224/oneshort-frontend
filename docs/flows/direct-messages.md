---
description: 一對一私訊的發起、右欄切換、離開狀態，以及線上成員搜尋與私訊入口的流程與業務規則；改私訊或線上成員功能前先讀
covers:
  - src/features/messaging/
  - src/features/stats/
doc_type: flow
---

# 私訊與線上成員

## Trigger

- 使用者在隊員列、線上成員列或私訊清單點「私訊」。
- 使用者在桌機左側選單下方或 `/online` 搜尋線上成員。
- 收到 `direct.room_changed`、`system.online_characters_changed` 或 `subscription.revoked`。

## Steps

- 發起：「私訊」> 沒有身分時先走 [identity-session](identity-session.md) > `POST /me/direct-rooms` > 桌機右欄切換到該對話／手機切到私訊檢視 > 訂閱 `direct:{roomId}`
- 離開：`DELETE /me/direct-rooms/{roomId}` > 本人清單移除 > 對方收到 `direct.room_changed`
- 線上成員：桌機左側選單下方或 `/online` > `GET /stats/online-characters`（`q`、`job_class_id`、`min_level`、`max_level`、`limit`、`cursor`）> 列表；`system.online_characters_changed` > 失效重讀

## Business rules

- 〔後端〕會員與已有角色的訪客才能發起私訊。
- 〔前端〕沒有身分的使用者點「私訊」時，直接開啟共用建角視窗。完成後回到原畫面的成員列，重讀原本選取的對象。若對方已結束訪客身分，停止建立私訊。暫時離線的既有對話仍可留言。
- 〔前端〕桌機點「私訊」→ 直接切換右欄對話；手機切到私訊檢視。
- 〔後端〕主動離開私訊 → 本人清單移除該對話；對方看到「對方已離開」，雙方停止傳送，對方只能選擇離開。前端跨裝置依 `direct.room_changed` 與 `subscription.revoked` 同步畫面。
- 〔後端〕對方離開後，本人仍可把留下的訊息標為已讀（`PATCH /me/direct-rooms/{roomId}/read`），只通知自己 → 前端照常送出已讀並清除紅點。
- 〔後端〕線上成員以名稱或角色代碼、職業與等級區間組合搜尋（例如「莓」＋主教＋140–160 級）→ 由查詢參數在後端過濾；前端不自行過濾。名稱與代碼都是部分符合，不分大小寫，開頭的 `#` 可有可無。例子：`#ab123456`、`AB12` → 都找得到代碼 AB123456 的角色。
- 〔前端〕線上成員不需登入。桌機固定顯示在左側選單下方，手機不顯示也不讀取。每列顯示名稱、`#角色代碼`、等級與職業，訪客沒有代碼，只顯示名稱。自己任何一個角色的名稱都以強調色顯示。
- 〔前端〕標題旁的「1,284 位」是在線連線數，包含沒有登入的連線與同一人的多個分頁，因此可能多於列出的角色。
- 〔前端〕往下捲動 → 持續讀取下一頁，下方顯示載入中，直到全部讀完。下一頁讀取失敗時保留已讀取的成員，重試只讀下一頁。
- 〔前端〕停止輸入 0.4 秒後才搜尋。
- 〔共用〕等級為 1 至 200 的整數，最低等級不能高於最高等級 → 不符時說明並停止查詢，修正後恢復。例子：160 至 140 →「最低等級不能高於最高等級。」；201 →「等級請輸入 1 至 200。」
- 〔前端〕有人上下線 → 收到 `system.online_characters_changed` 時失效重讀。各分頁隨機錯開，最多每 30 秒重讀一次，分頁在背景時不重讀，避免所有連線同時讀取。列表不重複顯示同一角色。

## Failure modes

- 私訊路由尚未開放（契約標 `x-oneshort-mounted: false`）→ 開放前不顯示私訊入口，於 F5.2 加入。

## Unverified

- 私訊未讀數的來源與已讀時機，F5.2 依契約核對。
