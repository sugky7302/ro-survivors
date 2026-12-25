# 六維素質配點與衍生屬性（`stats`）

## 1. 目標

提供經典 RO 風格的六維基礎素質（STR、AGI、VIT、INT、DEX、LUK）配點、六角雷達圖視覺化、衍生戰鬥屬性預覽與免費重置，讓玩家自由調整角色定位並即時看見數值變化。

## 2. 範圍

- **包含**：
  - 六維基礎素質定義、範圍（`1`～`99`）、初始點數（`48`）、每級獲得點數與 RO 階梯式點數消耗公式。
  - 裝備、卡片、寶石、天賦、寵物與成就帶來的額外素質加成（`+bonus` 顯示）。
  - 衍生戰鬥屬性計算與顯示：MaxHP、HP 回復、近戰 ATK、遠程 ATK、MATK、Celeridad（冷卻減免）、暴擊率、施法時間、Flee、減傷等（減傷上限 `60%`、Flee 上限 `50%`、最低 HP `30`）。
  - 六角雷達圖（`#cp-radar`）與屬性增減跳動高亮（`▲` / `▼`）。
  - 免費一鍵重置素質（`#cp-stat-reset`）確認流程。
- **不包含**：
  - 創角階段的初始素質配置介面（歸屬 `character-create`，但共用同一套 `entities/character` 點數規則）。
  - 局內 Buff 與局內藥水疊加後的即時屬性視窗（歸屬 `battle-hud`）。

## 3. 原作行為

| 行為 | 證據 |
|---|---|
| 六維素質依序為 `str`、`agi`、`vit`、`int`、`dex`、`luk`，每項最小值為 `1`（`nU`）、最大值為 `99`（`rU`），角色 1 級起始擁有 `48` 點可配點數（`iU`）。 | `build/soul_linker-JI7_ZzFw.js`：`HP=[{id:"str",...},...,{id:"luk",...}]`、`nU=1,rU=99,iU=48`、`yJ()` |
| 每提升 1 點素質消耗 `Math.floor((val - 1) / 10) + 2` 點；Base Lv 總配點為 `48 + Σ(Math.floor(lv / 5) + 3)`（`lv = 1 .. level-1`）。 | `build/soul_linker-JI7_ZzFw.js`：`NP(t)=Math.floor((t-1)/10)+2`、`lU(t)`、`dU(t)`、`cU(t,e)`、`_J(t,e,a)` |
| 各素質效果：STR（近戰 +3 ATK、遠程 +1 ATK）；AGI（+0.67 Celeridad、+0.2% Flee）；VIT（+2% MaxHP、+0.1 HP/s、+2% 藥水回血）；INT（+3 MATK、配點每點 +2% 物理技毒傷）；DEX（減詠唱，100 DEX 單體瞬發／150 DEX 範圍瞬發、+0.1% 雙重施法、遠程 +3 ATK）；LUK（+0.3% 暴擊、+0.1% Flee、+0.05% 雙重施法）。 | `build/soul_linker-JI7_ZzFw.js`：`HP` 陣列中各素質的 `desc` 說明字串 |
| 角色最終衍生屬性（`K5`）彙整基礎素質、裝備、天賦、寵物與成就後，套用硬性上下限：`damageReduction <= 0.6`、`flee <= 0.5`、`maxHp >= 30`。 | `build/main-B5fPZH1M.js`：`function K5(a)`、`Math.min(.6,e.damageReduction)`、`Math.min(.5,e.flee)`、`Math.max(30,Math.round(e.maxHp))` |
| 雷達圖（`AG`）繪製 3 層六邊形網格（100%、66.7%、33.3%），座標軸上限隨角色最高總素質動態調整為 `min(99, max(20, ceil(maxStat / 10) * 10))`。 | `build/main-B5fPZH1M.js`：`function AG(a,e)`、`#cp-radar` |
| 加點或減點時，`#cp-derived` 比對前後衍生數值，有變動的列加上 `hit up`（`▲`）或 `hit down`（`▼`）視覺提示。 | `build/main-B5fPZH1M.js`：`zA(P)`、`Se("cp-derived").innerHTML`、`hit up`/`hit down` |
| 重置素質（`#cp-stat-reset`）不消耗貨幣，僅在已分配點數時彈出確認視窗，確認後將六維還原為全 `1` 並退還全部點數。 | `build/main-B5fPZH1M.js`：`Se("cp-stat-reset").onclick`、`Reiniciar estadísticas`、`t.stats=zi()` |

