# T23 第六批地圖、無盡塔與單局存檔

2026-12-13 完成 `map`、`tower`、`run-session`。下文路徑以 `ro-survivors-ng/` 為根目錄。整體進度見 [TASK.md](TASK.md)。

## 程式入口

| 領域 | 遊戲核心 | 使用端 |
| --- | --- | --- |
| [地圖](../../ro-survivors-ng/src/game/maps/index.ts) | [地圖規則](../../ro-survivors-ng/src/game/maps/map.rules.ts)查詢 19 張地圖。提供碰撞、高度、小地圖與主題地板格路徑。 | [舊入口](../../ro-survivors-ng/src/entities/map/index.ts)透過 `@game/stages` 轉匯。素材載入仍由顯示層處理。 |
| [無盡塔](../../ro-survivors-ng/src/game/modes/endless-tower/index.ts) | [樓層](../../ro-survivors-ng/src/game/modes/endless-tower/floors.rules.ts)、[強化](../../ro-survivors-ng/src/game/modes/endless-tower/progress.rules.ts)、[預選技能](../../ro-survivors-ng/src/game/modes/endless-tower/tower-skill.rules.ts)、[重播規則](../../ro-survivors-ng/src/game/modes/endless-tower/replay.rules.ts) | [舊入口](../../ro-survivors-ng/src/entities/tower/index.ts)從 `@game/stages` 取得遊戲規則，從 `@web/adapters/storage` 取得六個儲存函式。 |
| [單局存檔](../../ro-survivors-ng/src/game/saves/run-session/index.ts) | [編解碼與還原](../../ro-survivors-ng/src/game/saves/run-session/snapshot-codec.ts)沿用 [T21 快照型別](../../ro-survivors-ng/src/game/saves/run-session/run-snapshot.ts)。[入場裝備驗證](../../ro-survivors-ng/src/game/saves/loadout-record.ts)供快照和塔內重播共用。 | [舊入口](../../ro-survivors-ng/src/entities/run-session/index.ts)透過 `@game` 轉匯。單局讀寫、結算及備份流程維持原分工。 |

## 相容性

- 單局存檔沿用 `ro-survivors.run.v1.<角色識別碼>` 和首領規則版本 16。保留舊版缺省欄位、南門回程、節慶球、未完成的開箱退款與選牌。擷取和還原使用執行環境的 `structuredClone`，核心只在編解碼模組宣告其型別。
- [Web 儲存轉接](../../ro-survivors-ng/src/web/adapters/storage/tower/index.ts)透過 [StoragePort](../../ro-survivors-ng/src/web/adapters/storage/storage-port.ts)讀寫 `ro-survivors:tower-speed` 與 `ro-survivors.tower-replays.v1`。倍速讀取失敗時使用 1 倍。重播讀取失敗時回傳空清單。寫入新紀錄失敗時回報錯誤。
- 重播依角色分組。每組優先保留樓層較高、分數較高、時間較新的紀錄，預設最多五筆。清理過期紀錄時保留新版未知欄位。若內容未變更，略過寫入。
- 與 [T00 盤點](MIGRATION.md)的差異在於編解碼獨立為 `snapshot-codec.ts`，避免覆寫 T21 契約。塔內儲存測試保留在舊入口旁，驗證既有瀏覽器實作。T51 在使用端切換後移除轉接。未新增套件、領域別名或深層匯入例外。

## 檔案清單

- `src/game/maps/` 新增 `index.ts`、`maps.catalog.ts`、`map.rules.ts`、`map.rules.spec.ts`，搬入 `maps` 資料與 Schema。
- `src/game/modes/endless-tower/` 新增 `index.ts`、`tower.catalog.ts`、`tower.types.ts`、`floors.rules.ts`、`progress.rules.ts`、`replay.rules.ts`、`tower-skill.rules.ts`、`tower.spec.ts`。搬入 `tower-catalog`、`tower-active-skills`、`tower-upgrades` 資料與 Schema。
- `src/game/saves/` 新增 `loadout-record.ts`。`run-session/` 新增 `index.ts`、`run-snapshot.catalog.ts`、`snapshot-codec.ts`、`run-return-hub.ts`、`run-snapshot.spec.ts`。搬入 `snapshot-stages` 與 `festival-snapshot` 資料與 Schema。六張表均含 `data/*.data.json`、`data/*.schema.json` 及 `*.schema.ts`。
- `src/game/index.ts`、`src/game/stages/index.ts` 增加公開轉匯。`src/web/adapters/storage/` 新增 `index.ts`、`storage-port.ts`、`tower-storage.ts`。
- `src/entities/{map,tower,run-session}/index.ts` 保留具名轉匯。移除三個舊目錄內的 `model/` 與 `data/`。新增 `src/entities/tower/tower-storage.spec.ts`。`src/shared/lib/storage/` 更新 `index.ts` 和 `browser-storage.ts`，移出 `loadout-record.ts`。
- 工具調整見 [TOOLS.md](TOOLS.md)。更新 `scripts/battle-arena-baseline.mjs`、`scripts/boss-audit/extract-boss-attacks.cjs`、`scripts/check-boundaries.mjs`、`scripts/check-static-data.test.mjs`、`docs/data-baseline.json` 和 `docs/architecture.md`。外層同步更新 `PLAN.md`、`TASK.md`、`MIGRATION.md`、`STORY.md` 和本報告。

