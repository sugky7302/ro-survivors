# T39.3 第四批　原野十招

2026-12-13　`battle-fsd-split/T39.3`

已移除 `FieldEncounter`、`startFieldAtom` 及原野專用的工作分派。兩位吉芬首領和第三階施法者改用共用動作樹。逐筆比對首領 JSON，變更只涉及十個動作樹根節點的內容。原有根節點 ID、行為樹、冷卻、距離、階級與場地限制均相同。

## 招式對照

| 施放者 | 原腳本與目前資料 | 動作樹 | 時序與判定 |
| --- | --- | --- | --- |
| `gef_dragon_fly` | [dive](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L5488) | `Pose` → `TrackingDive` | 每 20 ms 同步移動預警與命中區域。1,900 ms 起停止追蹤，2,360 ms 移至可通行落點，2,600 ms 結算。 |
| `gef_dragon_fly` | [gust](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L5526) | `Cone` | 命中後依當下玩家位置決定擊退方向。320 ms 分成十六步，最遠移動 300。每步都檢查地形。 |
| `gef_argiope` | [bite](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L5621) | `FaceTarget` → `AlternatingCones` | 從扇面兩端向內交替咬擊二至五次。每擊取當下的施放者位置。再次中毒只延長時間，保留來源和下一擊時刻。 |
| `gef_argiope` | [spit](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L5668) | `FaceTarget` → `Pose` → `PlaySound` → `CircleVolley` | 以目標為中心排成橫列，間距 95。每隔 120 ms 結算一個落點。毒區持續五秒。 |
| `gef_argiope` | [web](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L5723) | `FaceTarget` → `Pose` → `CircleVolley` | 扇形落點最遠 520。蛛網只減速，四秒後消退。 |
| `gef_argiope` | [sacs](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L5767) | `Pose` → `Incubate` → `Announce` | 蛛卵生命值為施放者最大生命值的 1.2%，至少為 1。八秒後，每顆存活的蛛卵孵出兩隻幼蟲。 |
| `gef_argiope` | [rain](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L5813) | `FaceTarget` → `FallingCircles` | 每 300 ms 重新瞄準。第一發偏移為零，其餘四發的偏移距離為 96 至 240。 |
| `t3_caster` | [storm](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L5911) | `Pose` → `SpiralRain` | 依黃金角排列九個落點。每 250 ms 展開一個預警，屆時才抽取落物位置與高度。 |
| `t3_caster` | [cluster](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L5951) | `FallingCircles` | 每 100 ms 瞄準一次，共十次。每發沿用 15% 真實傷害與原有保護時間。 |
| `t3_caster` | [grid](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L5971) | `Pose` → `ParallelLines` | 兩波各十一條斜線，共用一次隨機位移。每波僅第一條播放音效與震動。 |

## 取消與版本 1 快照

- 蛛卵生成失敗時不建立預警。卵被擊破時只移除對應的預警與孵化判定。原監看時鐘仍推進至到期，讓同時存在的蛛網按原時序減速。只有確定孵化時才抽取召喚方向。
- 同一次施放可同時安排螺旋落物與孵化。最初測試時，最後一個落物會提前釋放孵化需要的亂數。現在兩者都完成或取消後才釋放。測試涵蓋兩種結算順序。
- [舊檔轉換](../../ro-survivors-ng/src/game/bosses/legacy-field.ts) 會把 `field` 工作及 `fieldCue` 還原為共用工作。進行中的招式使用版本 1 的固定參數。新施放的招式使用 JSON。
- 第一次比對 MVP 競技場時，事件相符，快照有八筆工作格式不同。差異為三筆監看、三筆蛛網和兩筆待孵化的蛛卵。單局存檔現在只將可無損還原的工作寫回舊格式。自訂參數仍完整保存。沒有更新基準指紋。未驗證舊版程式能讀取所有新版存檔。

## 修改範圍

程式路徑以 `ro-survivors-ng/src/game/` 為根目錄。

