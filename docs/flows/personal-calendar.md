---
description: 個人行事曆彙整本人已入隊的公會與一般預約隊伍的流程與業務規則；改 /calendar 或共用週曆前先讀
covers:
  - src/features/party/
doc_type: flow
---

# 個人行事曆（`OS-35`）

## Trigger

- 使用者從「所有房間」下方的入口進入 `/calendar`。

## Steps

- `/calendar` > `GET /parties?mine=true`（加 `status`、`time_scope`，分頁）> 依 `Asia/Taipei` 歸日 > 共用週曆元件（`src/shared/ui/`）> 點場次 > `/parties/$partyId`

## Business rules

- 〔後端〕收錄範圍是本人已入隊且有查看權的各公會與一般預約隊伍，排除即時隊伍、僅看房、待審、已離隊與已關閉 → 由 `mine`、`status`、`time_scope` 查詢參數過濾，前端不自行過濾。參數無法完整過濾時，回報後端補充。
- 〔前端〕場次 → 依 `Asia/Taipei` 歸日，不依瀏覽器時區。
- 〔前端〕同一房間有多個自有角色 → 合併成一筆顯示。
- 〔前端〕點場次 → 開啟該房與隊聊；返回時保留原本的週次與日期。

## Failure modes

- 分頁讀取失敗 → 保留已載入的週次，顯示重試。

## Unverified

- `status`、`time_scope` 的列舉值能否完整表達上述排除條件，F4.6 依契約核對。
