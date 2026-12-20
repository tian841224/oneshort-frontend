---
description: 公會 BOSS 設定、成員配對偏好、幹部試算與確認生成，以及公會行事曆的流程與業務規則；改公會配對或行事曆前先讀
covers:
  - src/features/guild/
doc_type: flow
---

# 公會 BOSS 配對與公會行事曆

## Trigger

- 成員填寫配對偏好與下週確認。
- 幹部調整 BOSS 設定、試算草案、確認生成。

## Steps

- 偏好：公會首頁 > 偏好視窗（桌機 Dialog／手機 Full-screen Sheet）> `PUT /guilds/{guildId}/me/preferences`
- 生成：`PUT /guilds/{guildId}/boss-configs` > `GET /guilds/{guildId}/match-candidates` > `POST /guilds/{guildId}/match-runs`（試算）> `GET …/match-runs/current-draft` > `POST …/match-runs/{runId}/generation` > 成員收到 `guild.match.assigned`
- 行事曆：`GET /guilds/{guildId}/me/calendar` > 依 `Asia/Taipei` 歸日 > 共用週曆元件

## Business rules

- 〔前端〕配對偏好 → 在原畫面視窗填寫，不新增路由，儲存後原地更新。
- 〔後端〕生成的隊伍須滿足必要職業與最低成團人數 → 由後端試算決定；前端只顯示試算結果與錯誤碼，不自行組隊或判斷能否成團。
- 〔後端〕生成完成 → 成員收到 `guild.match.assigned`；前端讓公會隊伍、行事曆與個人行事曆查詢失效。
- 〔前端〕公會行事曆 → 依 `Asia/Taipei` 歸日，顯示該公會的 BOSS 預約場次；與個人行事曆共用無業務依賴的週曆元件。
- 〔前端〕切換主題或視窗時 → 保留配對試算結果。
- 〔共用〕偏好與設定的數量上限 → 依契約：每次儲存最多 100 個角色的偏好，每個角色的 BOSS 最多 64 個、可參加時段最多 336 個；同一角色或同一 BOSS 重複時後端合併為一筆。前端在選擇時不提供重複選項，達上限時停用新增。例子：已選 64 個 BOSS → 停用新增 BOSS；已選 63 個 → 可再選 1 個。（後端已定案、尚未合併到 `develop`，契約同步後核對）

## Failure modes

- 試算後成員或偏好已變動 → 以後端錯誤碼提示並重新試算。

## Unverified

- 草案在多個幹部同時操作時的衝突行為，F4.5 依契約核對。
