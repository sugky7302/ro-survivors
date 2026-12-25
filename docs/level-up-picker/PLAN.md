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

| 日期 | 需求 | 和原作差異 | 實作 commit | 狀態 |
| --- | --- | --- | --- | --- |
| 2026-12-08 | 矮視窗完整顯示三張升級卡，保留桌面與手機版面。 | 依原作只套用一次介面縮放。 | [04cff30](https://github.com/sugky7302/ro-survivors/commit/04cff30588a864832b183e76b64367f119b27759) | 已完成 |
| 2026-12-08 | 升級時看得到背景戰鬥。遮罩保持半透明。 | 新版將遮罩降至約 45% 不透明度。 | [e95f739](https://github.com/sugky7302/ro-survivors/commit/e95f739ebd7a36a29e5e8eeba16ce51fb74cc918) | 已完成 |
| 2026-12-08 | 升級卡點選或用數字鍵選取時播放統一的 UI 點擊聲。 | 新增選卡時的短促 tick。 | [e95f739](https://github.com/sugky7302/ro-survivors/commit/e95f739ebd7a36a29e5e8eeba16ce51fb74cc918)、[893e07e](https://github.com/sugky7302/ro-survivors/commit/893e07ee66d3ed5f1a3ec594e6656f54fd3246e9) | 已完成 |
| 2026-12-08 | 升級卡第一行顯示本次增加量，第二行以灰字顯示「目前」。零值也顯示。新學技能省略目前值。 | 原作使用舊值到新值的箭頭。新版分兩行。 | [e95f739](https://github.com/sugky7302/ro-survivors/commit/e95f739ebd7a36a29e5e8eeba16ce51fb74cc918)、[9c526d3](https://github.com/sugky7302/ro-survivors/commit/9c526d3d7f74d5e50ae9632c687d4189bd1d0ede) | 已完成 |
| 2026-12-08 | 使用指定的初版八階品質色票，統一掉落光柱、選卡外框、標籤與提示名稱。 | 依序採粗糙 #9D9D9D、普通 #FFFFFF、優秀 #1EFF00、稀有 #0070DD、史詩 #A335EE、傳說 #FF8000、神兵 #E6CC80、傳家寶 #00CCFF。淺底維持文字對比。 | [8722be0](https://github.com/sugky7302/ro-survivors/commit/8722be08358145fe86dd59ff8227723811a736d4)、[be8b17b](https://github.com/sugky7302/ro-survivors/commit/be8b17b4ca3714e8bc267933fb2c4632055d2c5c) | 已由雙色票取代 |
| 2026-12-08 | 技能說明列出目標數、發數、穿透、範圍和持續時間。包含本局累積的強化。 | 在共用技能說明補各技能適用的數值。 | [51b97ae](https://github.com/sugky7302/ro-survivors/commit/51b97aee5c4b95ce8d53a9cec4a07a94f1568827) | 已完成 |
| 2026-12-08 | 升級及寶箱選單淡入，標題放大，卡片逐張放大並旋轉。動畫結束才接受選卡。 | 原作無進場動畫。減少動態效果時只淡入 150 毫秒。 | [bfab471](https://github.com/sugky7302/ro-survivors/commit/bfab4716aa3825a6ba8f322ce490855a82dc6791) | 已完成 |
| 2026-12-08 | 技能傷害卡依品質加成 +10／+20／+30／+45／+60%。 | 原作依品質為 +20／+25／+30／+40／+60%。 | [aeca6c3](https://github.com/sugky7302/ro-survivors/commit/aeca6c3330c3428e697527d458cc9289274dba22) | 已完成 |
| 2026-12-08 | 消除升級選單的元件樣式預算警告。在三種指定尺寸保留原有進場動畫與動畫結束後的畫面。 | Angular 版依 8 kB 元件樣式預算精簡 CSS。選單外觀和進場時序沿用現行版本。 | [125f5b2](https://github.com/sugky7302/ro-survivors/commit/125f5b2bfed32247acd02e1a61d463d28c9aa906) | 已完成（第 219 批） |
| 2026-12-08 | 升級卡擲出整數固定值與整數百分點。卡片顯示實際套用的加成與目前值。 | 原作擲值與卡面可有小數。沿用五個傷害級距 +10／+20／+30／+45／+60%，並以每兩級 +1% HP 表示既有生命成長。 | [5ca35f5](https://github.com/sugky7302/ro-survivors/commit/5ca35f5f15cc088f3f00183792638e8b51206403) | 已完成（第 220 批） |
| 2026-12-08 | 遷移戰鬥 HUD、升級選單、暫停、結算、公告、提示及聊天紀錄。 | 使用領域語言 key，五語系顯示沿用原值。靜態資料與舊快照的既有名稱在顯示時轉為 key。 | 第 243 批補丁 | 已交件（K5） |
| 2026-12-08 | 火箭術、冰箭術、雷擊術每強化一級，每個目標增加一發，且可抽到傷害卡。更新五語系說明。 | 原作每四級增加一發，並從三種箭術排除傷害卡。新版逐級增發，沿用現有五階傷害級距。 | [7fb1de2](https://github.com/sugky7302/ro-survivors/commit/7fb1de2ca6d20c08e931da8a004be208cb42e48f) | 已完成 |
| 2026-12-08 | 依淺底與深底使用兩套品質色票。邊框取階級色 30%，標籤底色取 12%。 | 原作直接用實色邊框。新版淺色面板採 #f0f3fa，深色面板、掉落揭示與 3D 光柱採 #151c2d。 | [be8b17b](https://github.com/sugky7302/ro-survivors/commit/be8b17b4ca3714e8bc267933fb2c4632055d2c5c) | 已完成 |
| 2026-12-08 | 品質標籤壓在卡片邊緣時仍要清楚。 | 在標籤底混入面板色，避免深色場景降低文字對比。 | [be8b17b](https://github.com/sugky7302/ro-survivors/commit/be8b17b4ca3714e8bc267933fb2c4632055d2c5c) | 已完成 |
| 2026-12-08 | 升級卡與寶箱卡的優良至傳家寶品質使用可辨識的雲霧光暈。減少動態效果時保留靜態光暈。 | 原作的雲霧由滑過、聚焦或選卡觸發。新版讓指定品質平時也顯示深色品質色票的光暈，並在滑過或聚焦時加強。 | [a8799f4](https://github.com/sugky7302/ro-survivors/commit/a8799f46f387924a46e0182ca1e50a1e0af49772) | 已完成 |
| 2026-12-08 | 將技能、被動、神器及局內道具的升級效果統一為每項一列。左側名稱，右側增加量，下方灰字顯示目前值。 | 原作會合併效果或用前後箭頭。新版以分列方式顯示。首次取得只顯示取得值，新技能保留原有說明。 | [71c1a87](https://github.com/sugky7302/ro-survivors/commit/71c1a871c81151e94f0356c321a988ca3f47295b) | 已完成 |
| 2026-12-09 | 選擇神祇時，顯示每項技能的加成與特殊效果。 | 普攻及已學主動技能可奉獻。卡面與提示共用效果列。神祇卡使用紫色品質樣式。 | 待提交 | 已實作（第 249 批） |
| 2026-12-09 | 改善升級選單與寶箱選單進場卡頓。 | 新版保留縮放、旋轉、淡入與減少動態效果設定。卡片就位後才顯示雲霧光暈。 | 第 250 批補丁 | 已交件 |
| 2026-12-09 | 第一次開啟升級選單時消除長影格：開局閒置時預先建立一次全透明選單副本，暖身縮放版面與素材解碼。 | 原作無此預熱。選單進場動畫時序與樣式維持不變。 | 待提交 | 已交件（第 267 批） |
| 2026-12-09 | 兩個官方主動技能開放局內強化。 | 火之獵殺使用傷害、範圍與冷卻卡。地屬性附加使用持續時間與冷卻卡。 | 待提交 | 第 283 批 |
| 2026-12-09 | 升級卡效果以「屬性 +K（原值 → 新值）」逐行置中顯示，括號使用灰色小字。 | 使用本局戰鬥規則預算選卡結果。一般數值為整數，秒數保留一位小數。新學主動技能直接列出初始計數。全域傷害與移速加成以 0% 為基準。單一技能傷害以 100% 為基準。 | 第 287 批補丁 | 已實作 |
| 2026-12-09 | 效果列空間不足時，屬性與加成成組顯示，前後值移至下一行。修正短劍加成和前後值不一致。 | 共用效果列依可用空間移動灰色括號。射程預覽以實際鎖定距離換算倍率，短劍 +15% 顯示 100% → 115%。 | 待提交 | 已實作（第 320 批） |
| 2026-12-09 | 乘算加成顯示前後值取整後的差值，加算效果維持原有顯示。 | 以選卡預覽的顯示精度換算有效差值。短劍史詩傷害的 112% → 162% 顯示 +50%。冷卻與持續時間以一位小數的秒差比較。 | 待提交 | 已實作（第 325 批） |
| 2026-12-09 | 神祇卡與 HUD 共用特殊效果文字。 | 卡面及提示使用同一份技能說明。只有在缺少效果文字及數值列時顯示一般提示。 | 待提交 | 已交件（第 292 批） |
| 2026-12-09 | 加強升級卡的品質辨識。 | 參考原作將品質徽章靠在卡片上緣，使用共用品質色的外框、標題色帶與 12% 底色及 30% 邊框的徽章。保留雲霧光暈與鍵盤焦點外框。 | 待提交 | 第 308 批 |
| 2026-12-09 | 升級卡技能名稱移除底色、邊線與圓角，還原卡片寬度及間距。 | 名稱使用純文字，沿用改寫版的品質色。卡片外盒和內容寬度回到第 308 批之前。保留新版品質徽章、品質外框、雲霧光暈與鍵盤焦點。 | 待提交 | 已實作（第 329 批） |
| 2026-12-09 | 寶箱選單按「重抽」會出現技能卡。 | 原作寶箱只有 `rerollChest`（整手，避開目前這手）與 `rerollChestCard`（同格再擲一次）兩種重抽，且沒有「放逐強化」。新版單卡重抽與放逐強化誤用了升級選單的技能池。改為寶箱一律從寶箱池重抽、同格換卡、抽不到新結果不扣次數；升級選單維持原行為。舊續玩與舊重播以 `chestRerollRules` 旗標沿用原結果。 | 待提交 | 已交件（第 330 批） |
| 2026-12-09 | 大量怪物時減少升級卡進場卡頓。 | 卡片縮放、旋轉和淡入由合成層處理。進場期間降低暫停背景的更新頻率，隨後恢復選卡時的背景頻率。保留光暈、減少動態效果與操作時序。 | 待提交 | 第 332 批 |
| 2026-12-09 | 所有升級卡的括號只顯示局內卡片累計。保留各卡的單位。目標數與發數暫採帶正號的格式。 | 卡面以卡片面額及原始累計取代戰鬥預覽的前後倍率。冰箭術優秀傷害卡可顯示 +15%（+60% → +75%）。遞減區以灰字補充實際生效的傷害卡加成。 | `10e0b845` | 計數格式由第 351 批定案 |
| 2026-12-09 | 採用方案 B。目標數、投射物數等整數計數的括號只顯示數字，括號外保留 +K。 | 新版以「目標數 +1（0 → 1）」顯示本局卡片累計。 | 待提交 | 已實作（第 351 批） |
| 2026-12-10 | 重抽及其他單卡按鈕放在卡片外，次數徽章位置一致。 | 操作列跟隨所屬卡片，按鈕可在操作列內換行。 | 待提交 | 已實作（第 364 批） |
| 2026-12-10 | 升級與寶箱選單的卡片寬度和斷點依原作。 | 桌面 1～4 張的單張寬度上限為 210 CSS px。5 張以上為 190 CSS px。窄視窗依原作斷點調整內距、圖示和字級。 | 待提交 | 已實作（第 367 批） |
| 2026-12-10 | 升級卡與寶箱卡隨文字長高。 | 桌面 1～4 張最低 300 CSS px，5 張以上最低 250 CSS px。橫排同列卡片依最高內容伸展。矮橫式的 1～4 張與直式卡片由內容定高。直式各卡獨立定高。整個選卡區可捲動，卡片外的操作列會隨卡面移動。 | 待提交 | 已實作（第 378 批） |
| 2026-12-10 | 修正升級技能卡破圖。 | 新技能、被動與升級卡依技能 ID 查詢現行圖示。續玩保留已抽手牌與順序，顯示時更新圖示路徑。空手普攻沿用職業起始技能。 | 待提交 | 已實作（第 369 批） |
| 2026-12-10 | 效果名稱換行時，數值緊接末字。提示框應完整顯示比較括號，缺少層數時隱藏該列。 | 新版選卡及局內道具共用行內效果列。詳細提示在內容改變尺寸後重新定位。新道具的寶箱提示省略層數列，已有道具時顯示選取後的層數。 | 待提交 | 已實作（第 370 批） |

### 2026-12-25 雙框紋飾選卡

升級、寶箱、天賦及神殿共用 B 版。保留原有選卡內容、品質名稱和品質色票。雙框與階級紋飾不受專注或鍵盤焦點取代。高階光暈加強，僅播放一次 `transform` 與 `opacity` 動畫。減少動態時保留靜態光暈及紋飾。手機選卡可捲動，操作目標至少 44×44 CSS px。[B 版 Figma](https://www.figma.com/design/M7wHCXRgMvJW5PHwPB553X?node-id=27-260)

### 2026-12-25 卡片標籤間距

「新！」仍在卡片右上側。「專注」改放在卡片內文下方，避免兩個標籤同時出現時交疊。大直向選卡與戰鬥 HUD 共用 390 CSS px 參考寬度。
