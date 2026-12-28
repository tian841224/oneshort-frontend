---
description: 功能目錄（src/features/<功能>）內部的檔案分工、命名與相依規則；新增或修改功能程式前先讀
covers:
  - src/features/
doc_type: module
---

# 功能模組的寫法

## Responsibility

規定 `src/features/<功能>` 裡每個檔案負責什麼、怎麼命名、誰可以呼叫誰。目錄層級的分層見 [architecture](../architecture.md)。

| 檔案 | 負責 | 不做 |
|---|---|---|
| `index.ts` | 列出其他功能與 `src/routes` 可以使用的元件、hook 與型別 | 放實作 |
| `api.ts` | 以 `src/shared/api` 的 client 呼叫後端，一個端點一個函式，型別取自 `src/contract/` | 直接用 `fetch`、轉換成畫面用的資料 |
| `queries.ts` | 查詢鍵工廠、`useQuery`／`useMutation` hook；mutation 成功後讓相關查詢失效 | 畫面邏輯 |
| `events.ts` | 註冊即時事件處理：預設依事件類型讓對應查詢鍵失效，例外情況（如聊天訊息、在線人數）直接更新查詢快取，交給 `src/shared/realtime` 分派 | 自己開 WebSocket |
| `rules.ts` | `docs/flows/` 標〔共用〕的規則的前端預檢，純函式，輸入為契約型別的資料 | 網路請求、標〔後端〕的規則（排他、排序、配對、名額） |
| `copy.ts` | 本功能的介面文案（zh-TW）。首頁用到的功能把首頁以外的文案另外放一檔（例如 `party` 的 `page-copy.ts`），因為整個檔案會一起計入首頁的 JavaScript | 錯誤碼文案、多個功能共用的狀態文案（放 `src/shared/i18n/`） |
| `components/` | 本功能的元件 | 直接呼叫 `api.ts` |
| `hooks/` | 組合 `queries.ts` 的 hook 與畫面狀態 | 直接呼叫 `api.ts` 或任何網路請求；資料一律經 `queries.ts` 的 hook |

## Entrypoints

- `index.ts` 是本功能唯一的對外入口。

## Flow

- 讀取：元件 > `queries.ts` 的 hook > `api.ts` > `src/shared/api`
- 寫入：元件 > mutation hook > `api.ts` > 成功後依查詢鍵失效
- 即時：`src/shared/realtime` 收到事件 > 依各功能 `events.ts` 註冊的處理器讓查詢失效（例外情況直接更新查詢快取）

## Shared state

- 查詢鍵是跨功能共用的快取位址：格式為 `[功能, 資源, ...參數]`，例如 `['party', 'detail', partyId]`、`['party', 'list', filters]`；其他功能要讓本功能的查詢失效時，使用本功能 `index.ts` 匯出的查詢鍵工廠，不自己拼陣列。

## Invariants and gotchas

- 元件只透過 `queries.ts` 的 hook 取資料與寫入，不直接呼叫 `api.ts`。
- 功能之間只引用對方 `index.ts` 匯出的項目。
- 列舉性欄位（例如隊伍種類）的顯示文字放 `copy.ts`，以契約的值為鍵；值不在對照表時顯示原值，不讓畫面壞掉。

## Unverified

- 唯讀查詢與對照函式可參照 [catalog](../modules/catalog.md)。寫入與即時事件待對應功能實作後核對。
