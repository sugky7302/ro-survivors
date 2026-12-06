# 待補項目

整合與驗收時要完成的項目。完成後刪除該列。

| 項目 | 來源 | 負責 |
|---|---|---|
| Wiki 補完：覆蓋率腳本顯示原作百科還有 257 段文字未移植（表格、計算機、提示框）。廣場章也要加回 Armero。 | `scripts/wiki-coverage.py` | wiki |
| 神祇效果的小差異：Arcane Shot 用基本施放選目標（原作依敵群選落點）；Shadowstep 背後受阻時不搜尋最近可行走點；毒霧不分中毒來源；塵土每 150 ms 刷新緩速（原作逐幀）。 | `wave54e`、`wave54f` 報告 | battle |
| 無盡之塔暫停按鈕：新版沒有「樓層模式」狀態，以網址 `floor>1` 近似原作的 `endless.floors`。 | `wave56b-t27` 報告 | battle |
| 寵物發言：原作單人遊戲時，寵物會評論這一局（百科寵物章「Jugando solo, tu pet comenta la partida…」）。新版沒有寵物發言事件。 | `wave57a-t28` 報告 | pets、battle |
| 角色面板狀態與天賦分頁版面 | 雷達圖頂點數值與「比例 0–20」、窄的 −／＋ 方塊按鈕、「本局中」無框兩欄清單、提示列與重置按鈕固定在頁尾上方、天賦樹上方的職業分頁按鈕在畫面上看不到。對照 `12-charpanel-stats` 與 `13-charpanel-talents`。 | 待改派（t27 第 69b 批未完成） |
