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

- 以同步腳本下載後端 `api/openapi.json`（預設 `develop` 的最新 commit，或指定的 commit），後端 repo 與契約路徑固定在腳本內，`src/contract/source.json` 只記錄來源，存成 `src/contract/openapi.json`，再用 openapi-typescript 產生型別到 `src/contract/openapi.gen.ts`；契約快照、來源紀錄與產生的型別都提交在本 repo，禁止手改。
- 以 openapi-fetch 建立唯一的 API client（`src/shared/api`），依路徑與方法自動帶入請求、回應型別；`credentials: 'include'` 設在 client。
- 即時事件型別使用 `RealtimeEvent`，依 `type` 縮小為單一事件；WebSocket 操作與回覆使用契約中的協定 schema；錯誤碼使用 `ErrorCode` 列舉。
- 契約中標 `x-oneshort-dev: true` 的開發用路由只在端對端測試中呼叫。
- 同步腳本把下載檔的 SHA-256 寫進 `source.json`。SHA-256 一律以 LF 換行的內容計算：`.gitattributes` 把文字檔固定為 LF，但 Windows 本機的工作副本可能是 CRLF，直接對檔案算雜湊會和 CI 不同。`check` 工作不下載後端檔案，也不需要後端 repo 的權杖。`pnpm contract:check` 只做三件事：確認 `openapi.json` 的 SHA-256 與 `source.json` 相同（快照沒有被手改）、以它重新產生的型別與提交的型別相同（型別沒有被手改或漏產生），以及重新產生的 `src/routeTree.gen.ts` 與提交的相同。

## Alternatives

- **後端只提供型別、路由與型別的對應由前端手寫**：對應關係沒有機器檢查，寫錯只能在執行時發現。不採用。
- **前端手寫 API 型別**：與後端漂移時只能在執行時發現。不採用。
- **後端發佈 npm 套件**：多一套發佈流程與權杖管理，單人開發收益不大。不採用。

## Consequences

- F0 的前置條件是後端提供 `api/openapi.json`；在那之前前端不能開始串接 API。
- 契約中標 `x-oneshort-mounted: false` 的路由在後端尚未開放，前端可以先開發，但要等後端開放後才能上線。
- CI 的 `e2e` 工作會從固定的公開後端 repo 取出 `source.json` 指定的完整 commit，核對 `api/openapi.json` 與前端快照一致，再啟動後端。此步驟與本機同步都需要讀取公開 repo，無須提供後端專用權杖。
- 契約提供冪等、session 與限流標頭（`OS-38`）、欄位限制（`OS-39`）、[席位條件與大廳篩選](../flows/party-join.md)（`OS-40`、`OS-41`）及[圖片代理與預覽](../flows/characters.md)（`OS-42`）。
- 後端宣告的回應型別與實際回應不一致時，型別檢查擋不住，要靠端對端測試發現；發現時回後端修正。
