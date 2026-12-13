# T39.3 第五批　蛇王九招

2026-12-13　`battle-fsd-split/T39.3`

`dark_snake_lord` 的六種一般招式與三個血量階段已改用共用動作樹。已移除 `InkEncounter` 與節慶模式的蛇王專用分派。首領資料只變更九個動作樹根節點的內容。根節點 ID、選招條件、冷卻、距離、鎖定時間、血量門檻和召喚限制均保留原值。

## 招式對照

| 原腳本 | 共用動作 | 保留的行為 |
| --- | --- | --- |
| [venomStrokes](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L2780) | `AimedStrokes` | 每隔 700 ms 瞄準一次，共三筆。目標消失時沿用備用座標。殘墨持續 6 秒。 |
| [snakeCalligraphy](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L2811) | `FaceTarget → Pose → PathPattern` | 與節慶儀式共用九筆符文。起筆前等待 1,100 ms，後續每筆間隔 330 ms。 |
| [serpentineBrush](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L2852) | `FaceTarget → Pose → WaveStrokes` | 三至四條波形共用起始相位，每條相距 230。只播放第一筆音效。 |
| [livingPainting](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L2899) | `Pose → RadialSummon` | 限原野使用。950 ms 後召喚三隻 `ink_snake`。排程和召喚時都檢查落點。 |
| [inkSeals](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L2940) | `Pose → Announce → PlaySound → CapturePoints` | 四個印記各需累積 1,500 ms。離開時進度以半速衰減。8 秒後，每個未清除的印記爆炸並回復首領 2.5% 生命。 |
| [inkInEyes](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L2992) | `FaceTarget → Circle` | 命中後才套用 10 秒視野限制。進入水區可提早解除限制與持續傷害。 |
| [inkFrame](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L3034) | `Pose → Announce → PlaySound → ShrinkingRing` | 生命降至 66% 時啟動。安全圈半徑在 15 秒內從 760 縮至 380。第一秒免傷。 |
| [masterpiece](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L3080) | `Pose → RadialSummon` | 生命降至 33% 時啟動。1,300 ms 後召喚兩隻 `ink_serpent`。 |
| [lastStroke](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L3122) | `MovingCorridor → Announce → PlaySound → Pose` | 生命降至 10% 時啟動。預警 1,300 ms 後，長 420、寬 150 的安全走廊移動 7 秒。 |

## 排程與存檔

- 其他首領可在 JSON 引用九筆符文，也可直接提供折線座標。預警與命中判定共用路徑。每筆的筆尖只命中一次。殘墨每 500 ms 判定一次。
- 延後瞄準與視野效果沿用該次施放的亂數狀態。取消施放時，只清除該次施放的待執行工作、軌跡和視野效果。取消不觸發到期傷害、回復或召喚。
- 讀檔時將版本 1 的 11 種 `ink` 工作轉成共用工作。舊版 `inkEyes` 缺少 `vision` 時補入既有設定。明確指定 `null` 時停用視野效果。
- 初次回歸時，MVP 競技場的事件相符，但快照有 18 筆工作的格式不同。寫檔時，`encodeInkTask` 對可完整還原的工作沿用版本 1 格式。自訂音效和印記參數保留完整欄位。七組戰鬥基準均沿用原指紋。未驗證舊版程式讀取新版自訂工作。

## 變更檔案

下表的程式路徑以 `ro-survivors-ng/src/game/` 為根目錄。

| 目錄 | 新增、修改或移除的檔案 |
| --- | --- |
| `monsters/` | 新增 `boss-strokes.ts`、`stroke-patterns.ts`。更新 `boss-trees.schema.ts`、`data/boss-trees.data.json`、`data/boss-trees.schema.json`。 |
| `battle/`、`modes/festival/` | 更新兩個 `index.ts`。移除節慶目錄的 `ink-encounter-atoms.ts`、`ink-encounter-queue.ts`、`ink-script.ts`、`snake-lord.ts`。 |
| `bosses/atoms/` | 新增 `strokes.ts`。更新 `area.ts`、`encounters.ts`、`index.ts`。 |
| `bosses/` | 新增 `legacy-ink.ts`、`stroke-path.ts`、`stroke-queue.ts`、`trace-cleanup.ts`、`stroke-actions.spec.ts`。更新 `boss-atom-queue.ts`、`boss-state.ts`、`boss-tree-snapshot.ts`、`controller.ts`。 |
| `bosses/resolution/` | 新增 `strokes.ts`、`trace-zones.ts`。更新 `encounters.ts`、`impacts.ts`、`scheduler.ts`、`volleys.ts`。移除 `ink.ts`。 |
| `docs/battle-fsd-split/` | 新增本報告。更新 [PLAN.md](PLAN.md)、[TASK.md](TASK.md)、[T33 檔案對照](T33-FILES.md)、[第二批](T39-PYRAMID.md)、[第三批](T39-WORKSHOP.md) 與 [第四批](T39-FIELD.md) 報告。 |

## 驗證

- 空曠場地、有障礙的場地和無盡塔各用種子 1 至 16、50 ms 與 373 ms 兩種更新間隔，各模擬 60 秒。96 場共施放 2,164 次。涵蓋目標移動、短暫消失和三次階段切換。事件、位置、朝向、生命、傷害、召喚、畫面查詢與亂數狀態均與遷移前相符。
- 在 26 個時間點分別載入舊檔和新版另存的快照。每組續玩 15 秒，結果均與舊版相符。另比對 52 棵首領樹，只有蛇王的原始快照不同。經新版讀檔轉換並排序物件欄位後，52 組事件與快照均相符。
- `node scripts/battle-arena-baseline.mjs` 七組基準通過。`pnpm exec vitest run --config vitest.core.config.mjs src/game/bosses src/game/modes/festival` 通過 459 項。新增五項測試，涵蓋跨首領組合、筆畫與印記進度、取消清理、舊檔轉換及無效資料。
- `pnpm run check` 通過。核心 4,136 項、工具 46 項、Angular 1,437 項，共 5,619 項。63 份資料與 JSON Schema、97 組靜態快照均通過。正式建置初始檔案為 927.20 kB，預估傳輸量為 209.65 kB。Angular 測試環境仍提示未實作 Canvas `getContext()`。

## 後續

本批依 [PLAN 第 5.7 節](PLAN.md#57-資料驅動的首領行為樹與動作樹) 執行，未變更計畫範圍。按各組 `*Encounter` 的不同 `script` 值統計，第五批完成時尚餘三組共 46 種。[第六至八批與 T39.4](T39.md) 已完成遷移和四組密度驗證。T45 再量測瀏覽器在 20 倍敵人密度下的幀率。

| 尚存腳本 | 種數 | 仍須處理的機制 |
| --- | ---: | --- |
| `KoboldEncounter` | 13 | 編隊、援護和反擊 |
| `GoblinEncounter` | 16 | 牽引、連擊和場地物件 |
| `FestivalEncounter` | 17 | 活動限定的地形、傳遞和追蹤 |

DONE
