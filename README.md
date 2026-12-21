# oneshort-frontend

OneShort 遊戲組隊平台的前端（Vite + React + TypeScript + TanStack Router 純 SPA，部署在 Vercel，手機優先），透過後端的 `/api/v3` 與 `/ws` 取得資料。

本 repo 於 2026-12-17 建立，取代舊前端：舊版與後端 `/api/v3` 的身分、WebSocket 協定與隊伍端點差異太大，因此開新 repo 重寫，舊版只參考畫面與素材。

- 架構：[docs/architecture.md](docs/architecture.md)
- 業務規則與功能流程：[docs/flows/](docs/flows/README.md)
- 名詞表：[docs/glossary.md](docs/glossary.md)
- 設計稿索引：[docs/conventions/design.md](docs/conventions/design.md)
- 開發順序：[docs/roadmap.md](docs/roadmap.md)
- AI agent 規則：[AGENTS.md](AGENTS.md)

| 環境 | 前端 | 後端 |
|---|---|---|
| [本機 HTTPS 與整合測試](.agents/skills/local/SKILL.md#本機-https) | `https://localhost:3000` | `https://localhost:8080` |
| 本機未指定憑證 | `http://localhost:3000` | `http://localhost:8080` |
| Demo | `https://oneshort-demo.tian1224.com` | `https://oneshort-demo-api.tian1224.com` |
| 正式 | `https://oneshort.tian1224.com` | `https://oneshort-api.tian1224.com` |
