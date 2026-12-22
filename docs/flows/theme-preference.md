---
description: 全站五款主題的預覽、儲存、取消與防閃爍初始化的流程與規則；改主題或 public/theme-init.js 前先讀
covers:
  - src/shared/ui/
  - public/theme-init.js
doc_type: flow
---

# 主題偏好（`OS-36`）

## Trigger

- 未登入時點頂列「設定」文字按鈕。訪客與會員從[角色選單](identity-session.md)開啟「設定」。兩個入口都在原畫面開啟視窗，接著選「偏好 → 主題」。
- 每次載入頁面時套用已儲存的主題。

## Steps

- 載入：`index.html` 的 `<head>` 同步載入 `public/theme-init.js` > 讀 `localStorage` > 白名單驗證 > 設定 `<html data-theme>`
- 切換：主題視窗 > 點選即預覽 > 「儲存」寫入 `localStorage` 並關閉；「取消」或關閉鈕還原

## Business rules

- 〔前端〕入口在「設定 → 偏好 → 主題」，頂列不另設按鈕；提供 5 款配色：預設深灰橘、星夜藍紫、弓箭手村、魔法森林、天空之城。
- 〔前端〕點選主題 → 立即全站預覽，不重整頁面、不寫入儲存。
- 〔前端〕按「儲存」→ 寫入 `localStorage` 並關閉視窗；按「取消」或關閉鈕 → 還原成開啟前的主題。
- 〔前端〕切換主題 → 保留所在頁面、捲動位置、篩選條件、配對試算結果與未送出草稿。
- 〔前端〕沒有紀錄、值不在白名單或瀏覽器停用儲存 → 靜默使用預設配色。

## Failure modes

- `localStorage` 讀寫丟出例外 → `theme-init.js` 以 `try/catch` 包覆，退回預設配色，不影響頁面載入。

## Unverified

- 主題偏好只存在本機，不跨裝置同步；若後端日後提供偏好欄位再調整。
