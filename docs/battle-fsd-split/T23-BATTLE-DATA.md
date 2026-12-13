# T23 第七批戰鬥資料、深潮攻擊與天賦效果

2026-12-13 完成 `battle-tables`、`deep-tide-attacks`、`talent-effects` 的資料搬移。路徑以 `ro-survivors-ng/` 為根目錄。整體進度見 [TASK.md](TASK.md)。

## 修改資料時從哪裡開始

| 用途 | 資料與規則 | 公開入口 |
| --- | --- | --- |
| 怪物掉落、卡片、追加裝備 | [掉落表](../../ro-survivors-ng/src/game/loot/data/monster-drops.data.json)、[掉落順序與版本判斷](../../ro-survivors-ng/src/game/loot/monster-drops.rules.ts) | `@game/stages` |
| 51 筆實戰道具的區間、效果與語系鍵 | [實戰規格](../../ro-survivors-ng/src/game/run-items/data/run-item-specs.data.json)、[基礎目錄比對](../../ro-survivors-ng/src/game/run-items/run-item-specs.spec.ts) | `@game/items` |
| 深潮裂口七個招式與落點 | [招式設定](../../ro-survivors-ng/src/game/stages/deep_tide_rift/data/deep-tide-attacks.data.json)、[落點](../../ro-survivors-ng/src/game/stages/deep_tide_rift/deep-tide-attacks.rules.ts)、[行為樹比對](../../ro-survivors-ng/src/game/stages/deep_tide_rift/deep-tide-attacks.spec.ts) | `@game/stages` |
| 天賦逐階效果與觸發順序 | [425 筆效果](../../ro-survivors-ng/src/game/talents/data/talent-effects.data.json)、[天賦等級比對](../../ro-survivors-ng/src/game/talents/talent-effects.spec.ts) | `@game/skills` |

選關預覽與戰鬥共用十組追加裝備。舊版單局仍可略過這些項目。擴充掉落按原順序合併，相同裝備沿用先出現的掉落率。三個深潮怪物別名沿用來源怪物的整份裝備和卡片掉落表。

[原始盤點](MIGRATION.md)建議把實戰道具寫入 `run-items.data.json`。第三批已使用該檔維護 32 筆基礎目錄。實戰資料另有料理、神威、倍率及戰鬥語系鍵，因此另建 `run-item-specs.data.json`。兩份資料共用的識別碼、槽位、圖示與成長曲線由測試核對。

## 檔案清單

- `src/game/loot/` 新增 `index.ts`、`monster-drops.rules.ts`、`monster-drops.spec.ts`，搬入 `expanded-encounters-parity.spec.ts`。移除 `src/game/stages/standalone-weapon-drops.ts`，更新 `stage.rules.ts` 和 `index.ts`。
- `src/game/run-items/`、`src/game/talents/` 更新 `index.ts`，新增 `run-item-specs.spec.ts` 和 `talent-effects.spec.ts`。
- `src/game/stages/deep_tide_rift/` 新增 `index.ts`、`deep-tide-attacks.rules.ts` 與 `deep-tide-attacks.spec.ts`。
- 上表四組資料各有 `data/*.data.json`、`data/*.schema.json`、`*.schema.ts` 和 `*.catalog.ts`。移除 `src/widgets/battle-arena/data/` 的三組舊資料與 JSON Schema，移出 `model/` 的三份 Zod Schema。四個轉接檔見下節。
- 更新 `scripts/check-boundaries.mjs`、`scripts/check-static-data.test.mjs`、`scripts/data-localization-exceptions.json`、`scripts/required-data-tables.json`、`scripts/required-baseline-ids.json`、`docs/data-baseline.json` 及 `docs/architecture.md`。同步更新外層 `PLAN.md`、`TASK.md`、`MIGRATION.md`、`TOOLS.md` 和本報告。

## 舊入口與匯出清單

