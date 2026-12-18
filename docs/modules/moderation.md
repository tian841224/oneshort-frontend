---
description: moderation 模組的定位、契約範圍、開發內容與商業邏輯；實作系統公告、跑馬燈、問題回報或管理後台前先讀
covers:
  - src/features/moderation/
doc_type: module
---

# `features/moderation` — 系統公告、跑馬燈、回報與管理後台

## 定位與邊界

- **負責**：前台系統公告列表與最新公告彈窗、全站跑馬燈（notice）、玩家問題回報，以及管理員專用的 `/admin/*` 後台（公告、跑馬燈、封禁、全站隊伍與公會、回報管理、管理統計）。
- **不負責**：公會內部公告（屬 `features/guild`）、一般隊伍與公會的前台互動。

## 契約範圍

| 類型 | 項目 | 備註 |
|---|---|---|
| 前台公開 | `GET /announcements`、`GET /announcements/latest`、`GET /notice` | — |
| 問題回報 | `GET /bug-reports`、`POST /bug-reports` | 契約目前標 `x-oneshort-mounted: false` |
| 管理後台（已掛載） | `/admin/announcements*`（GET／POST／PATCH／DELETE、primary GET／PUT）、`/admin/notice`（GET／PUT／DELETE） | 限 `admin` |
| 管理後台（未掛載） | `/admin/bans*`、`/admin/bug-reports*`、`/admin/guilds*`、`/admin/parties*`、`/admin/stats` | 契約目前標 `x-oneshort-mounted: false`，限 `admin` |
| 即時事件 | `system.announcements.changed`、`system.notice.updated` | 透過自動訂閱的 `broadcast` 房間接收 |

## 開發內容與對照

| Roadmap | 內容 | YouTrack |
|---|---|---|
| F2.2 | 跑馬燈、最新系統公告彈窗（監聽 `system.notice.updated`、`system.announcements.changed`） | — |
| F5.1 | 系統公告列表、問題回報（待後端掛載路由） | — |
| F5.3 | 管理後台：公告、跑馬燈、封禁、全站隊伍與公會、回報、統計（待後端掛載路由） | — |

## 商業邏輯與互動規則

- **系統公告渲染**：內容為最多 4000 字的 Markdown 原文，透過 `src/shared/text` 的 `react-markdown` 元件渲染，關閉原始 HTML（不加 `rehype-raw`），連結僅允許 `http:` 與 `https:`；列表一律依後端回傳順序顯示，不依 `pinned` 自行重排。
- **問題回報隱私提醒**：送出表單前明確提醒使用者勿在標題或描述填寫個人資料。
- **管理後台存取控制**：`/admin/*` 對非管理員（含未登入、訪客與一般會員）一律顯示 404，不暴露後台路徑或導覽入口；實際權限仍以後端回應為準。