| 目錄 | 檔案 |
| --- | --- |
| `monsters/` | 修改 `boss-area-effects.ts`、`boss-trees.schema.ts`、`data/boss-trees.data.json`、`data/boss-trees.schema.json`。 |
| `bosses/atoms/` | 新增 [volleys.ts](../../ro-survivors-ng/src/game/bosses/atoms/volleys.ts)。修改 `area.ts`、`dashes.ts`、`encounters.ts`、`index.ts`、`waves.ts`。 |
| `bosses/resolution/` | 新增 [flight.ts](../../ro-survivors-ng/src/game/bosses/resolution/flight.ts)、[incubation.ts](../../ro-survivors-ng/src/game/bosses/resolution/incubation.ts) 和 [volleys.ts](../../ro-survivors-ng/src/game/bosses/resolution/volleys.ts)。修改 `encounters.ts`、`impacts.ts`、`motion-effects.ts`、`scheduler.ts`、`warnings.ts`。移除 `field.ts`。 |
| `bosses/` | 新增 `legacy-field.ts`。修改 `controller.ts`、`boss-atom-queue.ts`、`boss-tree-snapshot.ts`。移除 `field-encounter-atoms.ts` 和 `field-encounter-queue.ts`。 |
| `runtime/` | 修改 `battle-snapshot-write.ts`，正式首領與第三階施法者共用單局存檔轉換。 |
| `bosses/` 測試 | 新增 `legacy-field.spec.ts`。修改 `field-encounter-tree.spec.ts` 和 `boss-atom-executor.spec.ts`。 |
| `docs/battle-fsd-split/` | 新增 `T39-FIELD.md`。更新 [PLAN.md](PLAN.md)、[TASK.md](TASK.md)、[T33 檔案對照](T33-FILES.md)、[第二批報告](T39-PYRAMID.md) 和 [第三批報告](T39-WORKSHOP.md)。 |

## 驗證

- 三位施放者分別以種子 1 至 32、50 ms 和 373 ms 兩種間隔各模擬 60 秒。共 192 場，涵蓋四個血量區間、塔樓、第三階、地形阻擋、擊破蛛卵及目標暫時消失。十招共施放 2,460 次。事件、傷害、位置、朝向、召喚物、減速、畫面查詢與亂數狀態相符。
- 24 組遷移前的快照各續玩 15 秒。新版讀取舊檔與新版在相同時點另存後續玩，結果都與舊版相符。另比對 52 筆首領樹。三位施放者的內部工作格式有變，雙方經新版讀檔轉換並排序物件欄位後，52 筆事件和快照全數相符。
- `node scripts/battle-arena-baseline.mjs` 七組基準通過。`pnpm exec vitest run --config vitest.core.config.mjs src/game/bosses` 通過 445 項。新增跨首領 JSON 組合、孵化失敗、共用亂數生命週期、無效參照、受傷階段展開上限及舊工作轉換測試。
- `pnpm run check` 最終通過。核心 4,131 項、工具 46 項、Angular 1,437 項，共 5,614 項。63 份資料及 JSON Schema、97 組靜態快照全數通過。正式建置初始檔案為 927.20 kB，預估傳輸量為 209.62 kB。Angular 測試環境仍提示未實作 Canvas `getContext()`。

首次完整檢查時，工具測試發現招式 Schema 直接匯入怪物 JSON。已改由 `monsters.catalog.ts` 讀取原生、金字塔和擴充資料，驗證卵與孵化單位的 ID。

## 後續

本批依 [PLAN 第 5.7 節](PLAN.md#57-資料驅動的首領行為樹與動作樹) 執行。按各組 `*Encounter` 的不同 `script` 值統計，第四批完成時尚餘四組共 55 種。[第五批](T39-INK.md) 已遷移 `InkEncounter` 九招。T39.4 另驗證四組密度。瀏覽器 20 倍敵人密度的幀率留給 T45。

| 尚存腳本 | 種數 | 仍須處理的機制 |
| --- | ---: | --- |
| `InkEncounter` | 9 | 筆跡、視野與多段演出 |
| `KoboldEncounter` | 13 | 編隊、援護和反擊 |
| `GoblinEncounter` | 16 | 牽引、連擊和場地物件 |
| `FestivalEncounter` | 17 | 活動限定的地形、傳遞和追蹤 |

DONE