## 4. FSD 結構

沿用 `my-ro-survivors/` 慣例：素質點數預算與衍生戰鬥屬性純規則放在 `src/entities/character/model/`，角色詳情頁的素質配點介面僅於單頁使用，留在 `src/pages/character-details/ui/`（Wiki 計算機與創角頁直接引用 `entities/character` 公開 API）。

```text
src/entities/character/
├── model/
│   ├── stat-points.ts        # statIncreaseCost / statPointsSpent / statBudgetAtLevel
│   ├── progression.ts        # attributePoints / allocateStat / resetStats / derivedCharacterStats
│   └── combat-stats.ts       # combatStatsFor / combatPower / finalizeCombatStats
└── index.ts

src/pages/character-details/ui/
├── status-tab.component.ts   # 六維加減點、免費重置與衍生屬性列表（▲/▼ 變動提示）
└── stat-radar.component.ts   # 六角雷達圖元件（SVG 或 Canvas）
```

- **公開 API**：由 `src/entities/character/index.ts` 匯出 `CHARACTER_STAT_KEYS`、`statIncreaseCost`、`statPointsSpent`、`statBudgetAtLevel`、`attributePoints`、`allocateStat`、`resetStats`、`derivedCharacterStats`、`combatStatsFor`、`finalizeCombatStats`、`combatPower`。

## 5. 資料模型

對應 `localStorage` key：`ro-survivors.characters.v1` 中角色物件的 `stats` 欄位。

```ts
export type CharacterStat = 'str' | 'agi' | 'vit' | 'int' | 'dex' | 'luk';

export type CharacterStats = Record<CharacterStat, number>;

export interface DerivedCharacterStats {
  maxHp: number;
  regen: number;
  atk: number;
  atkRanged: number;
  matk: number;
  powerMelee: number;
  powerRanged: number;
  powerMagic: number;
  haste: number;
  cooldownReduction: number;
  critChance: number;
  critMult: number;
  doubleChance: number;
  flee: number;
  armor: number;
  damageReduction: number;
  speedMult: number;
  areaMult: number;
  castTimeSingle: number;
  castTimeArea: number;
}
```

## 5.1 與 my-ro-survivors 對照

| 項目 | 內容 |
|---|---|
| 現有位置 | 規則在 `my-ro-survivors/src/entities/character/model/stat-points.ts`、`progression.ts`、`combat-stats.ts`；UI 在 `my-ro-survivors/src/pages/character-details/ui/character-details.component.ts`（含 `#statRadar` Canvas） |
| 已完成 | 已完整實作 RO 階梯配點公式（`statIncreaseCost`/`statBudgetAtLevel`）、六維加減點與重置（`allocateStat`/`resetStats`）、`derivedCharacterStats`/`finalizeCombatStats`（與 `features/read-wiki` 共用）以及雷達圖繪製，通過領域與 Wiki 計算測試。 |
| 與原作的差異 | 1. `my-ro-survivors` 雷達圖使用 `<canvas #statRadar>` 搭配 `AfterViewChecked`，改用純 SVG + Angular signals 更貼合原作 `AG()` 與 zoneless 目標。2. `finalizeCombatStats` 尚未匯入 Build `7e733d390` 新增的 `jewels` 寶石加成。 |
| 後端依賴 | 原有配點與重置動作在線上模式透過 `server/characters/application/character-service.mjs` 驗證與儲存；單機版改直接呼叫 `allocateStat`/`resetStats` 並寫入 `LocalCharacterRepository`。 |
| 可參考的部分 | 可移植 `my-ro-survivors/src/entities/character/model/stat-points.ts`、`progression.ts` 與 `combat-stats.ts` 的 RO 階梯點數預算、加減點、重置與 `finalizeCombatStats` 純函式；移植至新專案時，須補入 `jewels` 寶石加成匯整點、對齊 `K5` 上下限（減傷 60%、Flee 50%、MaxHP ≥ 30），並將雷達圖由 `AfterViewChecked` Canvas 改寫為純 SVG + signals 元件及加入 `▲`/`▼` 變動高亮。 |

## 6. 相依

- **依賴**：`ui-kit`、`i18n`、`storage`、`jobs`、`equipment`、`talents`、`pets`、`achievements`、`jeweler`。
- **被依賴**：`character-panel`、`character-create`、`battle`、`battle-hud`、`wiki`。

## 7. 遷移步驟

