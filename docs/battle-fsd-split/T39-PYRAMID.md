# T39.3 第二批　金字塔五招

2026-12-13　`battle-fsd-split/T39.3`

三位首領改用共用動作樹。已移除 `PyramidEncounter`、`startPyramidAtom` 與專用結算分支。行為樹仍決定何時出招。招式 ID、冷卻、施放鎖、場地與階級限制維持原值。

## 招式設定

| 招式與資料入口 | 共用動作 | 必須維持的行為 |
| --- | --- | --- |
| [金殼](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L8160) | `Guard` → `PlaySound` → `Circle` | 保留野外限定。減傷 75% 持續 4,500 ms。預警結算時解除防護，依序播放金色爆發與額外震動。 |
| [落金棋盤](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L8202) | `Pose` → `Checkerboard` | 鎖定目標位置。5 × 5 棋盤依序預警 13、12、13 格。各波相隔 1,050 ms，起手後 480 ms 落金，1,000 ms 結算。每波首格播放一次音效與震動。 |
| [金顎](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L8261) | `Cone` | 半徑 235，半角 0.65 弧度。首擊演出位於扇形中線 60% 處，特效半徑介於招式半徑的 20% 與 40% 之間。 |
| [墓穴迴響](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L8419) | `LinkedCircles` | 首圓鎖定目標。接著抽兩次方向，每隔 450 ms 先登記新圓再連線。三個圓與兩條線共用真實傷害冷卻。 |
| [暗影之翼](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L8553) | `SplitCone` | 在半圓內抽一次缺口位置。缺口為 42 度，兩側至少各保留 0.25 弧度。每側播放三個黑泡泡。 |

墓穴迴響與暗影之翼仍限定金字塔第三階。命中時依玩家最大生命值結算 30% 真實傷害。同一施放者沿用三秒保護時間。額外落點只播放特效。

## 快照與相容性

首次比對發現金顎的半徑與半角欄位順序改變。暗影之翼的特效落點也因乘法順序產生浮點差異。已還原兩者的原始順序。

MVP 競技場的基準快照包含尚未結算的金顎。共用欄位直接寫入快照會改變指紋。依 [PLAN 第 5.7 節](PLAN.md#57-資料驅動的首領行為樹與動作樹)，存檔時將可完整還原的演出寫回版本 1 的 `pyramidCue`。讀檔時才展開成共用欄位。自訂震動和超過三個落點的黑泡泡可保存完整參數。未更新基準。

## 修改範圍

程式路徑以 `ro-survivors-ng/src/game/` 為根目錄。

| 目錄 | 檔案 |
| --- | --- |
| `monsters/` | 修改 `boss-area-effects.ts`、`boss-trees.schema.ts`、`data/boss-trees.data.json`、`data/boss-trees.schema.json`。 |
| `bosses/atoms/` | 新增 [layouts.ts](../../ro-survivors-ng/src/game/bosses/atoms/layouts.ts)。修改 `area.ts`、`index.ts`、`encounters.ts`。 |
| `bosses/` | 移除 `pyramid-encounter-atoms.ts`。新增 [legacy-pyramid-task.ts](../../ro-survivors-ng/src/game/bosses/legacy-pyramid-task.ts)。修改 `boss-atom-queue.ts`、`boss-tree-snapshot.ts`、`controller.ts`、`pyramid-encounter-queue.ts`。共用幾何函式由 `field-encounter-atoms.ts` 移入 `geometry.ts`。 |
| `bosses/resolution/` | 移除 `pyramid.ts`。修改 `area-effects.ts`、`effects.ts`、`field.ts`、`impacts.ts`。 |
| `bosses/` 測試 | 修改 `boss-atom-executor.spec.ts`。新增 `legacy-pyramid-task.spec.ts`。 |
| `docs/battle-fsd-split/` | 更新 [PLAN.md](PLAN.md)、[TASK.md](TASK.md)、[第一批報告](T39-BACSOJIN.md) 與 [T33 檔案對照](T33-FILES.md)。新增本報告。 |

## 驗證

- 三位首領各使用種子 1 至 32，以 50 ms 與 373 ms 兩種間隔各跑 60 秒。共 192 場，涵蓋金字塔、普通關卡、無盡塔、地形阻擋、目標移動與暫時消失。五招共施放 771 次。金殼 138 次、棋盤 202 次、金顎 202 次、迴響 114 次、雙翼 115 次。新舊版事件、傷害、減傷、位置、朝向、畫面查詢與亂數狀態的指紋逐一相符。
- 在重構前擷取 10 個不同時間或首領的工作快照。新舊版各續玩 15 秒，逐組比對相符。52 筆首領樹中，金蟲快照的物件鍵順序改變。固定物件鍵順序後，所有事件與快照相符，未排除欄位。
- `node scripts/battle-arena-baseline.mjs` 七組事件與快照均通過。`pnpm exec vitest run --config vitest.core.config.mjs src/game/bosses` 通過 433 項。涵蓋跨首領 JSON 組合、缺口與落金時序、重複展開上限、傷害設定衝突及版本 1 快照往返。
- `pnpm run check` 通過。核心 4,119 項、工具 46 項、Angular 1,437 項，共 5,602 項。63 份資料及 JSON Schema、97 組靜態快照均通過。正式建置初始檔案維持 927.20 kB，預估傳輸量為 209.64 kB。Angular 測試環境仍提示原生 Canvas `getContext()` 未實作。

## 後續

第二批完成時尚餘六組共 75 種遭遇戰腳本。[第三批](T39-WORKSHOP.md) 已遷移 `WorkshopEncounter` 十招，包含 `tombRings` 的環形特效。T39.4 另驗證四組密度。本批未量測瀏覽器在 20 倍敵人密度下的幀率。

DONE
