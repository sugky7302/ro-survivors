# 局內道具（`run-items`）

## 1. 目標

定義局內藥水、靈藥、祝福與料理的資料與增益曲線。

## 2. 範圍

- **包含**：`potion`／`elixir`／`blessing` 三類 run item、增益曲線、RO 藥水與六屬料理。
- **不包含**：裝備／卡片資料、天賦強化、塔內強化（`endless-tower`）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 三類 run item：`potion`/`elixir`/`blessing` | `build/soul_linker-JI7_ZzFw.js`：`mt({id:"p_area",slot:"potion",name:"Poción de área"...})`、`slot:"elixir"`、`slot:"blessing"` |
| 32 張局內道具圖示，前綴 `b_`/`e_`/`p_` | `assets/runitems/`：`b_area`、`b_cast`、`b_cd`、`b_dmg`、`b_double`、`b_lifesteal`、`b_plenty`、`b_reach`、`b_regen`、`b_wisdom`、`e_*`、`p_*` |
| 增益曲線欄位 | `build/soul_linker-JI7_ZzFw.js`：`curve:"damageMult"`、`curve:"reach"`、`curve:"cast"`、`curve:"area"` |
| 圖示以 `runitems/{id}.png` 載入 | `build/main-B5fPZH1M.js`：`assets/runitems/${id}.png` |
| RO 藥水 | `build/soul_linker-JI7_ZzFw.js`：`"Red Potion"`、`"Orange Potion"`、`"Yellow Potion"`、`"White Potion"`、`"Blue Potion"`、`"Green Potion"`、`"Speed Potion"`、`"Berserk Potion"`、`"Miracle Tonic"`、`"Yggdrasil Berry"`、`"Mastela Fruit"`、`"Royal Jelly"` |
| 六屬料理 | `build/soul_linker-JI7_ZzFw.js`：`"Plato de STR/AGI/VIT/INT/DEX/LUK"` |
| 局內道具列（HUD） | `index.html`：`#runitems`、`run-slot`（`t28` #11） |
| 局內道具存於快照 | `ro-survivors.run.v1.<charId>.runItems:[[id,{vals}]]`（`t28` §3.2 A） |

## 4. FSD 結構

沿用 `my-ro-survivors` 慣例：局內道具定義與數值在 `pages/expedition/model/combat`。

src/pages/expedition/model/combat/
├── run-item-definitions.data.ts  # 三類 run item、名稱、曲線、圖示
├── run-item-values.ts            # 曲線數值計算
└── buff-handlers.ts              # 增益套用

- **公開 API**：`runItemDefinition(id)`、`runItemValues(id, rank)`（經 `combat/index.ts`）。

## 5. 資料模型

```ts
type RunItemSlot = 'potion' | 'elixir' | 'blessing';
type CurveId = 'area' | 'cast' | 'cd' | 'damageMult' | 'double' | 'lifesteal'
  | 'plenty' | 'reach' | 'regen' | 'wisdom' | 'speed' | 'pickup' | 'discovery'
  | 'greed' | 'crit' | 'critDmg' | 'dodge' | 'dot' | 'hp' | 'armor' | 'surprise';

interface RunItem {
  id: string;
  slot: RunItemSlot;
  name: string;
  icon: string;
  curve: CurveId;
  range: number;
}

interface RunItemState {
  id: string;
  rank: number;
  values: Record<string, number>;
}
```

對應 localStorage：`ro-survivors.run.v1.<charId>.runItems`。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `src/pages/expedition/model/combat/run-item-definitions.data.ts`、`run-item-values.ts`、`buff-handlers.ts` |
| 已完成 | 三類局內道具定義、曲線數值、增益套用（combat-buffs-behavior.test.mjs） |
| 與原作的差異 | 原作 32 張圖示分 `b_`/`e_`/`p_`；my-ro-survivors 的圖示數量與分類需以原作 `assets/runitems/` 校正 |
| 後端依賴 | 無 |
| 可參考的部分 | 可移植 `run-item-definitions.data.ts`、`run-item-values.ts` 與 `buff-handlers.ts`；移植時以原作 `runitems/*.png` 校正圖示與三類前綴 |

## 6. 相依

- **依賴**：`assets`（圖示）、`skills`（曲線套用）。
- **被依賴**：`loot`（掉落）、`level-up-picker`（三選一）、`battle-hud`（顯示）、`endless-tower`（塔內強化圖示）。