## 驗證結果

`pnpm run check` 通過。架構檢查涵蓋 1,277 個來源檔與 5,029 條本機依賴。62 份資料及 Schema、93 組指紋、14,452 個語系鍵、424 項核心測試、34 項工具測試、正式建置與 5,015 項 Angular 測試都通過。初始檔案從上批的 919.07 kB 降至 912.86 kB。另跑 `pnpm exec tsc --noEmit -p tsconfig.spec.json` 和 `node --test scripts/*.test.mjs`，型別檢查及全部 57 項工具測試通過。

搬移前後的六份資料與 JSON Schema 逐位元組相同。93 組指紋僅六筆來源路徑改變。三個舊入口的 95 個匯出名稱、型別與函式簽章相同。以搬移前的程式產生測試資料，比對 19 張地圖、60 層配置、20 種強化各階費用、32 次重播寫入與過期清理。18 個關卡各測試未標記、15、16、17 四種首領規則。72 組 v1 快照的編碼、還原、相容性判定和捨棄結算均一致。

```bash
node scripts/battle-arena-baseline.mjs
node qa/battle-story-profile.mjs
node scripts/measure-gear-score.mjs --samples 5400 --format json
node scripts/measure-gear-effects.mjs --seeds 5 --seconds 1
node qa/battle-density-profile.mjs ../docs/battle-fsd-split/measurements/density.json
```

七組戰鬥事件與快照、[劇情](measurements/story.json)、裝備效果與評分均與先前輸出相同。[四組敵人密度](measurements/density.json)符合基準。1,500 隻敵人的三次 Node 模擬步進 p95 為 4.90、4.95、4.97 ms。沒有步進超過 16.67 ms。

## 舊入口匯出清單

### `@entities/map` 共 11 個

- `MapAltitude`、`MapCollision`、`MapDef`、`MapTheme`、`getMap`、`mapAltitudeUrl`
- `mapBaseUrl`、`mapCollisionUrl`、`mapManifestUrl`、`mapMinimapUrl`、`mapThemeCellsUrl`

### `@entities/tower` 共 51 個

- `LocalTowerReplay`、`TOWER_BLOCKS`、`TOWER_DEMO_SPEEDS`、`TOWER_REPLAY_MAX_PER_CHARACTER`、`TOWER_REPLAY_STORAGE_KEY`、`TOWER_RULES`
- `TOWER_SPEEDS`、`TOWER_SPEED_STORAGE_KEY`、`TOWER_UPGRADES`、`TowerBestRecord`、`TowerDeity`、`TowerDemoSpeed`
- `TowerEligibility`、`TowerFloorSpec`、`TowerKillKind`、`TowerProgress`、`TowerReplayBuildSnapshot`、`TowerReplayInputRun`
- `TowerReplayPick`、`TowerSpeed`、`TowerUpgrade`、`appendReplayInput`、`bestClearedTowerFloor`、`bestTowerRecordForCharacter`
- `canPreselectTowerSkill`、`createTowerProgress`、`findLocalTowerReplay`、`formatReplayClock`、`isTowerActiveSkill`、`nextTowerSpeed`
- `parseLocalTowerReplays`、`quantizeReplayAxis`、`readLocalTowerReplays`、`readTowerProgress`、`readTowerSpeed`、`recordTowerRunProgress`
- `removeOutdatedTowerReplays`、`resetTowerUpgrades`、`sampleReplayInputAtTick`、`saveLocalTowerReplay`、`totalReplayTicks`、`towerAvailablePoints`
- `towerComboMultiplier`、`towerFloorSpec`、`towerKillScore`、`towerMaximumFloor`、`towerPointReward`、`towerUpgradeCost`
- `towerUpgradeDefinition`、`upgradeTower`、`writeTowerSpeed`

### `@entities/run-session` 共 33 個

- `BOSS_TREE_RULES`、`IncomingDamageSnapshot`、`IncomingDamageSource`、`RUN_SNAPSHOT_PREFIX`、`RUN_SNAPSHOT_STAGES`、`RestoredRunSnapshot`
- `RunCaptureConditions`、`RunCaptureHand`、`RunCheatState`、`RunItemSnapshot`、`RunPlayerStatusSnapshot`、`RunReturnHub`
- `RunSnapshotCapture`、`RunSnapshotInspection`、`RunSnapshotReadState`、`RunSnapshotV1`、`RunStageId`、`RunWeaponSnapshot`
- `bossSnapshotCompatibility`、`canCaptureRun`、`captureRunSnapshot`、`decodeRunSnapshot`、`discardedRunResult`、`encodeRunSnapshot`
- `festivalBallForDefeat`、`festivalBallsFromSnapshot`、`incomingDamageSnapshotSchema`、`inspectRunSnapshot`、`isRunSnapshotV1`、`isRunStage`
- `resolveRunReturnHub`、`restoreRunSnapshot`、`runSnapshotKey`

## 尚未解決的問題

本批未發現相容性差異。Node 量測不含瀏覽器繪製。測試環境仍提示 Canvas 尚未實作及 Three.js CommonJS 載入方式將淘汰。T23 仍有戰鬥資料表與轉職試煉等資料待搬移。

DONE
