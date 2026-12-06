# 待補項目

整合與驗收時要完成的項目。完成後刪除該列。

| 項目 | 來源 | 負責 |
|---|---|---|
| Wiki 補完：覆蓋率腳本顯示原作百科還有 35 段文字未移植（表格、計算機、提示框）。廣場章也要加回 Armero。 | `scripts/wiki-coverage.py` | wiki |
| 無盡之塔樓層模式的接線：狀態欄位 `floorsNext` 與暫停規則 `pauseQuitLabel`／`pauseQuitAction` 已完成（wave79）。還缺：暫停選單改用這兩個規則；結算在樓層模式隱藏「Puntuación」「Mejor combo」並顯示「Seguir en el piso {n}」（原作 `dW`）；HUD 計分板在樓層模式顯示「Por pisos」。 | `wave79-t27` 報告 | battle、pause-summary、battle-hud |
| 寵物發言的畫面：規則與事件已完成（wave81，原作 `class JH`）。還缺：`battle-scene.ts` 的頭上泡泡（與 t26 的鏡頭修改在同一檔，待分開 commit）；戰鬥頁把目前語系的翻譯器設給 `BattleScene.translator`，否則泡泡顯示西文。 | `wave81-t27` 報告 | battle |
| 戰鬥截圖 28～30：`qa/compare-battle.mjs` 的升級選卡、寶箱、結算三個畫面在兩端都不穩定逾時（wave76）。需要改成每個畫面各自從存檔快照直接進入該狀態。 | `wave76-t26` 報告 | qa |
| 樣式預算：`battle-hud.component.ts` 的元件樣式 11.12 kB，超過 8 kB 預算（建置警告）。把子區塊樣式拆到子元件或獨立 CSS 檔。 | 建置警告 | battle-hud |
