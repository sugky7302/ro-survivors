# T39.2 Kraken 動作樹第二批

2026-12-13　`battle-fsd-split/T39.2`

[第一批](T39-TIMELINE.md) 將內外圈改用事件接續。第二批將剩餘五種腳本移入 [Kraken 定義](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L2513)。Kraken 的六種一般招式與半血階段共用同一份資料。已移除海底洞窟的專用招式入口。無盡塔與一般關卡使用相同動作樹。

## 如何修改招式

| 原腳本 | 動作樹 | 必須保留的行為 |
| --- | --- | --- |
| `tentacleRows` | `RadialRows` | 施放時鎖定方向。三列各六個落點，每隔 180 ms 向外延伸。預警開始時檢查地形。同一次施放只能命中一次。 |
| `crossWaves` | `RotatingLines` | 只抽取一次角度。兩條線以目標位置為中點，相隔 700 ms。每條線結算時在兩端與中間等距播放五次特效。 |
| `inkCloud` | `FallingCircles` 與 `damageZone` | 施放時先抽取七次亂數。每波開始時重新瞄準。每個落點持續 6 秒，每 500 ms 結算一次傷害。 |
| `abyssVortex` | `Sequence` 內依序登記 `Pose`、`Vortex`、`Circle` | 牽引和預警同時開始。3,200 ms 後停止牽引並結算傷害。 |
| `krakenSummon` | `Summon` | 進入半血階段時召喚五隻觸手。一般召喚仍為三隻。 |

## 設計與相容性

這五種腳本可以在施放時排定工作，因此沿用同步動作樹與有序佇列。只有內外圈必須等外圈結算後才登記內圈。此做法符合 [PLAN 第 5.7 節](PLAN.md#57-資料驅動的首領行為樹與動作樹)。

保留原本的行為樹索引、攻擊順序、節點 ID、冷卻與快照版本。讀取舊快照時，依工作類型與特效補回缺少的 `requireWalkable`、`lineEffect` 和 `damageZone`。已排定的週期傷害繼續使用原佇列。舊版漩渦工作沿用原本的停止半徑與時間。

## 修改範圍

程式路徑以 `ro-survivors-ng/src/game/` 為根目錄。

| 目錄 | 檔案 |
| --- | --- |
| `monsters/` | 新增 `boss-area-effects.ts`。修改 `boss-trees.schema.ts`、`data/boss-trees.data.json`、`data/boss-trees.schema.json`。 |
| `bosses/atoms/` | 新增 [patterns.ts](../../ro-survivors-ng/src/game/bosses/atoms/patterns.ts)。修改 `area.ts`、`encounters.ts`、`index.ts`。 |
| `bosses/` | 修改 `boss-atom-queue.ts`、`boss-atom-impacts.ts`、`boss-tree-snapshot.ts`、`controller.ts`。移除 `byalan/kraken-encounter.ts`。 |
| `bosses/resolution/` | 修改 `area-effects.ts`、`windups.ts`、`warnings.ts`、`impacts.ts`。 |
| `stages/byalan/` | 修改 `index.ts`，保留場地註冊。 |
| `bosses/` 測試 | 修改 `boss-atom-executor.spec.ts`、`encounter-script-tree.spec.ts`。 |
| `docs/battle-fsd-split/` | 修改 [PLAN.md](PLAN.md)、[TASK.md](TASK.md)、[第一批報告](T39-TIMELINE.md)。新增本報告。 |

## 驗證

- 重構前後使用種子 1 至 48，各跑 50 ms 和 373 ms 兩種更新間隔。每場 60 秒，在第 26 秒後切換至 40% 血量。涵蓋移動目標、地形阻擋及無盡塔。96 場共 2,242 次施放，含 96 次階段觸發。事件、傷害、召喚、牽引、座標、朝向、畫面查詢與場次狀態的 SHA-256 均為 `be7a2ed152f82ed04ab7b31ed63c74063e00e8654adb720fcf6859239d94529c`。
- 使用重構前的 13 組工作快照，分別在新舊版續玩 15 秒。逐組比對結果全部相符。另將三種缺少新欄位的續玩情境納入核心測試。
- 比對 52 筆首領樹。原始事件與快照只有 Kraken 的合併指紋不同。在快照副本排除三個新增欄位並固定物件鍵順序後，52 筆全部相符。未更改基準。
- `node scripts/battle-arena-baseline.mjs` 的七組事件與快照均相符。63 份資料及 JSON Schema 和 97 組靜態快照通過檢查。
- `pnpm exec vitest run --config vitest.core.config.mjs src/game/bosses` 通過 422 項，涵蓋跨場地組合、舊檔續玩、單次命中、超量週期傷害與無效特效數量。
- `pnpm run check` 通過。核心 4,108 項、工具 46 項、Angular 1,437 項，共 5,591 項。正式建置初始檔案維持 927.20 kB。Angular 測試環境仍提示缺少原生 Canvas `getContext()`。

## 後續

[T39.3 第一批](T39-BACSOJIN.md) 已將六種湖面招式移入動作樹。其中 `lakeVortex` 沿用牽引和圓形預警。T39.4 另驗證四種密度與重播。這批測試沒有量測瀏覽器在 20 倍敵人密度下的幀率。

DONE
