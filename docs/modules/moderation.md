---
description: moderation 模組的定位、契約範圍與技術限制；實作系統公告、跑馬燈、問題回報或管理後台前先讀（業務規則見 docs/flows/system-announcements.md）
covers:
  - src/features/moderation/
doc_type: module
---

# `features/moderation` — 系統公告、跑馬燈、回報與管理後台

## Responsibility

- 負責：前台系統公告列表與最新公告彈窗、跑馬燈、問題回報，以及 `/admin/*` 管理後台（公告、跑馬燈、封禁、全站隊伍與公會、回報、統計）。
- 不負責：公會內部公告（`guild`）。
- 業務規則：[system-announcements](../flows/system-announcements.md)。

## Entrypoints

| 類型 | 項目 | 備註 |
|---|---|---|
| 路由 | `/announcements`、`/bug-reports`、`/admin/*` | — |
| 前台 | `GET /announcements`、`GET /announcements/latest`、`GET /notice` | public |
| 問題回報 | `GET`／`POST /bug-reports` | 契約標 `x-oneshort-mounted: false` |
| 管理後台（已開放） | `/admin/announcements*`、`/admin/notice` | `x-access: admin` |
| 管理後台（未開放） | `/admin/bans*`、`/admin/bug-reports*`、`/admin/guilds*`、`/admin/parties*`、`/admin/stats` | 契約標 `x-oneshort-mounted: false` |
| 即時事件 | `system.announcements.changed`、`system.notice.updated` | 經自動訂閱的 `broadcast` |

## Flow

- 公告：元件 > `queries.ts` > `api.ts`；`system.announcements.changed` > 公告查詢失效

## Shared state

- 查詢鍵 `['moderation', 'announcements', ...]`、`['moderation', 'notice']`、`['moderation', 'admin', ...]`。

## Invariants and gotchas

- 公告 Markdown 只經 `src/shared/text` 的 react-markdown 元件渲染（[security](../conventions/security.md)）。
- `/admin/*` 路由由 TanStack Router 自動分割成獨立 chunk，一般使用者不下載後台程式；權限仍以後端為準。

## 開發內容與對照

| Roadmap | 內容 |
|---|---|
| F2.2 | 跑馬燈、最新公告彈窗 |
| F5.1 | 系統公告列表、問題回報 |
| F5.3 | 管理後台 |

## Unverified

- 尚無程式；F5 依後端開放的路由核對。
