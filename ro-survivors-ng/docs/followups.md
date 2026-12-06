# 待補項目

整合與驗收時要完成的項目。完成後刪除該列。

| 項目 | 來源 | 負責 |
|---|---|---|
| Wiki 補完：覆蓋率腳本顯示原作百科還有 257 段文字未移植（表格、計算機、提示框）。廣場章也要加回 Armero。 | `scripts/wiki-coverage.py` | wiki |
| 神祇技能進化：原作 `runItems.deityLevel(<skill>)` 的技能專屬效果（例如 Arrow Shower 的 Galerna 回音）在新版沒有實作。 | `soul_linker` 各技能的 `onVolley`、`onEnd` | battle |
| 共享階級：原作 `sharedUpgrades()` 在冷系群組（`allColdBolt`）與 Conduit 時，把其他技能的 `rank-1` 加進連擊階級與加成。新版只用單一槽位。 | `main` `sharedUpgrades`、`sharedFrom` | battle |
| Counter Kick：原作由 `nk.onPlayerHit` 在受擊時反擊，新版自動施放。 | `soul_linker` `onPlayerHit` | battle |
