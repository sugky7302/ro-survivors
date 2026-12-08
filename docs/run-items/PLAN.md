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

| 日期 | 需求 | 和原作差異 | 狀態 |
| --- | --- | --- | --- |
| 2026-12-08 | 寶箱道具擲值及料理、祝福、神器的各項效果使用整數。畫面加總已套用的加成。 | 原作可疊加小數。每件道具逐次取至固定值或百分點，吸血祝福至少提供 1%。 | 已完成（第 220 批） |
