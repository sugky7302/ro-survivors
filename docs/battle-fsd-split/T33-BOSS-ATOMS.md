# T33　首領招式分派

2026-12-13　`battle-fsd-split/T33` 補充

## 修改招式時從哪裡開始

| 要改的行為 | 檔案與責任 |
| --- | --- |
| 新增招式類型 | [資料契約](../../ro-survivors-ng/src/game/monsters/boss-trees.schema.ts) 定義參數。[處理函式型別](../../ro-survivors-ng/src/game/bosses/atoms/handlers.ts) 從 `BossAtom` 推導每一種招式的輸入。 |
| 動作樹與登記結果 | [執行器](../../ro-survivors-ng/src/game/bosses/boss-atom-executor.ts) 交由引擎走訪動作樹。[處理表](../../ro-survivors-ng/src/game/bosses/atoms/index.ts) 組合各組招式，直接處理姿勢與召喚。 |
| 範圍、朝向與波次 | [area.ts](../../ro-survivors-ng/src/game/bosses/atoms/area.ts) 負責圓形、扇形、環形、落點與氣泡的預警排程。 |
| 跳躍、衝鋒與潛地 | [movement.ts](../../ro-survivors-ng/src/game/bosses/atoms/movement.ts) 登記起手時間、備援目標與後續位移。 |
| 場地、節慶與遭遇戰 | [encounters.ts](../../ro-survivors-ng/src/game/bosses/atoms/encounters.ts) 選用現有腳本。深潮依場地能力決定是否接受。海怪接手後略過湖面腳本。 |
| 劍技、分身與火焰 | [phase-two-atoms.ts](../../ro-survivors-ng/src/game/bosses/phase-two-atoms.ts) 逐項登記九種招式。 |
| 命中效果與震動 | [boss-atom-impacts.ts](../../ro-survivors-ng/src/game/bosses/boss-atom-impacts.ts) 依效果鍵和半徑取得參數。 |
| 到期結算 | [scheduler.ts](../../ro-survivors-ng/src/game/bosses/resolution/scheduler.ts) 組合工作處理表，並依工作時間推進移動與牽引。 |

沿用既有招式類型時，只修改該組處理函式或對應的腳本。增加新類型時，在所屬組別登記同名處理函式。若新增組別，再將它納入處理表。處理表在模組載入時建立。各組只從宿主取得需要的能力。

只有明確回傳 `false` 才拒絕登記。循序節點遇到拒絕會停止。並行節點會繼續登記其餘子項並保留失敗結果。同一時刻的工作以加入順序結算。修改招式須保留亂數消耗順序和目標鎖定時機。

## 招式登記驗證

- [執行器測試](../../ro-survivors-ng/src/game/bosses/boss-atom-executor.spec.ts) 涵蓋立即動作、深潮場地限制、循序與並行節點、同時刻排序及亂數消耗。
- 一次性比對取自首領樹資料的 241 個節點，涵蓋 31 種招式。分別以深潮裂口、普隆德拉及塔樓的模擬宿主執行。重構前後 723 次登記的回傳值、宿主呼叫、排程及亂數狀態相同。資料未使用的 `Pose` 由單元測試覆蓋。
- 在記憶體中的 Schema 加入未登記的類型，TypeScript 於處理表回報 TS2741。未修改正式 Schema。
- `node scripts/battle-arena-baseline.mjs` 七組指紋相符。未改動資料表、存檔格式與回歸基準。
- `pnpm run check` 通過。核心 4,081 項、工具 46 項、Angular 1,437 項。正式建置初始載入量為 920.79 kB。測試環境仍提示缺少原生 Canvas context。

## 到期工作分派

2026-12-13　`battle-fsd-split/T33` 後續拆分

[controller.ts](../../ro-survivors-ng/src/game/bosses/controller.ts) 從 2,388 行縮減至 842 行。控制器保留選招、招式登記、取消、存檔與畫面查詢。一般行為樹與編譯後的行為樹共用 `advanceBossTimeline()`。下表列出其餘新增檔案。路徑以 `ro-survivors-ng/src/game/bosses/` 為起點。

| 需要調整的行為 | 檔案 |
| --- | --- |
| 場次狀態、冷卻初始化與行為樹索引 | [boss-state.ts](../../ro-survivors-ng/src/game/bosses/boss-state.ts)、[boss-brain.ts](../../ro-survivors-ng/src/game/bosses/boss-brain.ts) |
| 到期順序與工作型別 | `resolution/scheduler.ts`、[resolution/handlers.ts](../../ro-survivors-ng/src/game/bosses/resolution/handlers.ts) |
| 瞄準、預警登記與取消 | `resolution/windups.ts`、`resolution/warnings.ts` |
| 姿勢、位移與衝鋒 | `resolution/actions.ts`、`resolution/movement.ts`、`resolution/charges.ts` |
| 命中順序與傷害歸屬 | [resolution/impacts.ts](../../ro-survivors-ng/src/game/bosses/resolution/impacts.ts)、`resolution/damage.ts` |
| 區域工作、牽引與特效事件 | `resolution/area-effects.ts`、`resolution/zones.ts`、`resolution/effects.ts` |
| 遭遇戰分派與回呼重用 | `resolution/encounters.ts`、`resolution/encounter-frame.ts` |
| 遭遇戰工作與命中規則 | `resolution/field.ts`、`resolution/workshop.ts`、`resolution/pyramid.ts`、`resolution/goblin.ts`、`resolution/kobold.ts`、`resolution/festival.ts`、`resolution/ink.ts` |
| 排程回歸測試 | [resolution/scheduler.spec.ts](../../ro-survivors-ng/src/game/bosses/resolution/scheduler.spec.ts) |

新增到期工作時，先在 `boss-atom-queue.ts` 定義可存檔欄位，再將同名函式加入對應的處理表。若新增工作群組，再到 `scheduler.ts` 組合處理表。現有 38 種工作共用同一個型別檢查。各遭遇戰仍各自判斷內部工作種類。

每輪只在有工作到期時建立一份戰況。每筆工作執行前，先將移動與牽引推進至工作時間。執行後重新讀取隊首，讓同時刻追加的工作依登記順序結算。若首領死亡，立即停止處理。若首領仍存活，最後再推進至場地目前時間。

## 到期工作驗證

- 新增四項測試，涵蓋同時刻追加工作、跨時刻移動與牽引、取消預警及結算途中死亡。
- 一次性比對 52 筆行為樹。每筆使用相同的重構前後輸入，分別以 50 ms 和 373 ms 的間隔模擬 60 秒。提供限定場地、精英及薩滿旗標，並檢查每筆行為樹都已啟用。事件、傷害、位置、畫面查詢與定期擷取的存檔指紋皆相同。
- 在記憶體中加入缺少處理函式的工作型別，TypeScript 在處理表回報 TS2741。
- `node scripts/battle-arena-baseline.mjs` 七組指紋相符。未修改回歸基準。
- `pnpm run check` 通過。核心 4,085 項、工具 46 項、Angular 1,437 項。正式建置初始載入量維持 920.79 kB。

維持 PLAN.md 的遊戲層邊界。所有新增模組都留在首領領域內。公開 API、招式資料與存檔格式不變。

未解決事項為 Angular 測試環境既有的 Canvas `getContext()` 提示。本次未新增原生 Canvas 套件。

DONE
