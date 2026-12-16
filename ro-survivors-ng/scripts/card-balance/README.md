# 卡片數值平衡探針

不修改任何既有檔案的模擬工具，與局內卡池實作分開。

- `harness.mjs`：沿用 simulate-expedition 的合成角色（可選全套防具），自帶戰鬥迴圈。
  每次選卡後注入預算：`dmg`（全技能傷害加成）、`cd`（冷卻）、`dr`（承傷折減，乘法，上限 60%）。
  `onPick(sim, card, n)` 可接上真實卡片資料。
- `probe.mjs`：`node scripts/card-balance/probe.mjs job=knight dmg=0.08 dr=0.015 n=12 diff=normal`

預設情境：Base Lv.40、T2 武器與四件防具、普隆德拉站樁、普通難度。勝利＝撐到結算且擊敗首領。
