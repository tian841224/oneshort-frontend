---
description: party 模組的定位、契約範圍、開發內容與商業邏輯；實作大廳房間列表、篩選、建房、席位、申請審核、房內操作或個人行事曆前先讀
covers:
  - src/features/party/
doc_type: module
---

# `features/party` — 隊伍與個人行事曆

## 定位與邊界

- **負責**：大廳房間列表與篩選、房間卡缺額與右欄即時預覽、大廳跨房快速加入、建立與編輯房間、逐席與批次空位條件設定、房主單席招募開關、密碼驗證、看房／進房／離房、申請與審核、成員管理（加入／離隊／踢人／移除分身）、閒置提醒確認、隱藏與關團、我的隊伍／申請／參與歷史、個人行事曆。
- **不負責**：聊天室訊息收發與私訊面板實作（由 `messaging` 提供公開元件與切換介面）。

## 契約範圍

| 類型 | 項目 | 備註 |
|---|---|---|
| 列表與詳情 | `GET /parties`、`POST /parties`、`GET /parties/{partyId}`、`PATCH /parties/{partyId}`、`PUT /parties/{partyId}`、`DELETE /parties/{partyId}`、`GET /activity/recent` | — |
| 席位 | `POST /parties/{partyId}/slots`、`PATCH /parties/{partyId}/slots/{slotId}`、`DELETE /parties/{partyId}/slots/{slotId}` | — |
| 密碼與看房 | `POST /parties/{partyId}/password-checks`、`PUT /parties/{partyId}/visitors/me`、`DELETE /parties/{partyId}/visitors/me` | — |
| 申請與成員 | `GET /parties/{partyId}/applications`、`POST /parties/{partyId}/applications`、`PATCH /parties/{partyId}/applications/{applicationId}`、`DELETE /parties/{partyId}/applications/{applicationId}`、`POST /parties/{partyId}/members`、`DELETE /parties/{partyId}/members/me`、`DELETE /parties/{partyId}/members/{memberId}` | — |
| 狀態與個人 | `POST /parties/{partyId}/liveness`、`GET /me/applications`、`GET /me/party-history` | — |
| 即時事件 | `parties.changed`、`party.updated`、`party.status_changed`、`party.closed`、`party.member_joined`、`party.member_left`、`party.application_created`、`party.application_cancelled`、`party.idle_warning`、`subscription.revoked` | 訂閱 `parties:public`、`party:{id}` |

## 開發內容與對照

| Roadmap | 內容 | YouTrack | 後端相依 |
|---|---|---|---|
| F3.1 | 大廳房間列表、篩選視窗、`preview` 缺額與右欄即時預覽、`parties.changed` 節流失效、跨房快速加入 | `OS-1`、`OS-2`、`OS-22` | `OS-25`（已完成）、`OS-32`（待後端） |
| F3.2 | 隊伍詳情與 viewer 遮罩、大廳密碼驗證視窗、看房進房與離房 | `OS-5`、`OS-6` | `OS-30`（待後端）、`OS-31`（進行中） |
| F3.3 | 建房視窗（含設定空位步驟、逐席／批次條件、`＋ 我的角色` 放入分身） | `OS-4` | `OS-29`（已完成）、`OS-31`（進行中） |
| F3.4 | 逐席資格選角、申請、審核（接受／婉拒與位置條件同列）、卡片內取消申請、直接加入、離隊與踢人 | `OS-5`、`OS-6`、`OS-7`、`OS-8`、`OS-9` | `OS-33`（待後端） |
| F3.5 | 單席招募開關、單席／批次條件原地更新、整隊編輯與 409 衝突處理 | `OS-8`、`OS-10` | `OS-33`（待後端） |
| F3.6 | 閒置提醒「我還在」確認、隱藏、關團、關團後 72 小時唯讀詳情與成員列私訊 | `OS-11`、`OS-13` | — |
| F3.7 | 隊聊整合與房外提示（串接 `messaging`，在隊期間持續訂閱） | `OS-12` | `OS-30`（待後端） |
| F3.8 | 我的隊伍、我的申請（卡片內取消）、參與歷史 | `OS-7`、`OS-11` | — |
| F4.6 | 個人行事曆（跨公會與一般預約總覽，共用週曆元件） | `OS-35` | 可直接以 `GET /parties?mine=true` 彙整 |

