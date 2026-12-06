# 待補項目

整合與驗收時要完成的項目。完成後刪除該列。

| 項目 | 來源 | 負責 |
|---|---|---|
| Wiki 補完：覆蓋率腳本顯示原作百科還有 257 段文字未移植（表格、計算機、提示框）。廣場章也要加回 Armero。 | `scripts/wiki-coverage.py` | wiki |
| 無盡之塔樓層模式的接線：狀態欄位 `floorsNext` 與暫停規則 `pauseQuitLabel`／`pauseQuitAction` 已完成（wave79）。還缺：暫停選單改用這兩個規則；結算在樓層模式隱藏「Puntuación」「Mejor combo」並顯示「Seguir en el piso {n}」（原作 `dW`）；HUD 計分板在樓層模式顯示「Por pisos」。 另外，戰鬥頁要把本局種子（`replay.seed`、`recordSeed`）傳入 `simulator.init` 的 `seed`，樓層模式的固定種子抽卡才會隨每局不同（wave80）。 | `wave79-t27` 報告 | battle、pause-summary、battle-hud |
| 寵物發言：原作單人遊戲時，寵物會評論這一局（百科寵物章「Jugando solo, tu pet comenta la partida…」）。新版沒有寵物發言事件。 | `wave57a-t28` 報告 | pets、battle |
