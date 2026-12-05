# 連擊與計分（`combo`）

## 1. 目標

追蹤擊殺連擊、連擊分數與最佳連擊，供 HUD 顯示與結算。

## 2. 範圍

- **包含**：連擊計數、連擊中斷規則、分數、最佳連擊／最佳分數記錄、塔模式連擊條。
- **不包含**：無盡塔樓層配額（`endless-tower`）、DPS 統計（`dps-meter`）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 連擊計數顯示 | `build/soul_linker-JI7_ZzFw.js`：`"Combo {n}":"Combo {n}"` |
| 最佳連擊記錄 | `build/soul_linker-JI7_ZzFw.js`：`"Mejor combo":"Best combo"` |
| 分數與最佳分數 | `build/soul_linker-JI7_ZzFw.js`：`"Puntuación":"Score"`、`"Mejor puntuación":"Best score"` |
| 塔模式連擊條（`ec-*`） | `index.html` / CSS：`#endless-combo`、`ec-burst`、`ec-fly`、`ec-pop`（`t28` #14） |
| 詛咒影響連擊中斷 | `build/soul_linker-JI7_ZzFw.js`：`"El combo se rompe {v} antes":"The combo breaks {v} sooner"` |
| 塔模式描述：連擊與樓層 | `build/soul_linker-JI7_ZzFw.js`：`"Mata sin parar, encadena combos y sube piso a piso..."` |

## 4. FSD 結構

沿用 `my-ro-survivors` 慣例：塔連擊公式在 `entities/tower`（被塔頁面、Wiki 與後端共用），局內連擊狀態在 `pages/expedition`。

src/entities/tower/model/
├── floors.ts              # towerComboMultiplier、towerKillScore、comboSeconds
├── types.ts               # TowerState.combo、bestCombo、comboSeconds
└── run.ts

src/pages/expedition/model/
└── battle-engine.ts       # run.tower.combo 更新與結算

- **公開 API**：`towerComboMultiplier(combo)`、`towerKillScore(kind, floor, combo)`（經 `entities/tower`）。

## 5. 資料模型

```ts
interface ComboConfig {
  breakWindowSec: number;        // 3（塔）或關卡設定
  breakPenalty: number;
}

interface ComboState {
  combo: number;
  bestCombo: number;
  score: number;
  bestScore: number;
  comboSeconds: number;
}
```

對應 localStorage：`ro-survivors.characters.v1[].record`（`bestTime`、`bestLevel`、`bestKills`、`totalKills`、`runs`、`wins`）。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `src/entities/tower/model/floors.ts`（`comboSeconds:3`、`towerComboMultiplier`、`towerKillScore`）、`types.ts`（`combo`、`bestCombo`、`comboSeconds`）、`src/pages/expedition/model/battle-engine.ts`（`run.tower.combo`） |
| 已完成 | 塔連擊倍率（每 20 連 +10%，上限 3 倍）、擊殺分數依樓層與連擊、連擊狀態保存 |
| 與原作的差異 | 原作一般關卡也有 `Combo {n}`／`Mejor combo` 分數；my-ro-survivors 連擊主要綁塔模式，需確認一般關卡連擊計分是否已涵蓋 |
| 後端依賴 | 塔月榜經 `server`——單機版只保留本機最佳紀錄 |
| 可參考的部分 | 可移植 `entities/tower/model/floors.ts`（`comboSeconds:3`、`towerComboMultiplier`、`towerKillScore`）、`types.ts` 與 `battle-engine.ts` 的 `run.tower.combo`；移植時確認一般關卡是否也需連擊計分，若需則把追蹤器抽到 `pages/expedition` 共用 |

## 6. 相依

- **依賴**：`monsters`（擊殺事件）、`engine`（計時）。
- **被依賴**：`battle-hud`、`endless-tower`（連擊條）、`pause-summary`（結算顯示）。

## 7. 遷移步驟

1. 以 Angular CLI 建立新專案。
2. 建立 `src/entities/tower/model/` 目錄。
3. 參考 `my-ro-survivors/src/entities/tower/model/floors.ts`，移植連擊倍率與擊殺分數。
4. 在 `pages/expedition` 移植 `run.tower.combo` 更新。
5. 確認一般關卡連擊計分需求，必要時抽共用追蹤器。
6. 寫入最佳連擊／最佳分數。

## 8. 驗收條件

- [ ] 連續擊殺時連擊數遞增，超時歸零。
- [ ] 最佳連擊與最佳分數被記錄。
- [ ] 塔模式詛咒可提前中斷連擊。

## 9. 未解問題

- 連擊中斷的預設時窗秒數未還原（塔為 3 秒）。
- 一般關卡分數計算公式未確認。
