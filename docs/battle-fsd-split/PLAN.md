# 戰鬥頁 FSD 拆分（`battle-fsd-split`）

已完成實作。拆分前的現況以 `d7fd956e` 的 `ro-survivors-ng/src/` 與同版檢查腳本為準。

## 1. 目標

依職責整理 `pages/battle`。先分組既有檔案，再拆分同時負責多項工作的模組。讓戰鬥頁保留清楚的場景組裝與模擬入口。

## 2. 範圍

- 整理 `lib/` 與 `model/` 的子目錄。分批拆分大型模組。
- 確認 Three.js 程式碼具有通用介面後，才下移到 `shared`。
- 實作時確認候選目錄仍為空，再清理閒置目錄。
- 重構須維持戰鬥規則、數值、畫面、操作、存檔格式與重播行為。
- 戰鬥實體、Widget 或 Feature 的新增條件見第 10 節。本期以戰鬥頁內的模組為主。

## 3. 現況

### 3.1 `pages/battle/lib`

`lib/` 目前平放 27 個實作檔和 20 個測試檔。TypeScript 模組圖顯示，`battle` slice 以外的匯入為 0。正式程式中，`ui/battle.page.ts` 直接匯入 `battle-scene`、`battle-interpolation`、`battle-hit-feedback`、`player-hit-feedback` 和 `cumulative-hit-pitch`。

| 檔案 | 行數 | 現有職責 |
| --- | ---: | --- |
| [`battle-scene.ts`](../../ro-survivors-ng/src/widgets/battle-arena/lib/scene/battle-scene.ts) | 2,447 | 場景初始化、鏡頭、玩家和怪物呈現、掉落物、首領預警、事件和特效。 |
| [`mage-skill-visuals.ts`](../../ro-survivors-ng/src/widgets/battle-arena/lib/skill-visuals/mage-skill-visuals.ts) | 1,616 | 消費技能事件、同步投射物與區域、管理 STR 播放和貼圖。 |
| [`battle-damage-numbers.ts`](../../ro-survivors-ng/src/pages/battle/lib/damage-numbers/battle-damage-numbers.ts) | 1,035 | 管理傷害、治療、暴擊與多段累計的浮字呈現。 |
| 其餘 24 個實作檔 | 最長 443 | 已有明確職責的模組優先隨測試搬移。 |

### 3.2 `pages/battle/model`

`model/` 遞迴包含 102 個實作檔和 114 個測試檔。實作共 33,226 行。其中 57 個實作檔直接匯入 `battle-state.ts`。

| 檔案 | 行數 |
| --- | ---: |
| `battle-simulator.ts` | 6,714 |
| `skill-executor.ts` | 3,262 |
| `boss-attacks/controller.ts` | 2,446 |
| `wave-spawner.ts` | 1,464 |
| `battle-state.ts` | 1,267 |
| `player-init.ts` | 1,200 |
| `talent-hooks.ts` | 1,042 |

### 3.3 跨層依賴

- `pages/battle` 的公開介面輸出 `BattlePage`。其他 slice 目前直接匯入其 `model/` 的數量為 0。 [頁面公開介面](../../ro-survivors-ng/src/pages/battle/index.ts)
- 戰鬥頁把畫面資料傳給 `battle-hud`、`dps-meter` 和 `battle-stat-window`。這些 Widget 依賴自己的畫面資料型別。 [頁面組裝](../../ro-survivors-ng/src/pages/battle/ui/battle.page.ts)
- 稽核時，`features/battle-damage-numbers/`、`features/battle-hit-feedback/` 和 `entities/battle-event/` 只含空子目錄。實作時依第 7 節重新確認。
- 以專案的 TypeScript 依賴解析器掃描 969 個來源檔、3,822 條本機依賴。邊界診斷為 0。 [邊界檢查器](../../ro-survivors-ng/scripts/check-boundaries.mjs)

## 4. 各層的判斷

