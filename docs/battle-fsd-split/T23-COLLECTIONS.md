# T23 第五批寵物、外觀與成就

2026-12-13。以下路徑以 `ro-survivors-ng/` 為準。進度見 [TASK.md](TASK.md)。

## 入口與責任

| 領域 | 遊戲規則與資料 | 舊版使用端 |
| --- | --- | --- |
| [寵物](../../ro-survivors-ng/src/game/pets/index.ts) | [親密度、進化與場次結算](../../ro-survivors-ng/src/game/pets/pet.rules.ts)、[帳號訓練](../../ro-survivors-ng/src/game/pets/pet-training.rules.ts)、[收藏解析](../../ro-survivors-ng/src/game/pets/pet-collection.rules.ts) | [entities/pet](../../ro-survivors-ng/src/entities/pet/index.ts) 保留 43 個名稱。 |
| [外觀](../../ro-survivors-ng/src/game/cosmetics/index.ts) | [解鎖與穿戴](../../ro-survivors-ng/src/game/cosmetics/cosmetics.rules.ts)、[收藏解析](../../ro-survivors-ng/src/game/cosmetics/cosmetic-collection.rules.ts)、[個人外觀選擇型別](../../ro-survivors-ng/src/game/cosmetics/personal-selection.types.ts) | [entities/cosmetics](../../ro-survivors-ng/src/entities/cosmetics/index.ts) 保留 23 個名稱。 |
| [成就](../../ro-survivors-ng/src/game/achievements/index.ts) | [成就計數、特權、場次結算與舊染色轉換](../../ro-survivors-ng/src/game/achievements/achievement.rules.ts) | [entities/achievement](../../ro-survivors-ng/src/entities/achievement/index.ts) 保留 25 個名稱，另提供 `petAchievementInputs`。 |

[角色選單](../../ro-survivors-ng/src/pages/character-select/model/roster-progress.ts)和[成就面板](../../ro-survivors-ng/src/widgets/achievements/ui/achievements.component.ts)共用一般寵物與忠誠寵物的統計。兩處都排除隱藏寵物。忠誠門檻取自 `PET_INTIMACY_TIERS`。遊戲核心沿用 `ro-survivors.pets.v1`、`ro-survivors.cosmetics.v1` 及 `ro-survivors.achievements.v1` 三個存檔鍵。讀寫責任留在使用端。

`PersonalCosmeticSelection` 從 `game/characters` 移入 `game/cosmetics`。`game/characters/character.types.ts` 與 `game/index.ts` 只引用其型別。外觀規則透過呼叫端檢查圖層是否存在。[素材查詢與載入](../../ro-survivors-ng/src/web/adapters/assets/personal-appearance.ts)留待 T42 搬移。

## 公開入口與資料

三個舊入口透過 [`@game/inventory`](../../ro-survivors-ng/src/game/inventory/index.ts) 轉匯帳號收藏與進度。各領域自行維護程式、資料及測試。本批未變更 `tsconfig.json`。正式建置的初始檔案維持 919.07 kB，預估傳輸量 207.26 kB。

[邊界檢查](../../ro-survivors-ng/scripts/check-boundaries.mjs)登記三個舊入口，移除 `entities/job/@x/achievement.ts` 例外。[測試](../../ro-survivors-ng/scripts/check-static-data.test.mjs)拒絕跨模組相對路徑、深層匯入和已移除的職業例外。T51 在最後一個使用端切換後移除舊轉接。

- `pet-catalog`、`pet-training`、`cosmetic-catalog`、`achievement-catalog` 的 JSON 及 JSON Schema 與搬移前逐位元組相同。原有 91 組指紋只更新六筆來源路徑。
- [寵物訓練設定](../../ro-survivors-ng/src/game/pets/data/pet-training-settings.data.json)集中各階費用、拾取參數及每階冷卻減量。[驗證](../../ro-survivors-ng/src/game/pets/pet-training-settings.schema.ts)檢查階數與滿級休息時間。
- [塔樓染色](../../ro-survivors-ng/src/game/cosmetics/data/tower-dyes.data.json)同時供獎勵判定與舊編號轉換使用。[驗證](../../ro-survivors-ng/src/game/cosmetics/tower-dyes.schema.ts)拒絕重複編號、重複名稱及占用頭目獎勵的資料。
- [資料指紋](../../ro-survivors-ng/docs/data-baseline.json)新增 `pet.trainingSettings`、`cosmetics.towerDyes`。工具設定見 [TOOLS.md](TOOLS.md)。

## 驗證結果

