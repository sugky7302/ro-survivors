# 待補項目

整合與驗收時要完成的項目。完成後刪除該列。

| 項目 | 來源 | 負責 |
|---|---|---|
| 戰鬥沒有使用技能的等級數值：傷害只用 1 級的 `dmgBase`，範圍、數量、半徑等也不隨等級成長。每級數值已在 `@entities/skill` 的 `skillLevelValue()`（由原作產生，`0fb2ffb`），skill-executor 要改用它。 | `scripts/extract-skill-levels.mjs` | battle |
| Wiki 補完：覆蓋率腳本顯示原作百科還有 265 段文字未移植（表格、計算機、提示框）。廣場章也要加回 Armero。 | `scratchpad/tools/wiki-coverage.py` | wiki |
