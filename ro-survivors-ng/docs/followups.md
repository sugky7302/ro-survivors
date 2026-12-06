# 待補項目

整合與驗收時要完成的項目。完成後刪除該列。

| 項目 | 來源 | 負責 |
|---|---|---|
| 技能數值：原作正式戰鬥的技能 `level` 永遠是 1，升級卡只增加 `rank`。新版 `slot.level` 等於原作的 `rank`。所有 cfg 數值要用 1 級值，只有連擊（`burst`）使用 rank。`skillLevelValue()`（`0fb2ffb`）的 1 級值用來核對 `ACTIVE_SKILL_SPECS`。 | `scripts/extract-skill-levels.mjs` | battle |
| Wiki 補完：覆蓋率腳本顯示原作百科還有 257 段文字未移植（表格、計算機、提示框）。廣場章也要加回 Armero。 | `scripts/wiki-coverage.py` | wiki |
| 神祇技能進化：原作 `runItems.deityLevel(<skill>)` 的技能專屬效果（例如 Arrow Shower 的 Galerna 回音）在新版沒有實作。 | `soul_linker` 各技能的 `onVolley`、`onEnd` | battle |
