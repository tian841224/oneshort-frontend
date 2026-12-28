---
description: 系統公告、最新公告彈窗、跑馬燈、問題回報與管理後台存取的流程與業務規則；改公告、回報或 /admin 前先讀
covers:
  - src/features/moderation/
doc_type: flow
---

# 系統公告、跑馬燈、問題回報與管理後台

## Trigger

- 進站時讀最新公告與跑馬燈；收到 `system.announcements.changed`、`system.notice.updated`（`broadcast` 自動訂閱）。
- 使用者瀏覽 `/announcements`、送出問題回報，或進入 `/admin/*`。

## Steps

- 公告：`GET /announcements/latest` > 最新公告彈窗；`GET /announcements` > 列表；事件 > 失效重讀
- 跑馬燈：`GET /notice` > 頂部跑馬燈；`system.notice.updated` > 失效重讀
- 回報：`/bug-reports` > 表單 > `POST /bug-reports`
- 後台：`/admin/*` > 判斷是否管理員 > 非管理員顯示 404

## Business rules

- 〔後端〕系統公告是最多 4000 字的 Markdown 原文 → 前端以不允許原始 HTML 的方式渲染（react-markdown 不加 `rehype-raw`），連結只允許 `http:`、`https:`。
- 〔前端〕公告不放圖片 → `![替代文字](網址)` 不產生 `<img>`，只顯示替代文字（CSP `img-src` 只放行後端網域，規則見 [security](../conventions/security.md)）。
- 〔後端〕公告列表的順序 → 依後端回傳順序顯示，不依 `pinned` 重新分組或排序。
- 〔前端〕送出問題回報前 → 明確提醒使用者勿在標題或描述填寫個人資料。
- 〔前端〕非管理員（含未登入、訪客與一般會員）進入 `/admin/*` → 顯示 404，不顯示後台導覽入口；實際權限仍以後端為準。

## Failure modes

- 後台操作時權限被收回 → 後端回 403，前端改顯示 404。

## Unverified

- 問題回報在契約中標 `x-oneshort-mounted: false`，F5 依後端開放的契約核對。
- 目前契約不含任何 `/admin/*` 路由，也沒有管理員欄位。管理員的判斷方式與後台路由待後端提供，F5.3 開工前確認。
