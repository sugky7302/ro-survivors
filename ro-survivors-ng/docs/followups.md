# 待補項目

整合與驗收時要完成的項目。完成後刪除該列。

| 項目 | 來源 | 負責 |
|---|---|---|
| 寶箱選卡的待選神祇格：寶箱欄位已接線（wave104）。待選神祇格點擊時還要接到現有的 `pickDeity()` 流程（HUD 已有同樣流程）。自動寶箱在模擬器中尚未實作，所以不傳 `canAutoSelectChests`。 | `wave104-t27` 報告 | battle、level-up-picker |
| DPS 計量表的戰鬥頁接線與測試：`@widgets/dps-meter` 已補齊 `buildDpsViewFromEntries()`、DPS／最高單擊（`maxHit`）／相對百分比與懸停詳情（wave102）；`battle.page.ts` 的 `buildDpsView()` 須改用 `buildDpsViewFromEntries()` 傳入 `elapsedSec`、`maxHit`、`sinceSec`，並補齊 `K` 鍵與按鈕切換、`ro-survivors.dps-open` 記憶、開啟時 500 ms 節流及關閉後不更新畫面的自動化測試。 | `wave102-t26` 報告 | battle |
| 背景自動暫停的戰鬥頁測試：`battle.page.ts` 已接線 `preferences.autoPause` 於 `visibilitychange` 自動暫停，缺自動化測試驗證 `autoPause` 開啟／關閉時的實際行為。 | `wave102-t26` 報告 | battle |
| 快照還原傷害與結算一致性測試：`entities/run-session` 已驗證 `dmgLog`/`dmgSince`/`dmgMax` 往返，但 `battle-simulator.spec.ts` 尚缺驗證 `fromSnapshot` 後 `damageLog` 保留原有傷害且 `abort()`／結算重現同一組彙整。 | `wave102-t26` 報告 | battle |
| 頭目專屬招式分段：原作 69 處 `shake()` 中有 46 處沒有對應的觸發點，因為新版缺少這些頭目招式分段（例如 Kraken 渦流與十字水浪、Golden Thief Bug 金殼爆發與金幣棋盤、Wooden Golem 地震與倒木、Bacsojin 湖面攻擊、Goblin Leader 鉤爪與捕網、Moonlight 鐘罩、Evil Snake Lord 召喚儀式）。完整清單、所在函式與參數見 `docs/boss/shake-calls.md`。逐一比對頭目 PLAN 後，照原作補上招式與震動。 | `wave105-t28` 報告 | battle、boss |