## 商業邏輯與互動規則

### 房間加入方式與席位規則

- **加入方式三選一**（待後端 `OS-31`）：開放、密碼、審核三選一；「隱藏」為獨立的可見性設定。
- **一般房無「必要位置」**（待後端 `OS-33`）：建房、單席與批次條件只保留職業、等級上下限與備註；招募開關獨立保留。

### 大廳找房、篩選、預覽與快速加入（`OS-1`、`OS-2`、`OS-22`）

- 桌機將游標移至房間卡或以鍵盤聚焦時，右欄即時預覽該房條件、成員等級與職業；移出後恢復原本對話。手機以點選查看。篩選結果沿用同一種卡片與預覽。
- 未驗證密碼的密碼房在公開列表仍顯示公開缺額；開放房顯示遊戲頻道。
- **跨房快速加入**（待後端 `OS-32`）：於大廳點「快速加入」直接使用目前角色，只比對目前角色可入席且開放招募的公開即時開放房；排序為「在隊人數多 → 剩餘開放空位少（已關閉不計）→ 最早建立」，無合格房間則留在大廳提示。與進房後手動選角加入分開處理。

### 建房、編輯與空位條件（原畫面彈窗，`OS-4`、`OS-10`）

- 建房（基本資訊 → 下一步「設定空位」）、編輯房間、單席／批次條件調整與房間篩選皆於原畫面開啟視窗，不新增路由、完成不切成功頁；按「取消」或 Esc 保留原值。
- 建房時可點「＋ 我的角色」在原處加入同帳號分身。
- 單席條件調整儲存後立即更新原畫面，網址、右欄聊天室、草稿與捲動位置不變；等級下限大於上限等格式錯誤顯示於視窗內。
- 整隊編輯（`PUT /parties/{id}`）遇 409 版本衝突時，重讀最新詳情並保留使用者編輯內容、標示衝突處，避免覆寫他人變更。

### 房內空位開關與成員操作（`OS-8`、`OS-9`、`OS-10`）

- **單席招募開關**（待後端 `OS-33`）：房主點擊未占用空位的整列（編號、×、職業、等級、關閉文字或空白處）即切換開放／關閉；右側「調整條件」獨立開啟設定視窗，不設獨立開關按鈕。開放顯示編號、職業與等級；關閉顯示「× 關閉」並隱藏條件但保留設定，重新開放後恢復原編號與最新條件。全數關閉仍保留房間與名單。
- **自有角色與分身**：以底色、左側色條與角色名顏色辨識，不加「本人」或「我的」標籤；房主保留皇冠。同帳號分身右側顯示「移除」（房主本人不可移除）。
- **其他隊員**：依權限於右側顯示「私訊」（呼叫 `messaging` 切換右欄對話；在後端私訊路由掛載前的 F3 階段，先預留由 `messaging` 匯出的入口插槽，避免 F5 返工隊伍房版面）與「踢出」（須確認目標角色與席次，不可踢出房主或自有角色）。
- **加入與審核**：預覽提供「加入申請」與「進入房間」；選角視窗只列出符合該席資格的角色，無符合角色時停用該席動作。密碼房於大廳彈出密碼視窗，驗證進房後可直接點合格席位入隊。審核的「接受」「婉拒」與位置條件同列；申請人可於「我的申請」卡片內直接取消。

### 閒置、關團與個人行事曆（`OS-11`、`OS-13`、`OS-35`）

- 收到 `party.idle_warning` 時才顯示「我還在」確認視窗；回覆遇 404 `PARTY_IDLE_ACTION_EXPIRED` 時靜默關閉。
- 關團後保留 72 小時唯讀詳情，且仍可從成員列發起私訊。
- **個人行事曆（`OS-35`）**：入口位於「所有房間」下方，沿用公會週曆元件並依 `Asia/Taipei` 歸日；以 `GET /parties?mine=true` 搭配 `status` 與 `time_scope` 查詢參數（避免拉回大量已關閉或即時歷史分頁；若契約參數無法完整過濾再向後端補充）分頁彙整本人已入隊且有查看權的各公會與一般預約隊伍（排除即時、僅看房、待審、已離隊、已關閉），同房多自有角色合併顯示；點場次開啟該房與隊聊，返回時保留週次與日期。
