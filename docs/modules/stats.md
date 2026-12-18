---
description: stats 模組的定位、契約範圍、開發內容與商業邏輯；實作在線人數、線上成員搜尋或統計摘要前先讀
covers:
  - src/features/stats/
doc_type: module
---

# `features/stats` — 在線統計與線上成員

## 定位與邊界

- **負責**：全站在線人數顯示、線上角色列表與組合搜尋（含發起私訊入口）、公開統計摘要。
- **不負責**：私訊對話室本體（點選私訊時透過 `features/messaging` 的公開介面切換右欄對話）。

## 契約範圍

| 類型 | 項目 | 備註 |
|---|---|---|
| REST | `GET /stats/online` | 公開，已掛載 |
| REST（未掛載） | `GET /stats/online-characters`、`GET /stats/summary` | 契約目前標 `x-oneshort-mounted: false`，待後端開放掛載 |
| 即時事件 | `system.online_count`、`system.online_characters_changed` | 透過 `broadcast` 接收 |

## 開發內容與對照

| Roadmap | 內容 | YouTrack | 後端相依 |
|---|---|---|---|
| F2.2 | 大廳在線人數即時更新 | — | — |
| F5.2 | 線上角色名單、名稱／職業／等級組合搜尋、發起私訊入口 | `OS-21` | `OS-26` 已完成，待後端掛載路由 |

## 商業邏輯與互動規則

- **組合搜尋（`OS-21`）**：支援角色名稱關鍵字、職業與等級區間組合篩選（例如「莓」＋主教＋140–160 級），同帳號／角色上下線狀態變動時透過 `system.online_characters_changed` 失效重讀並保持去重。
- **發起私訊入口（`OS-21`）**：會員與已有角色的訪客點擊線上成員可透過 `features/messaging` 公開介面直接於右欄切換或建立私訊；匿名使用者點擊時先觸發 `features/identity` 建立訪客角色，完成後返回原畫面。
