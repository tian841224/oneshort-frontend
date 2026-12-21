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
- 〔共用〕每次儲存最多 100 筆角色偏好，每筆選 1–64 個 BOSS 和 1–336 個可參加時段，時段編號為 0–335。前端不提供重複選項，達上限時停用新增。例如已選 63 個 BOSS 可再選 1 個，選滿 64 個後停用新增。時段 335 可選，336 不可選。
- 〔後端〕BOSS 須為公會已啟用的項目。重複的角色偏好會合併，同一角色重複的 BOSS 與時段只計一次。
- 〔後端〕草案與已取消的配對紀錄自所屬週期結束起保留 7 天。已生成的紀錄保留到最後一支隊伍清除為止，仍有未關團的隊伍就繼續保留。

## Failure modes

- 試算後成員或偏好已變動 → 以後端錯誤碼提示並重新試算。

## Unverified

- 草案在多個幹部同時操作時的衝突行為，F4.5 依契約核對。
