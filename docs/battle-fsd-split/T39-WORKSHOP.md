# T39.3 第三批　四位首領的十種招式

2026-12-13　`battle-fsd-split/T39.3`

已移除 `WorkshopEncounter`、`startWorkshopAtom` 和玩具工廠專用排程。首領的行為樹仍決定出招時機。這批只替換十招的動作樹根節點內容，保留招式 ID、冷卻、施放鎖、距離與場地限制。

## 招式對照

| 首領 | 原腳本與目前資料 | 共用節點 | 保留的行為 |
| --- | --- | --- | --- |
| `osiris` | [tombRings](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L7457) | `Pose` → `RingWaves` | 三圈外半徑依序為 140、280、420。每 1,200 ms 展開一圈。黑泡泡只負責演出，命中沿用 30% 真實傷害。 |
| `hatii` | [coldBolt](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L7556) | `FallingCircles` | 每 240 ms 瞄準一次，共五次。目標消失時使用鎖定座標。命中後減速 1,800 ms。 |
| `hatii` | [frostDiver](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L7580) | `Circle` | 預警結算時建立半徑 220 的漩渦。玩家若在半徑 240 的傷害範圍內，另減速 2,400 ms。 |
| `hatii` | [glacialLeap](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L7612) | `Leap` | 施放時先找可通行的落點。延遲 780 ms 後起跳，420 ms 後落地並結算預警。 |
| `stormy_knight` | [stormGust](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L7688) | `FaceTarget` → `Pose` → `Circle` → `Zone` → `FallingCircles` | 施放時立即建立漩渦。九次追蹤落點各有三分之一的機率在命中後冰凍。 |
| `stormy_knight` | [frostNova](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L7753) | `RingWaves` | 內外兩圈相隔 450 ms。每圈預警 1,050 ms，命中後有一半機率冰凍。 |
| `stormy_knight` | [windCutter](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L7776) | `Cone` | 命中才擊退。200 ms 分成十步，最遠推動 140，每步檢查地形。 |
| `stormy_knight` | [galeCharge](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L7799) | `LineDash` | 預警結算後衝刺 280 ms。依首領實際位置取樣三次，只有首次播放音效。 |
| `goblin_steamrider` | [steamDrift](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L7912) | `OrbitDash` | 進場時選定方向與十四段火焰素材。每段移動 110 ms，抵達時建立火區。 |
| `goblin_steamrider` | [steamBoard](../../ro-survivors-ng/src/game/monsters/data/boss-trees.data.json#L7950) | `Pose` → `Checkerboard` | 3 × 3 棋盤逐列展開四波。格距 130，判定寬度 122。左上角出現時才播放水花聲。 |

## 版本 1 快照

讀取時由 [legacy-workshop.ts](../../ro-survivors-ng/src/game/bosses/legacy-workshop.ts) 轉換舊的 `workshop` 與 `workshopCue`。舊檔沒有保存的數值沿用版本 1 規格。轉換保留到期時間、施放識別碼、招式來源、目標座標、擊退進度與已抽取的火焰素材。棋盤依原本的格序展開，轉換後仍須通過共用佇列的型別與數量檢查。

兩組冰霜新星的舊檔最初只有內半徑與外半徑的欄位順序不同。已在讀檔時還原待發預警的欄位順序。舊墓穴環陣沒有特效欄位時補回黑泡泡。若新資料停用特效，存檔時明確寫入 `null`。新檔直接保存共用工作。本次驗證涵蓋新版讀取舊檔，未驗證舊版讀取新檔。

## 修改範圍

遊戲程式路徑以 `ro-survivors-ng/src/game/` 為根目錄。戰場測試與文件另列。

| 目錄 | 檔案 |
| --- | --- |
| `monsters/` | 修改 `boss-area-effects.ts`、`boss-trees.schema.ts`、`data/boss-trees.data.json`、`data/boss-trees.schema.json`。 |
| `bosses/atoms/` | 新增 [dashes.ts](../../ro-survivors-ng/src/game/bosses/atoms/dashes.ts)。修改 `area.ts`、`encounters.ts`、`index.ts`、`layouts.ts`。 |
| `bosses/resolution/` | 新增 [motion-effects.ts](../../ro-survivors-ng/src/game/bosses/resolution/motion-effects.ts)。修改 `encounters.ts`、`impacts.ts`、`scheduler.ts`、`windups.ts`。移除 `workshop.ts`。 |
| `bosses/` | 新增 `legacy-workshop.ts`。修改 `boss-atom-queue.ts`、`boss-tree-snapshot.ts`。移除 `workshop-encounter-atoms.ts`、`workshop-encounter-queue.ts`、`toy_factory/atoms.ts` 和 `toy_factory/runtime.ts`。 |
| `stages/toy_factory/` | 修改 `index.ts`，移除專用招式登記。 |
| `bosses/` 測試 | 修改 `boss-atom-executor.spec.ts`、`workshop-encounter-tree.spec.ts`。 |
| `ro-survivors-ng/src/widgets/battle-arena/stages/` | 修改 `registry.spec.ts`。確認玩具工廠仍可解析，且不再登記專用招式。 |
| `docs/battle-fsd-split/` | 新增本報告。更新 [PLAN.md](PLAN.md)、[TASK.md](TASK.md)、[第二批報告](T39-PYRAMID.md) 與 [T33 檔案對照](T33-FILES.md)。 |

## 驗證

- 四位首領各使用種子 1 至 32，分別以 50 ms 與 373 ms 間隔模擬 60 秒。256 場涵蓋一般關卡、第三階、無盡塔、障礙物、目標移動和暫時消失。十招合計施放 2,929 次。新舊事件、傷害、狀態、位移、朝向、畫面查詢與亂數狀態指紋相符。
- 以 20 組遷移前的快照各續玩 15 秒。新舊指紋全數相符。在相同時點以新版另存再續玩，20 組結果也相符。
- 另比對 52 筆首領樹的事件與快照。直接比對時，`hatii`、`stormy_knight` 和 `goblin_steamrider` 三筆的待執行工作格式不同。雙方都經新版讀檔轉換並排序物件欄位後，52 筆結果全數相符。
- `node scripts/battle-arena-baseline.mjs` 七組基準全數通過，未更新指紋。`pnpm exec vitest run --config vitest.core.config.mjs src/game/bosses` 通過 438 項。測試包含 Kraken 跨場地組合、無效設定、十招續玩、舊工作轉換與首領死亡清理。
- `pnpm run check` 重跑通過。核心 4,124 項、工具 46 項、Angular 1,437 項，共 5,607 項。63 份資料及 JSON Schema、97 組靜態資料快照均通過。正式建置初始檔案為 927.20 kB，預估傳輸量為 209.61 kB。Angular 測試環境仍提示原生 Canvas `getContext()` 未實作。

首次完整檢查時，戰場公開入口測試仍要求玩具工廠提供專用方法。已更新該測試，同時保留素材地圖 `xmas` 不註冊的檢查。以 `toy_factory` 和 `goblin_camp` 正式關卡 ID 重跑上述模擬與舊檔續玩，指紋均相符。

## 後續

本批依 [PLAN 第 5.7 節](PLAN.md#57-資料驅動的首領行為樹與動作樹) 執行。第三批完成時，依各組 `*Encounter` 的不同 `script` 值統計，尚餘五組共 65 種。不含 `DeepTide`、`SpringHops` 和行為樹的 `Script` 動作。[第四批](T39-FIELD.md) 已遷移 `FieldEncounter`，沿用分段擊退與持續區域。T39.4 另驗證四組密度。瀏覽器 20 倍敵人密度的幀率留給 T45。

| 尚存腳本 | 種數 | 仍須處理的機制 |
| --- | ---: | --- |
| `FieldEncounter` | 10 | 毒傷、蛛網、卵囊和擊退方向 |
| `KoboldEncounter` | 13 | 多首領陣形、援護和反擊 |
| `InkEncounter` | 9 | 筆跡、墨印和畫中召喚 |
| `FestivalEncounter` | 17 | 活動限定的地形、傳遞和追蹤 |
| `GoblinEncounter` | 16 | 牽引、連擊和場地物件 |

DONE
