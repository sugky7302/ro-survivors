# T23 第八批轉職試煉與收尾盤點

2026-12-13。完成 `promotion-trial` 與 T23 靜態資料搬移。程式路徑以 `ro-survivors-ng/` 為根目錄。[架構計畫](PLAN.md#41-t23-靜態資料規範)列出各領域入口。[任務表](TASK.md)記錄後續分工。

## 城堡轉職試煉

| 要修改的行為 | 負責位置 |
| --- | --- |
| 參加資格、練習技能、底材選擇 | [promotion-trial.rules.ts](../../ro-survivors-ng/src/game/progression/promotion-trial.rules.ts) |
| 精煉材料與後備盾牌識別碼 | [資料表](../../ro-survivors-ng/src/game/progression/data/promotion-trial.data.json)、[Zod Schema](../../ro-survivors-ng/src/game/progression/promotion-trial.schema.ts)、[讀取入口](../../ro-survivors-ng/src/game/progression/promotion-trial.catalog.ts) |
| 使用者選擇及畫面 | [試煉視窗](../../ro-survivors-ng/src/web/ui/run-progress/ui/promotion-trial.component.ts)、[故事獎勵視窗](../../ro-survivors-ng/src/web/ui/run-progress/ui/story-reward.component.ts) |
| 核對轉職選項與領獎資格 | [storyPayout](../../ro-survivors-ng/src/game/progression/story-rewards.ts) |
| 重新讀取角色、發獎與標記已領獎 | [RunProgress.settle](../../ro-survivors-ng/src/web/adapters/run-progress/run-progress.ts)、[結算測試](../../ro-survivors-ng/src/web/adapters/run-progress/run-progress.spec.ts) |

[舊入口](../../ro-survivors-ng/src/features/run-progress/model/promotion-trial.ts)僅從 `@game/stages` 轉匯 [game/progression](../../ro-survivors-ng/src/game/progression/index.ts) 的五個名稱。新模組內部使用相對路徑。

- `promotionTrialAvailable` 限城堡、未二轉且未領獎的一轉正式角色。
- `promotionPracticeBranches` 保留專精與技能順序，排除一般出征才適用的 S2 節點。
- `promotionTrialGear` 依職系、起始武器類型與鍛造資格挑選底材。預覽與結算共用同一規則。
- `PROMOTION_TRIAL_MATERIAL` 提供材料識別碼及名稱鍵。`PromotionTrialReward` 保留 `material` 和 `gear` 兩個選項。

第一次建置經 `@game/characters` 轉匯，首頁提前載入技能與裝備，初始檔案增至 1.66 MB。改由城堡所屬的 `@game/stages` 轉匯後恢復 912.86 kB。沿用八個精確領域別名，禁止深層匯入。本批未變更共用建置設定或套件。

## 八批驗收

| 批次 | 舊入口數 | 搬移前的匯出名稱數 | 覆蓋範圍 |
| --- | ---: | ---: | --- |
| [一](T23.md) | 5 | 285 | 職業、技能、怪物、關卡、角色 |
| [二](T23-INVENTORY.md) | 2 | 276 | 物品、裝備、帳號倉庫 |
| [三](T23-CARDS.md) | 3 | 126 | 卡片、寶石、局內道具 |
| [四](T23-TALENTS.md) | 3 | 119 | 天賦、難度、狀態效果 |
| [五](T23-COLLECTIONS.md) | 3 | 91 | 寵物、外觀、成就 |
| [六](T23-RUNS.md) | 3 | 95 | 地圖、無盡塔、單局存檔 |
| [七](T23-BATTLE-DATA.md) | 4 | 29 | 戰鬥掉落、實戰道具、深潮招式與天賦效果 |
| 八 | 1 | 5 | 轉職試煉 |
| 合計 | 24 | 1,026 | 依入口分別計數 |

用 TypeScript 逐一核對前七批的匯出清單。1,021 個原有名稱全數保留。成就入口另有第五批加入的 `petAchievementInputs`。本批五個名稱與型別也相同。24 個舊入口目前合計 1,027 個匯出名稱。這項統計以消費端入口為單位。架構檢查另外按來源檔登記 52 個轉接檔，其中 25 個引用精確領域別名。

### 資料位置

`src/` 沒有 `*.data.ts`。`src/game/` 有 60 份 `*.data.json`，涵蓋 22 個領域。各份都有對應的 Zod Schema 與 JSON Schema。關卡數量含深潮子目錄。

| `src/game/` 相對路徑 | 份數 | `src/game/` 相對路徑 | 份數 |
| --- | ---: | --- | ---: |
| `achievements` | 1 | `loot` | 1 |
| `cards` | 2 | `maps` | 1 |
| `characters` | 2 | `modes/endless-tower` | 3 |
| `combat/status-effects` | 2 | `monsters` | 6 |
| `cosmetics` | 2 | `pets` | 3 |
| `difficulty` | 1 | `progression` | 1 |
| `equipment` | 6 | `run-items` | 4 |
| `inventory` | 1 | `saves/run-session` | 2 |
| `items` | 3 | `skills` | 8 |
| `jewels` | 1 | `stages` | 5 |
| `jobs` | 1 | `talents` | 4 |

59 份遊戲資料由正式程式透過同領域的 `*.catalog.ts` 讀取。`monsters/data/monster-cards.data.json` 留作原始對照表。[測試](../../ro-survivors-ng/src/game/loot/monster-drops.spec.ts)逐一比對 117 筆怪物、卡片、部位與階級，避免戰鬥額外載入重複資料。

其餘三份 `*.data.json` 是 `features/read-changelog/data/changelog-index` 與 `widgets/wiki/data/` 的 `wiki-combat`、`wiki-loot`。T44 將它們連同顯示程式移至 `web/ui`。T33 的兩份戰鬥標籤 JSON 和 T41 的兩份匯出測試樣本另列於[逐檔清單](MIGRATION.md)，不計入這 63 份資料表。

[資料指紋](../../ro-survivors-ng/docs/data-baseline.json)對照 `ea693a5b` 的 90 組基準。原有識別碼、欄位、模式、筆數和 SHA-256 全部相同。只有 84 筆來源路徑改變。七組新增指紋涵蓋局內寶箱、寵物訓練、塔樓染色、掉落別名、追加裝備、深潮招式及試煉獎勵。試煉資料及兩種 Schema 搬移前後逐位元組相同。

## 第八批修改清單

- 新增 `src/game/progression/index.ts`、`promotion-trial.catalog.ts`、`promotion-trial.rules.ts`、`promotion-trial.types.ts`。從 `src/features/run-progress/` 搬入 `data/promotion-trial.{data,schema}.json`、`promotion-trial.schema.ts` 與 [promotion-trial.spec.ts](../../ro-survivors-ng/src/game/progression/promotion-trial.spec.ts)。舊 `model/promotion-trial.ts` 保留具名轉匯。
- 更新 `src/game/stages/index.ts` 和 `src/game/equipment/index.ts`。新增 [equipment-text-keys.ts](../../ro-survivors-ng/src/game/equipment/equipment-text-keys.ts)，讓試煉與舊裝備畫面共用名稱鍵。更新 `src/entities/item/model/game.ts` 和 `equipment-text.ts`。補強 `src/game/loot/monster-drops.spec.ts`。
- 更新 `scripts/check-boundaries.mjs`、`scripts/check-static-data.test.mjs`、`scripts/required-baseline-ids.json`、`docs/data-baseline.json`、`docs/architecture.md`。外層更新 `PLAN.md`、`TASK.md`、`MIGRATION.md`、`TOOLS.md` 和本報告。

## 驗證結果

搬移前後比對 9 個一轉與 14 個二轉職業。414 組資格判斷、3,240 組城堡獎勵選擇、練習技能及底材預覽皆相同。14 個二轉職業各有三條專精，每條列出兩個練習技能。結算測試另驗證材料與底材只能領一次。

`pnpm run check` 通過。架構檢查涵蓋 1,294 個來源檔、5,076 條本機依賴和 14,452 個語系鍵。63 份資料與 Schema、97 組指紋、442 項核心測試、37 項工具測試、正式建置與 5,009 項 Angular 測試均通過。轉職試煉原有一項測試改由 Node 執行，新增四項核心測試。另跑 `node --test scripts/*.test.mjs` 共 60 項全數通過。`pnpm exec tsc --noEmit -p tsconfig.spec.json` 通過。

```bash
node scripts/battle-arena-baseline.mjs
node qa/battle-story-profile.mjs
node scripts/measure-gear-score.mjs --samples 5400 --format json
node scripts/measure-gear-effects.mjs --seeds 5 --seconds 1
node qa/battle-density-profile.mjs ../docs/battle-fsd-split/measurements/density.json
```

七組戰鬥事件與快照、[劇情](measurements/story.json)、裝備評分及效果符合基準。[四組密度](measurements/density.json)比對通過。1,500 隻敵人的三次 Node 模擬步進 p95 為 4.89、4.92、4.89 ms，超過 16.67 ms 的步進共 0 次。瀏覽器繪製時間留給 T45。

## 後續分工與限制

- T23 的資料及轉接驗收完成。依 [TASK.md](TASK.md)，下一步為 T26 角色屬性與戰鬥公式，再進入 T25 整合。
- T30 核對 [goblin_throne 六筆既有別名](T23.md#關卡待核對項目)的生成行為。T33 搬移戰鬥排程與天賦鉤子。
- 相較 T00 盤點，T23 提前搬移試煉資料和純規則。T35、T41 接續處理結算、存檔及非戰鬥規則。T43 驗收訓練場共用流程。T44 搬移三份顯示資料。T51 在使用端切換後移除舊轉接。
- 測試環境仍提示 Canvas 尚未實作及 Three.js CommonJS 載入方式將淘汰。未發現本批造成的行為差異。

DONE
