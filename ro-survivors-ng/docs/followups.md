# 待補項目

整合與驗收時要完成的項目。完成後刪除該列。

| 項目 | 來源 | 負責 |
|---|---|---|
| Wiki 補完：覆蓋率腳本顯示原作百科還有 35 段文字未移植（表格、計算機、提示框）。廣場章也要加回 Armero。 | `scripts/wiki-coverage.py` | wiki |
| 無盡之塔樓層模式的接線：狀態欄位 `floorsNext` 與暫停規則 `pauseQuitLabel`／`pauseQuitAction` 已完成（wave79）。還缺：暫停選單改用這兩個規則；結算在樓層模式隱藏「Puntuación」「Mejor combo」並顯示「Seguir en el piso {n}」（原作 `dW`）；HUD 計分板在樓層模式顯示「Por pisos」。 | `wave79-t27` 報告 | battle、pause-summary、battle-hud |
| 寶箱選卡的戰鬥頁接線：元件已完成（wave92）。戰鬥頁 `pickerView()` 在寶箱模式還要傳入 `chestSlots`（可共用 `buildRunItemHudView()` 的欄位，加上各欄位的 `vals`；一般關卡容量 6、無盡之塔 5）。自動寶箱控制器完成後，要傳入 `canAutoSelectChests` 並接收 `(autoSelectChests)`。待選神祇格要接到現有的 `pickDeity()` 流程。 | `wave92-t28` 報告 | battle、level-up-picker |
| 選卡操作的戰鬥頁接線：模擬器與元件已支援單卡重抽及單項強化放逐。戰鬥頁須傳入 `rerollCardsLeft`、`banishUpsLeft`、`perkLimits` 及各卡片的 `canReroll`、`canBanishUpgrade`、`noBanUp`，並將 `(rerollCard)`、`(banishUpgrade)` 接到現有模擬器操作。自動技能仍需傳入 `canAutoSelectSkills`。 | `wave95-t27`、`wave97-t28` 報告 | battle、level-up-picker |