依專案的頁面優先原則，戰鬥場景的私有呈現與單局模擬先留在 `pages/battle`。Widget 維持目前的畫面資料介面。當其他頁面實際需要戰鬥能力時，再決定最小的共用介面。 [專案架構規範](../../ro-survivors-ng/docs/architecture.md#ad-2-feature-sliced-design)

### 4.1 共用渲染候選

下移前，先寫出模組的輸入、排序和資源所有權。當這些約定適用於現有共用渲染器的介面，才在獨立批次下移，並透過目標模組的 `index.ts` 匯出。

| 候選 | 現有耦合與處置 |
| --- | --- |
| [`BattleSpriteBatches`](../../ro-survivors-ng/src/widgets/battle-arena/lib/battle-sprite-batches.ts) | 怪物與浮字採用不同深度規則。場景也用它保留其他透明物件的排序。整個模組留在 `battle/lib/`。若能把通用批次繪製與戰鬥排序分開，再評估下移前者。 |
| [`DamageNumberSpritePool`](../../ro-survivors-ng/src/widgets/battle-arena/lib/damage-numbers/damage-number-sprite-pool.ts) | 浮字材質與容量上限由浮字系統持有。貼圖快取也引用同一上限。先隨浮字分組。 |
| [`BattlePickupBeam`](../../ro-survivors-ng/src/widgets/battle-arena/lib/pickups/battle-pickup-beam.ts) | 光柱遵守掉落物圖層順序和地形遮蔽。先隨掉落物呈現分組。 |
| [`MageSkillVisuals.loadStr` 與 `makeStr`](../../ro-survivors-ng/src/widgets/battle-arena/lib/skill-visuals/mage-skill-visuals.ts) | 共用 STR 載入器已存在，`loadStr` 使用它並保存場景自己的載入狀態。`makeStr` 使用場景鏡頭、地形高度和怪物落點深度規則。先保留兩者的場景生命週期。 [共用 STR 載入與取樣](../../ro-survivors-ng/src/shared/lib/assets/str-animation.ts) |

### 4.2 事件判定

受擊回饋、暴擊震動與傷害浮字共用直接命中和暴擊階級判定。第一批保留既有判定與依賴方向。若後續需讓模擬規則與呈現共用事件語意，再由 `model/` 提供共用判定。顏色、彈跳和停幀時間由各呈現模組持有。 [受擊回饋](../../ro-survivors-ng/src/widgets/battle-arena/lib/hit-feedback/battle-hit-feedback.ts) · [浮字消費端](../../ro-survivors-ng/src/pages/battle/lib/damage-numbers/battle-damage-numbers.ts)

## 5. FSD 結構

### 5.1 `pages/battle/lib`

第一批按下表搬移既有檔案。子目錄是同一 slice 的私有分組，使用相對路徑直接匯入。`battle-sprite-batches.ts` 放在 `lib/` 根目錄，供場景和浮字共用。

| 位置 | 實作檔（省略 `.ts`） |
| --- | --- |
| `scene/` | `battle-scene`、`battle-interpolation`、`map-torch-visuals` |
| `actors/` | `battle-falcon-flights`、`monster-hp-overlay`、`monster-ground-aura` |
| `pickups/` | `battle-cosmetic-physics`、`battle-pickup-beam` |
| `hit-feedback/` | `battle-hit-feedback`、`battle-hit-sparks`、`player-hit-feedback`、`cumulative-hit-pitch` |
| `damage-numbers/` | `battle-damage-numbers`、`critical-number-glyphs`、`damage-number-textures`、`damage-number-sprite-pool`、`damage-total-grid` |
| `skill-visuals/` | `mage-skill-visuals`、`combat-skill-art`、`battle-cast-visuals`、`battle-cast-bars`、`rod-projectile` |
| `encounters/` | `castle-elite-fight-view`、`kobold-duel-visual`、`moon-bell-visual`、`boss-warning-material` |
| `lib/` 根目錄 | `battle-sprite-batches` |

單一模組的 `*.spec.ts` 隨實作搬移。`battle-scene.spec.ts` 與 `battle-display-settings.spec.ts` 放在 `scene/`。`battle-hit-feedback.spec.ts` 同時涵蓋受擊回饋與浮字，先保留原測試案例，再按職責分到對應模組。

完成檔案分組後，`BattleScene` 繼續掌管初始化、每幀呼叫順序和場景清理。第一個抽出的模組放在 `pickups/`，統一持有掉落物網格、光柱、貼圖與視覺物理。場景只傳入掉落物資料、鏡頭或地形高度查詢等實際依賴。鏡頭、怪物、玩家、首領預警和事件特效依各自的資料與資源所有權分批拆分。 [初始化與更新](../../ro-survivors-ng/src/widgets/battle-arena/lib/scene/battle-scene.ts#L281) · [場景清理](../../ro-survivors-ng/src/widgets/battle-arena/lib/scene/battle-scene.ts#L463)

### 5.2 `pages/battle/model`

先逐組搬移內聚的實作與測試。共用的 `battle-state.ts`、`battle-constants.ts`、`deterministic-rng.ts` 先保留在 `model/` 根目錄，減少各組同時改動的路徑。保留 `story/`、`data/` 的既有責任。

| 預定分組 | 代表檔案或職責 |
| --- | --- |
| `simulation/` | 模擬器編排、固定步進與狀態輸入輸出。 |
| `combat/` | `damage-pipeline`、`attack-speed`。 |
| `skills/` | `skill-executor`、`skill-deity*`。 |
| `bosses/` | 由 `boss-attacks/` 改名。改名與行為樹邏輯修改分批進行。 |
| `spawning/` | `wave-spawner`、`festival-rare`。 |
| `loot/` | `loot-system` 與地面掉落、拾取規則。 |
| `progression/` | `picker-system`、`picker-view.rules`、`chest-slots.rules`。選卡同時包含升級與寶箱獎勵。 |
| `player/` | `player-init`、`talent-hooks`、`battle-pet`。 |

拆分 `battle-simulator.ts` 時，先盤點各方法讀寫的狀態、RNG、事件和快照。`DefaultBattleSimulator` 保留對外介面與編排。依使用者決定，主檔與抽出的實作檔以約 500 行為目標。用模擬步順序與測試結果驗收拆分。拆分 `skill-executor.ts` 時，先處理已有明確輸入輸出的冷卻、技能修飾與升級計算，再處理具狀態的技能執行。 [模擬器](../../ro-survivors-ng/src/widgets/battle-arena/model/simulation/battle-simulator.ts) · [技能執行](../../ro-survivors-ng/src/widgets/battle-arena/model/skills/skill-executor.ts)

## 6. 相依與協調

- 首領行為樹還在分批遷移。接近 `boss-attacks/` 改名批次時，先核對當前工作樹與重疊檔案。重疊時，等該批次完成或協調合併，再搬移該組。其他 `lib/` 分組可以先做。 [首領行為樹計畫](../boss-behavior-tree/PLAN.md)
- 移動 `picker-system.ts`、`skill-executor.ts` 或 `picker-view.rules.ts` 時，同批更新 `scripts/check-static-data.test.mjs` 內的固定路徑。移動其他檔案前，一併搜尋原始碼、測試、腳本及文件中的完整與相對路徑。 [靜態資料測試](../../ro-survivors-ng/scripts/check-static-data.test.mjs#L134)
- `boss-attacks/` 改名同批更新首領行為樹計畫及其他文件的現行路徑。現有引用包括內容擴充、首領震動與官方章節計畫。 [內容擴充](../content-expansion/PLAN.md) · [首領震動](../boss/shake-calls.md) · [官方章節](../official-episodes/PLAN.md)
- 移檔並修正匯入後，由 `t24` 依專案規則處理 Git 暫存與提交。 [開發規則](../../ro-survivors-ng/AGENTS.md)

## 7. 遷移步驟

1. **建立基準。** 在 `ro-survivors-ng/` 執行 `pnpm run check`。記錄當前結果。若三個閒置目錄各自仍為空，且目前工作沒有使用它們，只移除空目錄。
2. **分組 `lib/`。** 依第 5.1 節搬移既有實作與測試。同批修正匯入。以原測試驗證這次路徑變更。
3. **整理掉落物呈現。** 將掉落物建立、更新、貼圖載入和清理放進 `pickups/` 的同一模組。`BattleScene` 保留視覺物理的更新時機與繪製時機。保留暫停、減少動態效果、重播倒轉和載入期間離場的處理。 [掉落物呈現](../../ro-survivors-ng/src/widgets/battle-arena/lib/pickups/battle-pickup-visuals.ts#L73)
4. **分批拆分其餘場景職責。** 先依歸屬搬移獨立函數和測試。例如將 `damageNumberColor` 移到 `damage-numbers/`。再依序處理鏡頭、首領預警、怪物、玩家和事件特效。抽出有狀態的模組時，把它持有的資源與清理一起搬移。
5. **整理技能特效與浮字。** 技能特效先分開命中、投射物和區域的更新責任。等各模組的所有權清楚後，再決定是否拆成類別。浮字先拆樣式與姿勢的純計算。浮字池和貼圖快取保留既有的資源生命週期。
6. **分組 `model/`。** 按第 5.2 節逐批修正匯入與固定路徑。將戰鬥頁的 `click-move.ts` 改為 `battle-click-move.ts`，以區別滑鼠跟隨的共用模組。遇到首領檔案重疊時，依第 6 節另行處理 `bosses/` 改名。
7. **分批拆分模擬器與技能執行。** 每批只移動一個有明確狀態所有權的職責。先核對同一輸入下的模擬輸出、RNG、事件與快照，再進下一批。
8. **複核共用渲染候選。** 有具體通用介面時，依第 4.1 節另開下移批次，並驗證共用公開介面和現有呈現行為。

## 8. 驗收條件

- 每批執行 `pnpm run check`。核對架構檢查、靜態資料、正式建置與單元測試。
- `pages/battle/index.ts` 維持 `BattlePage` 的公開介面。模組分組後，層級方向、slice 隔離和私有資料的匯入規則均通過架構檢查。
- 同一種子與輸入產生一致的戰鬥狀態、事件順序、傷害與掉落結果。相同模擬步在 1× 與 4× 的輸出一致。舊的續玩快照與重播維持相容。 [首領模擬基準](../boss-behavior-tree/PLAN.md#2-每個模擬步的順序)
- 選卡期間的繪製節流、手動暫停、死亡化光、透明精靈排序與預警的地形深度行為維持一致。 [畫面設定測試](../../ro-survivors-ng/src/widgets/battle-arena/lib/scene/battle-display-settings.spec.ts) · [透明精靈批次測試](../../ro-survivors-ng/src/widgets/battle-arena/lib/battle-sprite-batches.spec.ts)
- 減少動態效果與視覺物理設定維持既有呈現。開關視覺物理時，模擬狀態與拾取位置一致。離開場景後，延遲載入的素材不再更新已釋放的物件。 [掉落物物理隔離測試](../../ro-survivors-ng/src/widgets/battle-arena/lib/pickups/battle-cosmetic-physics.integration.spec.ts)
- 完成 `bosses/` 批次後，程式匯入、腳本和文件的現行路徑均指向新目錄。歷史紀錄保留當時路徑與提交資訊。
- 新增或修改的具名宣告依 `AGENTS.md` 補齊中文文件註解。測試跟隨責任搬移並保留既有案例。 [註解規範](../../AGENTS.md)

## 9. 待驗證事項

- 依第 4.1 節確認哪些渲染程式碼可共用。記錄可重用的介面與資源所有權後，再決定下移範圍。
- 依每批的實際匯入與狀態讀寫確認 `model/` 的檔案歸屬。特別核對模擬器、快照與技能排程之間的順序。
- 開始 `bosses/` 批次時，核對首領行為樹遷移使用的路徑與重疊檔案。

## 10. 跨頁需求出現時的分層條件

2026-12-10 使用者決定把訓練場做成獨立頁面，第二列的條件因此成立。後續工作見 [戰場核心下移與關卡分組](../battle-arena/PLAN.md)。

| 情況 | 處理方式 |
| --- | --- |
| Widget 需要更多戰鬥資訊 | 先由頁面擴充傳入的畫面資料或事件欄位。檢查 Widget 的介面能否維持獨立。 |
| 第二個頁面需要執行同一套戰鬥模擬 | 盤點重用的規則、狀態和事件。通用領域概念形成清楚的介面後，評估建立 `entities/battle` 或更小的實體 slice。逐步搬移實際需要的部分。 |
| 第二個頁面需要同一個戰場畫面 | 若戰場已有獨立的狀態輸入、畫面事件與資源生命週期，評估建立 `widgets/battle-viewport`。 |
| 多個頁面需要相同的玩家操作 | 能描述該操作的輸入、結果與依賴時，評估抽成 Feature。 |

## 11. 使用者決定與偏離原作

| 日期 | 決定 | 狀態 |
| --- | --- | --- |
| 2026-12-10 | 戰鬥頁依 FSD 拆分。此階段先建立規劃。 | 規劃完成 |
| 2026-12-10 | `battle-simulator.ts` 與拆出的每個實作檔以約 500 行為目標。 | 已實作 |
| 2026-12-10 | `model/boss-attacks/` 改名為 `model/bosses/`，同步更新文件連結。 | 已實作 |

## 12. 實作紀錄

- 完成 `lib/` 與 `model/` 分組。場景分別委派給掉落物、鏡頭、怪物、玩家、首領預警和一次性特效模組。技能投射物和區域共用原有的素材資源。浮字樣式與姿勢各自接受原有測試驗證。
- 模擬器主檔從 6,714 行降為 409 行。拆出固定步進、狀態檢視、存檔、技能調度、命中、掉落及其他子系統。模擬器抽出的實作以約 500 行為規模，其中讀檔模組約 510 行。
- 完成 `boss-attacks/` 到 `bosses/` 的改名和現行連結更新。同步保留 `63b2f045` 的第 12 版首領行為樹快照。
- 精靈批次、浮字池和光柱仍持有戰鬥呈現規則。本批留在戰鬥頁，符合第 4.1 節的共用介面判準。
- `pnpm run check` 通過。架構檢查掃描 1,025 個來源檔和 4,271 條本機依賴。正式建置、17 項工具測試及 5,181 項 Angular 測試均通過。

DONE
