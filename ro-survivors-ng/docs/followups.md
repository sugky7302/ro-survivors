# 待補項目

整合與驗收時要完成的項目。完成後刪除該列。

| 項目 | 來源 | 負責 |
|---|---|---|
| DPS 計量表的切換測試：戰鬥頁已改用 `buildDpsViewFromEntries()`，500 ms 節流已有測試（wave109）。還缺 `K` 鍵與按鈕切換，以及重開遊戲記得 `ro-survivors.dps-open` 狀態的自動化測試。 | `wave109-t27` 報告 | battle |
| 頭目專屬招式分段：原作 69 處 `shake()` 中有 46 處沒有對應的觸發點，因為新版缺少這些頭目招式分段（例如 Kraken 渦流與十字水浪、Golden Thief Bug 金殼爆發與金幣棋盤、Wooden Golem 地震與倒木、Bacsojin 湖面攻擊、Goblin Leader 鉤爪與捕網、Moonlight 鐘罩、Evil Snake Lord 召喚儀式）。完整清單、所在函式與參數見 `docs/boss/shake-calls.md`。逐一比對頭目 PLAN 後，照原作補上招式與震動。 | `wave105-t28` 報告 | battle、boss |
