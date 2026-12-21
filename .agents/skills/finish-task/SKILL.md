---
name: finish-task
description: "完成一個 Roadmap 項目或工作階段準備收工時使用：依對照表補齊測試並執行、對照完成的定義、更新 Roadmap 與工作紀錄、同步 YouTrack、回報。"
---

# 收工

依 `AGENTS.md` §2「收工」執行，本 skill 只列步驟與要讀的文件，規則以各文件為準。

1. **測試**：依 [testing](../../../docs/conventions/testing.md) 的改動對照表，確認五層中受影響的每一層都有測試，並跑完對照表要求的指令（只改 `docs/`、`README.md` 免跑）。
2. **完成的定義**：逐項對照 testing 的「完成的定義」，未完成的項目寫進回報，不勾選 Roadmap。
3. **文件**：改動讓 `docs/` 失準時同步更新；業務規則有變更時更新 `docs/flows/`；新的取捨寫決策文件。
4. **Roadmap 與工作紀錄**：在 [roadmap](../../../docs/roadmap.md) 勾選完成的項目；在 [progress log](../../../docs/progress/log.md) 檔尾**追加**一筆，格式見該檔開頭，不修改既有紀錄。
5. **YouTrack**：完成 Roadmap 項目或變更業務規則時，依 [youtrack-sync](../youtrack-sync/SKILL.md) 同步；寫入前先列清單確認。
6. **回報**：完成了什麼、執行的檢查與結果、YouTrack 同步狀態、需要後端配合的事項（契約缺口、未開放路由）、下一步。略過的檢查要寫明理由。