1. 在新專案建立 `src/entities/character/model/stat-points.ts`、`progression.ts` 與 `combat-stats.ts`，參考並移植 `my-ro-survivors` 的配點與衍生屬性純函式，補入寶石加成匯整並以單元測試核對 `K5`/`zA` 上下限。
2. 在新專案建立純 SVG 訊號驅動的 `src/pages/character-details/ui/stat-radar.component.ts`，依最高總素質動態調整軸線上限（`20..99`）。
3. 在新專案建立 `src/pages/character-details/ui/status-tab.component.ts`，呈現六維配點、裝備額外加成（`+bonus`）、衍生屬性變動提示（`▲`/`▼`）與免費重置確認對話框。
4. 驗證 `character-create` 與 `read-wiki` 計算機共用同一套 `entities/character` 公開 API 且寫入 `ro-survivors.characters.v1` 格式正確。

## 8. 驗收條件

- [ ] Lv 1 角色起始擁有 48 點素質點，六維初始值皆為 1。
- [ ] 點數消耗與等級總點數完全符合 `floor((v-1)/10)+2` 與 `48 + Σ(floor(a/5)+3)`。
- [ ] 當點數不足或數值達 99 時 `+` 按鈕停用；當數值為 1 時 `-` 按鈕停用。
- [ ] 增減素質後雷達圖比例即時更新，受影響的衍生屬性顯示 `▲` 或 `▼` 變動標記。
- [ ] 減傷不超過 `60%`、Flee 不超過 `50%`、MaxHP 不低於 `30`。
- [ ] 重置素質後六維還原為全 1 且退回全額點數，結果寫入 `ro-survivors.characters.v1`。

## 9. 未解問題

- `+`/`-` 按鈕在原作是否支援長按連發或 Shift 一次加減 5/10 點，須確認 `main-B5fPZH1M.js` 的事件綁定。
- 確認 `my-ro-survivors/src/entities/character/model/combat-stats.ts` 的 `haste` 轉冷卻與 `dex` 轉詠唱係數與 2026-12-02 build 是否完全一致。

## 10. 使用者決定與偏離原作

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 素質未達 99 時顯示下一點花費。點數不足仍能看出限制原因。 | 修正新版提前顯示「最大」的問題。保留原作上限與花費。 | [6ea448f](https://github.com/sugky7302/ro-survivors/commit/6ea448fefe3ac8ec9e7e6c8da58e665b1ecdaf66) | 已完成 |
| 2026-12-08 | 有未分配點數時，在 Base EXP 和 Job EXP 條後固定顯示。切換分頁也能看見。 | 原作依目前分頁顯示部分提示。新版標頭跨分頁顯示非零點數。 | [5990db4](https://github.com/sugky7302/ro-survivors/commit/5990db459b0201c2709570ab468200fe49bc4746) | 已完成 |
| 2026-12-08 | 戰鬥左上 HP／EXP 下提供角色資訊按鈕和 C 鍵。各屬性分列來源與總計，總計等於戰鬥實際值。 | 新增 `pages/battle/model/battle-stat-breakdown.ts`：同一支 `computeBattleStats()` 分三次重跑（角色自帶／加裝備／全開）取得分項，總計取戰鬥實際值，三欄相加必定等於總計；整數百分比，進位差額補在局內欄。 | [54a3919](https://github.com/sugky7302/ro-survivors/commit/54a3919ee2d436034d1f9f570c727ffa18973330) | 已完成 |
| 2026-12-08 | 「目前」加成、技能提示、角色與裝備的加成顯示整數。秒數可保留最多兩位小數。 | 原作部分欄位使用小數。新版純顯示取整，等級生命成長以每兩級 +1% 表示。 | [5ca35f5](https://github.com/sugky7302/ro-survivors/commit/5ca35f5f15cc088f3f00183792638e8b51206403) | 已完成（第 220 批） |
| 2026-12-25 | 依核准的 [Figma「審核稿 v2」](https://www.figma.com/design/bJrul1OEyMckyaCaoJzo2o) 重排狀態分頁。雷達圖在上、素質點在下。手機版先顯示素質點。觸控長按 + 或 − 一次調整 10 點。 | 標題列、八個分頁與頁尾使用角色視窗的共用元件，狀態分頁只提供內容。原本兩區共 27 項能力值，移除 3 項重複後分成攻擊、生存、節奏、收益四組。加減點後，24 項都會標示變化方向。 | `feature/character-status-tab-redesign` | 已實作 |
