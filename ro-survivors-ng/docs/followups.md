# 待補項目

整合與驗收時要完成的項目。完成後刪除該列。

| 項目 | 來源 | 負責 |
|---|---|---|
| 頭目專屬招式分段：原作 69 處 `shake()` 中有 46 處沒有對應的觸發點，因為新版缺少這些頭目招式分段（例如 Kraken 渦流與十字水浪、Golden Thief Bug 金殼爆發與金幣棋盤、Wooden Golem 地震與倒木、Bacsojin 湖面攻擊、Goblin Leader 鉤爪與捕網、Moonlight 鐘罩、Evil Snake Lord 召喚儀式）。完整清單、所在函式與參數見 `docs/boss/shake-calls.md`。逐一比對頭目 PLAN 後，照原作補上招式與震動。 | `wave105-t28` 報告 | battle、boss |
| 無盡之塔負面詛咒接線與測試：塔內連擊縮短等負面詛咒（對應 `bundle-acceptance.integration.spec.ts` E12 標記）尚未接線至 `BattleSimulator` 與戰鬥頁，需補齊實作與測試。 | `wave107-t26` 報告 | battle、endless-tower |
| 屬性相剋表的待確認格：念對不死 Lv4 採 175%（部分轉載為 150%），需以 roidv.com 的實表核對。 | `wave119-t26` 報告 | entities/monster |
| 角色面板版面：原作面板全畫面（淺藍背景、看不到廣場、無 ×、返回鈕底部置中）、裝備欄顯示「GS 0/63」與武器插槽「◇◇」；新版為 960px 視窗、有 ×、返回鈕靠左、只有數字無插槽。 | `wave137-t27` 報告 | character-panel |
| 廣場鏡頭：1280×800 與 390×844 時新版人物比原作大（鏡頭較近）。需比對原作廣場初始 zoom／鏡頭距離／FOV（bytes.find）後修正。 | `wave137-t27` 報告 | plaza-camera |
| 百科內容版面：同樣 1280×800 時，新版百科左側清單與內文卡片比原作大、內文段落也較短（外框大小相同，非 zoom 疊加）。需逐章比對字級、間距與文字。 | `wave140` t24 截圖 | wiki |
