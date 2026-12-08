# 升級三選一（`level-up-picker`）

## 1. 目標

在升級／寶箱時提供三選一獎勵選擇，支援 Reroll、Banish、Focus 與累積升級。

## 2. 範圍

- **包含**：三選一覆蓋層、Reroll deck/card、Banish、Focus、累積／立即升級、寶箱選卡。
- **不包含**：升級曲線（`skills`）、卡片資料（`cards`）、Deity 變更（`endless-tower`）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 升級彈出選擇 | `build/soul_linker-JI7_ZzFw.js`：`"¡Level Up!":"Level Up!"`、`"Elige una habilidad":"Choose a skill"`、`"Elige una carta (1–{n})"`、`"Elige una pieza · −{cost} zeny"`、`"Mejora una habilidad":"Upgrade a skill"` |
| 三選一覆蓋層 DOM（`pk-`） | `index.html` / CSS：`#picker`、`#pk-aura`、`#pk-cards`、`#pk-hint`、`#pk-timer`、`pk-card`、`pk-flip`、`pk-swap`（`t28` #12） |
| 倒數計時 | `build/soul_linker-JI7_ZzFw.js`：`"Tiempo para elegir carta":"Time to pick a card"`、`"{n} s para elegir carta"`、`"Eligiendo carta":"Picking a card"` |
| Reroll deck：全部換新 | `build/soul_linker-JI7_ZzFw.js`：`"Reroll deck":"Reroll deck"`、`"Cambia todas las cartas por otras nuevas."` |
| Reroll card：同技能換升級 | `build/soul_linker-JI7_ZzFw.js`：`"Reroll card: la misma habilidad con otra mejora."` |
| Banish：本局不再出現 | `build/soul_linker-JI7_ZzFw.js`：`"Banish: esta habilidad no volverá a salir en la partida."` |
| Focus：本局優先出現 | `build/soul_linker-JI7_ZzFw.js`：`"Focus: esta habilidad saldrá con prioridad el resto de la partida."` |
| 累積升級／立即 | `build/soul_linker-JI7_ZzFw.js`：`Subidas:"Level-ups",Acumular:"Save up",Al momento:"Instant"` |
| 滿槽限制 | `build/soul_linker-JI7_ZzFw.js`：`"Huecos llenos: ya solo puedes mejorar estas."`、`#lu-sockets` |

## 4. FSD 結構

沿用 `my-ro-survivors` 慣例：選卡邏輯與 UI 都留在 `pages/expedition`（僅單頁使用，不建空 feature）。

src/pages/expedition/model/combat/
├── upgrade-system.ts           # generateCombatChoices、applyCombatChoice
├── upgrade-definitions.data.ts # 升級定義
└── chest-system.ts             # openCombatChest（寶箱選卡）

src/pages/expedition/ui/
└── game.component.ts           # changeChoice('reroll'|'reroll-card'|'banish'|'focus')、升級佇列

- **公開 API**：`generateCombatChoices(...)`、`applyCombatChoice(...)`、`openBattleUpgrades(...)`。

## 5. 資料模型

```ts
type PickOption =
  | { kind: 'skill'; id: string; upgrade: string }
  | { kind: 'card'; id: string }
  | { kind: 'gear'; id: string; cost: number };

interface PickerState {
  options: PickOption[];
  locked: boolean;
  remainingSec: number;
  pendingUpgrades: number;
}

interface PickPolicy {
  banish: string[];
  focus: string[];
  rerollsUsed: number;
}
```

對應 localStorage：`ro-survivors.run.v1.<charId>`（`weapons`、`passives`、`passiveRank`、`slots`）。

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | `src/pages/expedition/model/combat/upgrade-system.ts`、`upgrade-definitions.data.ts`、`chest-system.ts`；`src/pages/expedition/ui/game.component.ts`（`changeChoice`、升級佇列、`deferPendingUpgrades`） |
| 已完成 | 三選一生成與套用、`reroll`/`reroll-card`/`banish`/`focus` 四種操作、寶箱選卡、升級佇列（Esc 延後、U 開啟） |
| 與原作的差異 | 原作有 WebGL 靈氣背景（`#pk-aura`）與卡片翻轉動畫；my-ro-survivors 以 Angular 覆蓋層呈現，動畫層級不同 |
| 後端依賴 | 多人選卡經 `server` 結算——單機版只用本機 |
| 可參考的部分 | 可移植 `upgrade-system.ts`（`generateCombatChoices`、`applyCombatChoice`）、`upgrade-definitions.data.ts`、`chest-system.ts` 與 `game.component.ts` 的 `changeChoice`（reroll/reroll-card/banish/focus）與升級佇列；移植時補卡片翻轉動畫（倒數計時只用於組隊，不移植） |

## 6. 相依

- **依賴**：`skills`、`cards`、`run-items`、`engine`（靈氣背景）。
- **被依賴**：`battle`、`endless-tower`、`loot`（寶箱選卡）。

## 7. 遷移步驟

1. 以 Angular CLI 建立新專案。
2. 建立 `src/pages/expedition/model/combat/` 目錄。
3. 參考 `my-ro-survivors` 的 `upgrade-system.ts` 與 `chest-system.ts`，移植選卡生成／套用與寶箱選卡。
4. 在 `game.component` 移植四種 changeChoice 操作。
5. 不實作倒數計時。原作只在組隊模式設定選卡期限，單人版不適用（見第 8 節）。
6. 接 `battle` 與 `endless-tower` 的選卡入口。

## 8. 驗收條件

- [ ] 升級時彈出三選一，選中後正確套用技能／卡片／裝備。
- [ ] Reroll deck／card、Banish、Focus 依規則生效。
- [ ] 累積升級可暫存並稍後逐個選。
- [x] 倒數結束自動處理：不適用。原作的 `RC()` 只在 `a.coop` 為真時設定 `pickDeadline`，單人模式回傳 `undefined`，選卡畫面沒有倒數（`main-B5fPZH1M.js` @185030）。

## 9. 未解問題

- 三選一的機率權重與稀有度分佈未還原。
- 超時後是隨機選還是捨棄未確認。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 狀態 |
| --- | --- | --- | --- |
| 2026-12-08 | 消除升級選單的元件樣式預算警告。在三種指定尺寸保留原有進場動畫與動畫結束後的畫面。 | Angular 版依 8 kB 元件樣式預算精簡 CSS。選單外觀和進場時序沿用現行版本。 | 已落實（第 219 批） |
| 2026-12-08 | 升級卡擲出整數固定值與整數百分點。卡片顯示實際套用的加成與目前值。 | 原作擲值與卡面可有小數。沿用五個傷害級距 +10／+20／+30／+45／+60%，並以每兩級 +1% HP 表示既有生命成長。 | 已完成（第 220 批） |