## 7. 遷移步驟

1. 以 Angular CLI 建立新專案。
2. 建立 `src/pages/expedition/model/combat/` 目錄。
3. 參考 `my-ro-survivors` 的 `run-item-definitions.data.ts` 與 `run-item-values.ts`，移植三類 run item 定義與曲線。
4. 以原作 `runitems/*.png` 校正圖示與三類前綴。
5. 接 `battle`：拾取後套用增益。
6. 接 `level-up-picker` 與 `loot` 的取得途徑。

## 8. 驗收條件

- [ ] 三類 run item 可在局內取得並顯示於 HUD。
- [ ] 增益曲線（+area、-cd、+dmg 等）正確套用。
- [ ] 藥水／料理／祝福的效果可疊加並寫入快照。

## 9. 未解問題

- 各曲線的數值範圍與疊加上限未還原。
- 藥水與靈藥的具體數值（如回血 50 HP）僅部分確認。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-07 | 增加五種擴充料理及消耗品，放入既有寶箱槽位。 | 加上麻糬、敏捷卷軸、萬能藥膳、龍息燉鍋及天地樹果釀。 | [45ad7c1](https://github.com/sugky7302/ro-survivors/commit/45ad7c18ba9535ca35665dc22a64624a1021a962) | 已完成（E4） |
| 2026-12-08 | 暫停和結算視窗移除局內道具區塊。 | 原作含局內道具。新版在戰鬥 HUD 保留局內道具列。 | [c3d99e0](https://github.com/sugky7302/ro-survivors/commit/c3d99e0c4905eea5fcea51357ca092396fff0ae3) | 已完成 |
| 2026-12-08 | 升級及寶箱選單淡入，標題放大，卡片逐張放大並旋轉。動畫結束才接受選卡。 | 原作無進場動畫。減少動態效果時只淡入 150 毫秒。 | [bfab471](https://github.com/sugky7302/ro-survivors/commit/bfab4716aa3825a6ba8f322ce490855a82dc6791) | 已完成 |
| 2026-12-08 | 讓局內道具、增益及寶箱卡提供說明。顯示名稱、品質、類型、數值、時間、層數和冷卻。 | 新版共用藍白提示。支援滑鼠、鍵盤及觸控，提示限制在視窗內。 | [3ddd4ec](https://github.com/sugky7302/ro-survivors/commit/3ddd4ec847286eea0fc90d34d3b1766f6edc3fba) | 已完成 |
| 2026-12-08 | 寶箱道具擲值及料理、祝福、神器的各項效果使用整數。畫面加總已套用的加成。 | 原作可疊加小數。每件道具逐次取至固定值或百分點，吸血祝福至少提供 1%。 | [5ca35f5](https://github.com/sugky7302/ro-survivors/commit/5ca35f5f15cc088f3f00183792638e8b51206403) | 已完成（第 220 批） |
| 2026-12-08 | 翻譯百科、寶箱卡與戰鬥提示的神器和局內道具效果。 | 新版以共用語言 key 組合效果，不依賴數值變動後的西班牙文句型。 | [a775742](https://github.com/sugky7302/ro-survivors/commit/a7757422357c2c5d2902e376586adad76e08899b) | 已完成 |
| 2026-12-08 | 讓神器與局內道具選卡和說明共用效果列。 | 原作以文字和前後箭頭顯示。新版逐項顯示名稱與數值，升級時才列目前值。 | [71c1a87](https://github.com/sugky7302/ro-survivors/commit/71c1a871c81151e94f0356c321a988ca3f47295b) | 已完成 |
| 2026-12-09 | 原生及擴充局內道具改用 JSON。 | 新版沿用舊出現槽位、效果與名稱。 | 待提交 | 已交件（D6、第 256 批） |
| 2026-12-09 | HUD 的技能神祇提示列出特殊效果。 | 使用神祇槽位已存層數產生說明。提示最寬 360 px，並依可視視窗縮小及換行。層數、冷卻及局內類別仍沿用同一個道具提示。 | 待提交 | 已交件（第 292 批） |
| 2026-12-09 | 使用者採用五階傷害藥水倍率 10／15／20／25／30%。優良由 24% 降到 15%。 | 新局的寶箱與百科共用各品質數值。保留舊續玩、舊重播及已取得藥水的倍率。 | 待提交 | 已實作。 |
