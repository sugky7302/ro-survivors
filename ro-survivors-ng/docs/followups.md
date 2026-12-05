# 待補項目

整合與驗收時要完成的項目。完成後刪除該列。

| 項目 | 來源 | 負責 |
|---|---|---|
| 技能的傷害曲線與基本攻擊成長數值仍在 bundle 的 buildFn 內 | wave2b-t27 | battle、skills |
| 廣場的玩家還沒讀取目前角色的外觀與紙娃娃，固定使用男性劍士 | `town.component.ts` 預設 `characterLook` | plaza |

| Deity 是局內技能進化系統（`runItems.deityLevel`、`skillDeityPending`），不屬於塔。需在戰鬥模擬器實作。 | `main-B5fPZH1M.js` | battle |
| 火球術天賦 `burnRamp`（`ha.cast` #12）只寫入 `hookState.fireboltBurnRamp`，`skill-executor.ts` 與 `damage-pipeline.ts` 都沒有讀取，所以天賦沒有效果。 | t27 第 25 批回報；`grep fireboltBurnRamp` | battle |
| 模擬器缺少測試入口：指定初始技能、指定產生的怪物（含 elite、tier、`isT3Unit` 與狀態）。cast、damageMult、kill 三類鉤子與 5 種怪物行為的整合測試都需要它。 | t27 第 25 批回報 | battle |
| `battle.page.ts` 還沒組裝 HUD 的 `runItems` 與結算畫面的 `lootItems`、`dps`。欄位來源見 t27 第 27 批回報：`player.runItems`、`RUN_ITEM_SPECS`、`BattleSummary.loot*`、`damageBySkill`。 | `1043884`、`4a88db7` | battle |