`pnpm run check` 通過。架構檢查涵蓋 1,268 個來源檔與 5,002 條本機依賴。62 份資料和 Schema、93 組指紋、14,452 個語系鍵、394 項核心測試、33 項工具測試、正式建置與 5,040 項 Angular 測試均通過。29 項既有測試移至 Node，新增 6 項核心測試。另跑 `pnpm exec tsc --noEmit -p tsconfig.spec.json` 和 `node --test scripts/*.test.mjs`，型別檢查及全部 56 項工具測試通過。

以搬移前後的程式比對 25 個公開常數、81 組寵物專屬技能與升級條件、48 組拾取參數與退款、40 個舊染色編號，結果均相同。七組戰鬥事件與快照、[劇情](measurements/story.json)、裝備評分與裝備效果均符合原基準。

```bash
node scripts/battle-arena-baseline.mjs
node qa/battle-story-profile.mjs
node scripts/measure-gear-score.mjs --samples 5400 --format json
node scripts/measure-gear-effects.mjs --seeds 5 --seconds 1
node qa/battle-density-profile.mjs ../docs/battle-fsd-split/measurements/density.json
```

[四組敵人密度](measurements/density.json)的事件、快照、投射物和敵人數符合基準。1,500 隻敵人的三次模擬步進耗時 p95 為 4.89、4.93、4.91 ms。共 0 步超過 16.67 ms。此處只量測 Node 模擬，未計入瀏覽器繪製。

## 舊入口匯出清單

比對 TypeScript 匯出名稱、種類與型別簽章。忽略聯集成員順序後，原有 91 項均一致。另新增 `petAchievementInputs`。

<details>
<summary>寵物（43）</summary>

- `EMPTY_PET_TRAINING`、`FESTIVAL_SNAKE_PET_ID`、`PET_ACCESSORY_MULTIPLIER`、`PET_ACCESSORY_PRICE`、`PET_CATALOG`
- `PET_EGG_DROP_CHANCE`、`PET_EVOLUTION_KILLS`、`PET_INITIAL_INTIMACY`、`PET_INTIMACY_SECONDS`、`PET_INTIMACY_TIERS`
- `PET_MAX_INTIMACY`、`PET_STORAGE_KEY`、`PetBonus`、`PetCollection`、`PetDefinition`
- `PetEntry`、`PetEvolutionResult`、`PetId`、`PetPurchaseResult`、`PetRunResult`
- `PetSignatureKind`、`PetTraining`、`PetTrainingChoice`、`PetTrainingId`、`PetTrainingOffer`
- `buyPetAccessory`、`canEquipPet`、`changePetTraining`、`evolvePet`、`grantPet`
- `parsePetCollection`、`petBonuses`、`petDefinition`、`petFetchStats`、`petFollowPosition`
- `petIntimacyTier`、`petSignature`、`petSpriteId`、`petTrainingOffer`、`petTrainingRefund`
- `readPetTraining`、`settlePetRun`、`visiblePetDefinitions`

</details>

<details>
<summary>外觀（23）</summary>

- `COSMETICS_STORAGE_KEY`、`COSMETIC_CATALOG`、`COSMETIC_HIDE`、`COSMETIC_KILL_GOAL`、`COSMETIC_SLOTS`
- `CosmeticAppearance`、`CosmeticCollection`、`CosmeticDefinition`、`CosmeticSlot`、`TOWER_DYE_REWARDS`
- `TowerDyeReward`、`WornCosmetics`、`applyCosmeticAppearance`、`cosmeticDefinition`、`festivalCosmeticIds`
- `grantCosmetics`、`nextTowerCosmetic`、`nextTowerDyeReward`、`parseCosmeticCollection`、`unlockKillCosmetics`
- `unlockLootCosmetics`、`wearCosmetic`、`wornCosmetics`

</details>

<details>
<summary>成就（25）</summary>

- `ACHIEVEMENT_CATALOG`、`ACHIEVEMENT_CATEGORIES`、`ACHIEVEMENT_PERKS`、`ACHIEVEMENT_STORAGE_KEY`、`AchievementCategory`
- `AchievementCharacter`、`AchievementDefinition`、`AchievementInputs`、`AchievementProgress`、`AchievementRun`
- `AchievementVariable`、`FOCUS_WEIGHT_MULTIPLIER`、`PerkId`、`SHADOW_DYE`、`achievementPoints`
- `activeAchievementPerks`、`buyAchievementPerk`、`completedAchievements`、`markAchievementsSeen`、`measureAchievement`
- `normalizeAchievements`、`progressionDyes`、`settleAchievementRun`、`unlockAchievementDye`、`unseenAchievements`

</details>

DONE
