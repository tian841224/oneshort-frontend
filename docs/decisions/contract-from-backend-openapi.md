---
description: 為什麼 API 型別只從後端匯出的 OpenAPI 產生、如何同步與呼叫；改 API 呼叫方式或契約同步前先讀
covers:
  - src/contract/
  - src/shared/api/
  - scripts/
doc_type: decision
---

# API 型別只從後端匯出的 OpenAPI 產生

## Context

- 後端不提供手寫的 API 文件，契約來自後端程式碼。
- 後端提供單一契約檔 `api/openapi.json`（OpenAPI 3.1，以後端 commit 作為版本），內含全部路由的請求與回應型別、即時事件聯集 `RealtimeEvent`（含 `system.resync`、`subscription.revoked`）、WebSocket 客戶端操作與伺服器回覆，以及錯誤碼列舉 `ErrorCode`。

## Decision

- 以同步腳本依指定的後端 commit 下載 `api/openapi.json`，用 openapi-typescript 產生型別到 `src/contract/`；產生結果提交在本 repo，禁止手改。
- 以 openapi-fetch 建立唯一的 API client（`src/shared/api`），依路徑與方法自動帶入請求、回應型別；`credentials: 'include'` 設在 client。
- 即時事件型別使用 `RealtimeEvent`，依 `type` 縮小為單一事件；WebSocket 操作與回覆使用契約中的協定 schema；錯誤碼使用 `ErrorCode` 列舉。
- 契約中標 `x-oneshort-dev: true` 的開發用路由只在端對端測試中呼叫。
- CI 檢查 `src/contract/` 與指定的後端版本一致。

## Alternatives

- **後端只提供型別、路由與型別的對應由前端手寫**：對應關係沒有機器檢查，寫錯只能在執行時發現。不採用。
- **前端手寫 API 型別**：與後端漂移時只能在執行時發現。不採用。
- **後端發佈 npm 套件**：多一套發佈流程與權杖管理，單人開發收益不大。不採用。

## Consequences

- F0 的前置條件是後端提供 `api/openapi.json`；在那之前前端不能開始串接 API。
- 契約中標 `x-oneshort-mounted: false` 的路由在後端尚未開放，前端可以先開發，但要等後端開放後才能上線。
- 前端 CI 需要能讀取契約檔的唯讀權杖。
- 後端宣告的回應型別與實際回應不一致時，型別檢查擋不住，要靠端對端測試發現；發現時回後端修正。