以下路徑相對於 `src/widgets/battle-arena/`。保留四個檔案的 29 個匯出名稱與型別，其中兩個深潮視聽設定仍由舊模組提供。未新增別名或放寬深層匯入限制。

### [model/battle-tables.ts](../../ro-survivors-ng/src/widgets/battle-arena/model/battle-tables.ts)

- `getMonsterGearDrops`、`MONSTER_CARD_DROPS`、`MONSTER_GEAR_DROPS`、`MonsterGearDropEntry`、`RUN_ITEM_SPECS`
- `RunItemSpec`、`RunItemStatRatio`

### [model/talent-effects.ts](../../ro-survivors-ng/src/game/talents/talent-effects.catalog.ts)

- `ALL_BUNDLE_TALENT_EXT_KEYS`、`FIN_AUTO_HOOKS`、`FIN_CHAIN_SKILLS`、`FIN_EMPOWER_HOOKS`、`FIN_EXECUTE_HOOKS`
- `FIN_FIELD_HOOKS`、`FIN_LEECH_HOOKS`、`FIN_REFRESH_SKILLS`、`FinAutoHookSpec`、`FinEmpowerHookSpec`
- `FinExecuteHookSpec`、`FinFieldHookSpec`、`FinLeechHookSpec`、`STEP_CAST_BUFF_HOOKS`、`StepCastBuffHookSpec`
- `TALENT_EFFECT_DETAILS`、`TalentEffectDetail`、`TalentGearStatDetail`

### [model/deep-tide-attack-data.ts](../../ro-survivors-ng/src/game/stages/deep_tide_rift/deep-tide-attacks.catalog.ts)

- `deepTideAttackData`

### [stages/deep_tide_rift/deep-tide-attacks.ts](../../ro-survivors-ng/src/renderer/stages/deep_tide_rift/deep-tide-attacks.ts)

- `deepTideAreaVisuals`、`deepTideImpacts`、`offsetTidePoint`

## 驗證結果

`pnpm run check` 通過。架構檢查涵蓋 1,289 個來源檔及 5,054 條本機依賴。437 項核心測試、35 項工具測試、14,452 個語系鍵、正式建置與 5,010 項 Angular 測試通過。五項掉落預覽測試改由 Node 執行，另新增八項核心測試。`pnpm exec tsc --noEmit -p tsconfig.spec.json` 與 `node --test scripts/*.test.mjs` 通過，後者共 58 項。初始檔案維持 912.86 kB。

63 份資料與 JSON Schema 通過。原有 93 組指紋只變更 13 筆來源路徑。新增三組指紋，核對三個掉落別名、十組追加裝備與 28 個深潮招式數值。搬移前後的深潮與天賦 JSON 完全相同。逐一比對 153 個怪物查詢鍵（含未知鍵）與四種旗標組合，共 612 組掉落結果。另比較 40 組落點和四個入口的匯出值及型別，結果一致。

```bash
node scripts/battle-arena-baseline.mjs
node qa/battle-story-profile.mjs
node scripts/measure-gear-score.mjs --samples 5400 --format json
node scripts/measure-gear-effects.mjs --seeds 5 --seconds 1
node qa/battle-density-profile.mjs ../docs/battle-fsd-split/measurements/density.json
```

七組戰鬥事件與快照、[劇情](measurements/story.json)、裝備效果和評分符合基準。[四組敵人密度](measurements/density.json)均通過。1,500 隻敵人的三次 Node 模擬步進 p95 分別為 4.89、4.93、4.92 ms，沒有步進超過 16.67 ms。此結果不含瀏覽器繪製。

## 尚未完成

本批未發現行為差異。深潮排程與天賦鉤子依賴現有戰鬥模擬器，留給 T33。視聽設定隨顯示層搬移。T43 才會驗收訓練場共用流程。測試環境仍提示 Canvas 尚未實作及 Three.js CommonJS 載入方式將淘汰。

DONE
