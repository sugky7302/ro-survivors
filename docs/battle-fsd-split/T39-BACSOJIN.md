# T39.3 第一批　bacsojin 湖面招式

2026-12-13　`battle-fsd-split/T39.3`

[首領資料](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L2228) 保留原本的行為樹、冷卻、施放鎖、血量門檻和節點識別碼。四種一般招式與兩個階段都使用共用動作樹。守衛召喚繼續使用 `Summon`。已移除 `LakeEncounter`、登記入口與六個腳本分支。

## 招式與時序

| 原腳本 | 動作樹 | 施放與結算規則 |
| --- | --- | --- |
| `jadeFan` | `ConeSweep` | 抽一次亂數決定方向並轉向玩家。三次起手相隔 150 ms，預警依序持續 800、1,050、1,300 ms。 |
| `lakeReflection` | `ConeSweep` | 鎖定施放方向，向前、向後各放一個半圓。第二波延遲 300 ms。不抽亂數，不改朝向。 |
| `paperCranes` | `Pose` → `ParallelLines` | 三波各九條線。每波抽一次橫向位移。每條線保存中點，只有每波第一條線播放音效。 |
| `lotusFlower` | `CircleRings` | 三環共用一個隨機起始角。距離為 130、265、400，分別有 4、9、13 個落點。第二環偏移半個間隔。 |
| `lakeVortex` | `Pose` → `Vortex` → `Circle` | 血量降到 66% 時啟動。牽引半徑 620，持續 3,200 ms，結束時結算半徑 220 的衝擊。 |
| `floodingLake` | `Announce` → `PlaySound` → `RingWaves` | 血量降到 33% 時啟動。由外向內每 700 ms 登記一圈，外徑與內徑依序為 760／600、600／450、450／300。 |

## 資料與續玩

- 角度使用弧度。蓮花環的落點數依原本的圓周間距換算後寫入資料。設計者調整距離時，可獨立指定數量。
- 首領資料驗證先檢查節點深度與 ID，再計算同步波次及巢狀 `Repeat` 的展開量。若超過快照佇列的 4,096 筆上限，拒絕該招式。後續命中、跨次施放與其他專用腳本衍生的工作仍需另行驗證。
- 紙鶴中點特效與蓮花音效隨預警保存。讀取舊檔時才依特效名稱補回缺少的參數。新資料明確停用演出時保存 `null`。結算器不再判斷 `jadeLine` 或 `lotusLead`。
- 洪水保留先寫外徑再寫內徑的序列化順序。其他首領向外擴散的環形波維持原順序。沒有更新基準。

## 修改範圍

程式路徑以 `ro-survivors-ng/src/game/` 為根目錄。

| 目錄 | 檔案 |
| --- | --- |
| `monsters/` | 新增 `boss-action-budget.ts`。修改 `boss-area-effects.ts`、`boss-trees.schema.ts`、`data/boss-trees.data.json`、`data/boss-trees.schema.json`。 |
| `bosses/atoms/` | 新增 [waves.ts](../../ro-survivors-ng/src/game/bosses/atoms/waves.ts)。修改 `area.ts`、`index.ts`、`encounters.ts`。 |
| `bosses/` | 移除 `lake-encounter-atoms.ts`。修改 `boss-atom-queue.ts`、`boss-tree-snapshot.ts`、`resolution/impacts.ts`。 |
| `bosses/` 測試 | 修改 `boss-atom-executor.spec.ts`、`encounter-script-tree.spec.ts`。 |
| `docs/battle-fsd-split/` | 更新 [PLAN.md](PLAN.md)、[TASK.md](TASK.md)、[T39-TIMELINE.md](T39-TIMELINE.md)、[T39-KRAKEN.md](T39-KRAKEN.md)。新增本報告。 |

## 驗證

- 使用種子 1 至 48，各以 50 ms 和 373 ms 步進 60 秒。第 20 秒與第 40 秒將血量調至 55% 和 25%。涵蓋一般關卡、無盡塔、地形阻擋及移動目標。96 場共 2,304 次施放，含兩個階段各 96 次。新舊版事件、傷害、召喚、牽引、位置、朝向、畫面查詢及場次狀態的 SHA-256 均為 `762f58c908b1d58c0268b1adb8464970cc98a64d17e0da9a49e7f8d0606b3877`。
- 重構前擷取 13 組工作快照。新舊版各續玩 15 秒，結果逐組相符。紙鶴和蓮花的舊檔接續已納入核心測試。
- 52 筆首領樹只有 `bacsojin` 的原始事件與快照合併指紋改變。在快照副本排除新增的 `centerEffect`、`impactSound` 並固定物件鍵順序後，52 筆全部相符。
- `node scripts/battle-arena-baseline.mjs` 的七組事件與快照指紋相符。`pnpm exec vitest run --config vitest.core.config.mjs src/game/bosses` 通過 426 項，含跨首領 JSON 組合、非法環形半徑、超量波次和舊檔續玩。
- `pnpm run check` 通過。核心 4,112 項、工具 46 項、Angular 1,437 項，共 5,595 項。63 份資料及 JSON Schema 與 97 組靜態快照通過檢查。正式建置初始檔案維持 927.20 kB，預估傳輸量從 209.68 kB 增至 209.77 kB。Angular 測試環境仍提示原生 Canvas `getContext()` 未實作。

## 與計畫的差異及後續

本批依 [PLAN 第 5.7 節](PLAN.md#57-資料驅動的首領行為樹與動作樹) 執行。六招都能在施放時排定工作，無須增加時間軸或場地入口。

第一批完成時，按 `boss-trees.data.json` 內各種 `*Encounter` 的不同 `script` 值統計，尚有七組共 80 種。以下列出各組下一批需要保留的行為。場地節點 `DeepTide`、活動節點 `SpringHops` 與行為樹的三個 `Script` 動作另列，不計入此數量。

| 類別 | 種數 | 後續驗證重點 |
| --- | ---: | --- |
| `PyramidEncounter` | 5 | 護盾、落金、扇形缺口與額外命中特效。 |
| `InkEncounter` | 9 | 筆跡、視野與多段演出續玩。 |
| `FieldEncounter` | 10 | 毒區、蛛卵及飛行落點。 |
| `WorkshopEncounter` | 10 | 冰凍、跳躍、衝刺及蒸汽格線。 |
| `KoboldEncounter` | 13 | 編隊、守護、反擊與同伴狀態。 |
| `GoblinEncounter` | 16 | 長矛、陷阱、攻城和護衛。 |
| `FestivalEncounter` | 17 | 節慶投射物、同伴與場地活動。 |

[第二批](T39-PYRAMID.md) 已移除 `PyramidEncounter`。T39.4 保留四組密度的整合驗證。本批未量測瀏覽器在 20 倍敵人密度下的幀率。

DONE
