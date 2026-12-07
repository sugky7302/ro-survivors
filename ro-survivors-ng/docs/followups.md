# 待補項目

整合與驗收時要完成的項目。完成後刪除該列。

| 項目 | 來源 | 負責 |
|---|---|---|
| 頭目專屬招式分段：原作 69 處 `shake()` 中有 46 處沒有對應的觸發點，因為新版缺少這些頭目招式分段（例如 Kraken 渦流與十字水浪、Golden Thief Bug 金殼爆發與金幣棋盤、Wooden Golem 地震與倒木、Bacsojin 湖面攻擊、Goblin Leader 鉤爪與捕網、Moonlight 鐘罩、Evil Snake Lord 召喚儀式）。完整清單、所在函式與參數見 `docs/boss/shake-calls.md`。逐一比對頭目 PLAN 後，照原作補上招式與震動。 | `wave105-t28` 報告 | battle、boss |
| 手把鏡頭：原作右搖桿上下縮放、LB/RB 旋轉（`read-changelog` Beta 0.3 的說明）。新版右搖桿只取水平旋轉，沒有縮放，也沒有 LB/RB。請在 bundle 找出參數後移植並測試。 | `wave118` 審查 | input、battle、plaza |
| 觸控操作：戰鬥與廣場都用 `new InputRouter(window)`，但 router 只在目標是 `HTMLElement` 時才綁定指標事件，所以觸控搖桿、雙指縮放與兩指旋轉都沒有作用。請改綁到畫布並確認滑鼠左鍵不會啟動觸控搖桿，再加瀏覽器或元件測試。 | `wave118` 審查 | input、battle、plaza |
