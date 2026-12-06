# 待補項目

整合與驗收時要完成的項目。完成後刪除該列。

| 項目 | 來源 | 負責 |
|---|---|---|
| Wiki 補完：覆蓋率腳本顯示原作百科還有 35 段文字未移植（表格、計算機、提示框）。廣場章也要加回 Armero。 | `scripts/wiki-coverage.py` | wiki |
| 無盡之塔樓層模式的接線：狀態欄位 `floorsNext` 與暫停規則 `pauseQuitLabel`／`pauseQuitAction` 已完成（wave79）。還缺：暫停選單改用這兩個規則；結算在樓層模式隱藏「Puntuación」「Mejor combo」並顯示「Seguir en el piso {n}」（原作 `dW`）；HUD 計分板在樓層模式顯示「Por pisos」。 | `wave79-t27` 報告 | battle、pause-summary、battle-hud |
| 寶箱選卡畫面：原作是全畫面遮罩、「寶箱」標題與「選擇一件裝備 · −30 金幣」副標、「道具 0/6」欄位列（含鎖定格）、依稀有度上色的寬卡片（稀有度膠囊、類別、數值效果、「新！」緞帶）與底部「自動寶箱」。新版仍是小卡片（wave86 並排圖 29）。 | `wave86` 並排圖 | level-up-picker |
| 結算畫面細節：新版縮放比原作大約 15%；本局傷害條的底色與條色較淡；條名缺少「· hit」字尾（原作「1. 攻擊：劍 · hit」）。 | `wave86` 並排圖 30 | pause-summary |
| 選卡接線與控制器：戰鬥頁 `pickerView()` 要傳入 `skillSlots`（普攻與已學技能）、`perkLimits` 與正在處理的等級（原作 `level - pendingLevelUps + 1`）。戰鬥控制器還不支援單卡重抽、單項強化放逐與自動技能（原作自動選擇目前與之後的升級卡，寶箱維持手動）。 | `wave83-t28` 報告 | battle、level-up-picker |
