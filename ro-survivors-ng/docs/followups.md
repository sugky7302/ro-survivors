# 待補項目

整合與驗收時要完成的項目。完成後刪除該列。

| 項目 | 來源 | 負責 |
|---|---|---|
| 頭目專屬招式分段：原作 69 處 `shake()` 中有 46 處沒有對應的觸發點，因為新版缺少這些頭目招式分段（例如 Kraken 渦流與十字水浪、Golden Thief Bug 金殼爆發與金幣棋盤、Wooden Golem 地震與倒木、Bacsojin 湖面攻擊、Goblin Leader 鉤爪與捕網、Moonlight 鐘罩、Evil Snake Lord 召喚儀式）。完整清單、所在函式與參數見 `docs/boss/shake-calls.md`。逐一比對頭目 PLAN 後，照原作補上招式與震動。 | `wave105-t28` 報告 | battle、boss |
| 點擊移動（戰鬥）：InputRouter 已輸出 `tap`（觸控輕點），但戰鬥還沒使用。原作戰鬥的輕點與滑鼠左鍵都用 `pickGround` 取地面點，再以 `walk.nearestWalkable` 與 `walk.pathTo` 走過去。`@shared/lib/walk-grid` 已有照原作的 `pathTo`（wave127）。 | `wave123` 審查 | battle |
| 暫停選單與系統設定的戰鬥頁測試：`battle.page.ts` 已接線 `Escape`／觸控暫停鈕凍結與恢復、以及由暫停選單開啟系統設定後關閉仍保持暫停直到點擊繼續，缺戰鬥頁自動化測試。 | `wave107-t26` 報告 | battle |
| 無盡之塔負面詛咒接線與測試：塔內連擊縮短等負面詛咒（對應 `bundle-acceptance.integration.spec.ts` E12 標記）尚未接線至 `BattleSimulator` 與戰鬥頁，需補齊實作與測試。 | `wave107-t26` 報告 | battle、endless-tower |
| 怪物屬性資料合一（擴充內容 E2 前）：戰鬥用 `pages/battle/model/data/battle-tables.data.ts` 的 `MONSTER_ELEMENTS`（原作 jr），`entities/monster` 另有含屬性等級的 `MONSTER_ATTRIBUTES`。目前以一致性測試防止分歧。接上擴充內容時，請把 jr 移到 `entities/monster` 作為唯一來源，並確認 `ink_snake`、`ink_serpent`（原作沒有屬性，倍率為 1）在非擴充模式不變。 | `wave119` 審查 | entities/monster、battle |
| 屬性相剋表的待確認格：念對不死 Lv4 採 175%（部分轉載為 150%），需以 roidv.com 的實表核對。 | `wave119-t26` 報告 | entities/monster |
