---
name: local
description: "在本機啟動前端開發環境（本機 Node 或 Docker）、接本機後端，以及執行測試與端對端測試時使用。"
---

# 本機開發環境

## 前提

- 本機後端：依後端 repo 的說明啟動，前端預期它在 `http://localhost:8080`，並以本機環境執行（才有 `POST /dev/sessions`，且只允許 `http://localhost:3000` 來源）。本 repo 不放後端的設定或腳本。
- 第一次使用時把 `.env.example` 複製成 `.env.local`（不進版控）。

## 啟動前端

二擇一：

- 本機 Node：安裝最新 LTS 的 Node 與最新版 pnpm，執行 `pnpm install`、`pnpm dev`。
- Docker：執行 `docker compose up web`，容器內會安裝最新版 pnpm 並啟動開發伺服器。

兩種方式都必須是 `http://localhost:3000`（`vite.config.ts` 固定 port）；port 被占用時先關掉占用的程式，不要改 port，否則後端會擋下跨來源請求。

## 測試

指令與何時要跑，依 [docs/conventions/testing.md](../../../docs/conventions/testing.md) 的時機對照表與改動對照表：

- `pnpm test:watch`：開發中持續跑單元與元件測試。
- `pnpm check`：推送前的完整檢查。
- 本機 Node 低於最新 LTS（例如 jsdom 等依賴要求的版本）時，在容器內跑一次檢查：`docker compose run --rm -T web sh -c "npm install -g pnpm@latest && pnpm install --frozen-lockfile --store-dir /app/node_modules/.pnpm-store --config.confirm-modules-purge=false && pnpm check"`。
- `pnpm test:e2e`、`pnpm test:e2e --grep <標籤>`：端對端測試。先安裝 Chromium、WebKit 與系統依賴，見[測試規範](../../../docs/conventions/testing.md)。F0.4 的靜態 UI 測試不需後端，F0.6 起涉及 API 的測試須先啟動本機後端。

## 常見問題

- 請求被 CORS 擋下：確認前端網址是 `http://localhost:3000`（不是 `127.0.0.1:3000`），且後端以本機環境執行。
- Docker 在 Windows 上修改檔案後沒有熱更新：bind mount 的檔案事件可能沒有傳進容器，改用本機 Node 執行，或在 `vite.config.ts` 為容器啟用 polling。
