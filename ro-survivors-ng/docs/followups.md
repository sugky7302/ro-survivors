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
| 流星雨時機：原作先預警，0.5 秒顯示特效，1.15 秒落地造成傷害，也能擊殺非頭目怪物；目前同一幀送出特效與傷害。普通關卡也還沒有以 `script.runLength` 期限啟動流星雨。 | `Co.timeUp`、`Co.meteorRain`；t26 第 24 批 | battle |
| 頭目狂暴：原作期限到時發流星雨通告；同組頭目被擊殺時，其他頭目移速 ×1.2、傷害 ×1.25，並呼叫 `bossBrains.enrage`。目前到期時改為移速 ×1.3、傷害 ×1.5。 | `Co.killEnemy`；t26 第 24 批 | battle |
| 稀有掉落揭曉：原作 `Co.collect` 進入 `state="reveal"`，`#drop-reveal` 依佇列顯示；目前只有一般 `pickup` 事件。 | `Co.collect`、`nextReveal` | battle |
| 塔戰：起始波次、最佳波次寫回、塔詛咒的連擊縮短，隨 t28 第 26 批確認。 | `Gg`、`ju`；t26 第 24 批 | battle |
| Wiki 只移植了一部分：原作 `main-B5fPZH1M.js` 有 563 個行內五語 `S()` 文字，其中 400 個不在新專案中，多數是 Wiki 的章節內容（例如「El ciclo de una partida」、「Jefes y MVP」）。 | 2026-12-06 掃描 | wiki |
| 技能升級卡的數量上限沒有移植：原作 `countStep` 依單位分別封頂，投射物類 +3（`NU`，只限 `Tw` 清單的技能）、脈衝類 `Math.min(4, pulseRoom())`（`GU`）、目標類 +4（`Rw`）、`zw` 清單為 0；新版 `rollSkillUpgrade` 只用 `UPGRADE_ASPECT_SPECS.count.max` 一個上限。常數已放在 `@entities/skill` 的 `CARD_*_CAP`。 | soul_linker `countCardCap`、`targetCardCap`、`pulseRoom` | battle |
