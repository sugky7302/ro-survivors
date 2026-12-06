# 待補項目

整合與驗收時要完成的項目。完成後刪除該列。

| 項目 | 來源 | 負責 |
|---|---|---|
| Wiki 補完：覆蓋率腳本顯示原作百科還有 257 段文字未移植（表格、計算機、提示框）。廣場章也要加回 Armero。 | `scripts/wiki-coverage.py` | wiki |
| 神祇效果的小差異：Arcane Shot 用基本施放選目標（原作依敵群選落點）；Shadowstep 背後受阻時不搜尋最近可行走點；毒霧不分中毒來源；塵土每 150 ms 刷新緩速（原作逐幀）。 | `wave54e`、`wave54f` 報告 | battle |
| 無盡之塔暫停按鈕：新版沒有「樓層模式」狀態，以網址 `floor>1` 近似原作的 `endless.floors`。 | `wave56b-t27` 報告 | battle |
| 鐵匠視窗：原作會記住上次選取的物品（`j$`），精煉後的數值比較也列出詞條文字的變化。新版兩者都沒有。 | `wave60-t27` 報告 | blacksmith |
| 寵物發言：原作單人遊戲時，寵物會評論這一局（百科寵物章「Jugando solo, tu pet comenta la partida…」）。新版沒有寵物發言事件。 | `wave57a-t28` 報告 | pets、battle |
| 百科「怎麼玩」 | 原作「每個本局等級」四張數值卡（傷害 +3%、最大 HP +0.5%、升級時治療 30%、可選卡片 3）尚未加入。常數目前在 `pages/battle/model/`，百科 widget 不能依賴 page；需先把常數移到 entities 再顯示。 | 待 t27 第 69 批 commit 後指派 |
