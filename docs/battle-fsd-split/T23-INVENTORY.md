# T23 第二批物品、裝備與倉庫

2026-12-13。路徑以 `ro-survivors-ng/` 為準。整體進度見 [TASK.md](TASK.md)。前一批的職業、技能、怪物、關卡與角色見 [T23.md](T23.md)。

| 領域 | 本批搬移的資料表 | 主要規則 |
| --- | --- | --- |
| [物品](../../ro-survivors-ng/src/game/items/index.ts) | `rarity`、`affix-tiers` | 稀有度、欄位、階級、詞綴權重與擲值 |
| [裝備](../../ro-survivors-ng/src/game/equipment/index.ts) | `equipment`、`refine`、`gear-effects`、`runes` | 裝備相容性、評分、售價、精煉、鍛造、孔位與詞綴修補 |
| [倉庫](../../ro-survivors-ng/src/game/inventory/index.ts) | `inventory-options` | 驗證與正規化、舊存檔轉換、角色歸屬、保護、丟棄與排序 |

## 舊入口與存檔

- [物品入口](../../ro-survivors-ng/src/entities/item/index.ts)保留裝備提示、名稱與詞綴文字。遊戲使用原始稀有度資料。[顯示層](../../ro-survivors-ng/src/web/shared/rarity/rarity.ts)依相同的索引邊界規則補上色票。
- [倉庫入口](../../ro-survivors-ng/src/entities/account-stash/index.ts)保留 [StoragePort 讀寫服務](../../ro-survivors-ng/src/web/adapters/account-stash/read-account-stash.ts)。沿用 `ro-survivors.account.v1`。舊餘額與精煉補償使用同一筆寫入。寫入失敗時由呼叫端處理錯誤，重讀可重試。單純修補零值詞綴不覆寫原始備份。
- 倉庫的裝備型別接受舊存檔欄位。裝備計算則使用已知詞綴的型別。兩個舊入口都保留 `GearInstance`。分別從 `@game/equipment` 與 `@game/inventory` 引用各自的型別。
- 已移除 `entities/job/@x/item.ts`、`entities/item/@x/account-stash.ts` 及其架構例外。已登記的三個轉接檔為 `entities/item/index.ts`、`entities/item/model/game.ts` 與 `entities/account-stash/model/account-stash.ts`。

## 初始載入量

| 正式建置方式 | 初始檔案 | 預估傳輸量 |
| --- | ---: | ---: |
| 第一批完成時 | 919.07 kB | 207.28 kB |
| 第二批沿用 `@game` 根入口 | 1.05 MB | 229.82 kB |
| 隔離副本使用三個精確別名 | 919.07 kB | 207.38 kB |
| 正式套用三個精確別名 | 919.07 kB | 207.48 kB |
| 第三批完成後 | 919.07 kB | 207.37 kB |

已在共用設定加入 `@game/items`、`@game/equipment` 與 `@game/inventory`。三個轉接檔已改用精確別名。根入口已移除整批轉匯。架構檢查仍禁止深層匯入。詳見[第三批驗證](T23-CARDS.md)。

## 驗證

七份 JSON 與七份產生的 JSON Schema 均與搬移前逐位元組相同。90 組指紋只更新五筆來源路徑。TypeScript 逐一比對舊入口的 276 個匯出名稱，結果相同。

2026-12-13，`pnpm run check` 通過。架構檢查涵蓋 1,249 個來源檔和 4,928 條本機依賴。265 項核心測試、32 項工具測試、正式建置及 5,153 項 Angular 測試通過。另跑 `pnpm exec tsc --noEmit -p tsconfig.spec.json` 和 `node --test scripts/*.test.mjs`，型別檢查和全部 55 項工具測試通過。

搬移前後各以固定種子執行以下指令。兩份 JSON 的內容均逐位元組相同。效果測試涵蓋 560 場短程模擬，只驗證工具與結果一致性。

```bash
node scripts/measure-gear-score.mjs --samples 5400 --format json
node scripts/measure-gear-effects.mjs --seeds 5 --seconds 1
```

七組戰鬥指紋、[劇情](measurements/story.json)與[四組怪物密度](measurements/density.json)皆符合原基準。1,500 隻怪物時，三次 Node 模擬步進的 p95 分別為 4.85、4.84 和 4.83 ms。未計入瀏覽器渲染。

## 舊入口的公開匯出

<details>
<summary>物品（239）</summary>

- `AFFIX_SLOTS_BY_RARITY`、`AFFIX_TIER_COUNT`、`AFFIX_TIER_DATA`、`ARMOR_CARD_SLOTS_BY_RARITY`、`AffixStatKey`、`AffixTier`
- `BASE_GS_WEIGHTS`、`BASE_PICKUP_RADIUS`、`BASIC_AFFIX_BASE_VALUE`、`BASIC_ATTACK_SKILL_ID`、`COLLECTION_EQUIPMENT_IDS`、`ComputedItemBaseStats`
- `DEFENSIVE_AFFIX_POOL`、`DEF_FORMULA_CONSTANT`、`DEF_GS_REFERENCE_POINT`、`DEF_GS_WEIGHT`、`EQUIPMENT_CATALOG`、`EQUIPMENT_SLOTS`
- `EquipmentDefinition`、`EquipmentSlotDefinition`、`EquipmentSlotId`、`FORGE_LOCK_COST`、`FORGE_MAX_REFINE`、`FORGE_MILESTONES`
- `FORGE_QUALITIES`、`FORGE_REROLL_LIMIT`、`FORGE_REROLL_ORE`、`FORGE_SOCKET_REMOVAL_COST`、`ForgeAffixKind`、`ForgeConversionPreview`
- `ForgeQuality`、`ForgeRoll`、`ForgeSkillEffect`、`ForgeSkillEffectKind`、`ForgeSocketKind`、`ForgeSocketQuote`
- `ForgeState`、`GEAR_EFFECTS`、`GEAR_SLOT_LABEL_KEYS`、`GS_QUALITY_FACTOR`、`GS_SKILL_AFFIX_WEIGHT`、`GS_TIER_BASE`
- `GS_TWO_HANDED_MULTIPLIER`、`GearAffix`、`GearAffixLine`、`GearEffectDefinition`、`GearEffectKind`、`GearEffectsData`
- `GearInstance`、`GearSlotKind`、`GearTooltipGear`、`GearTooltipInput`、`GearUpgradeDraft`、`ITEM_TIERS`
- `ItemBaseStats`、`ItemBonusDefinition`、`ItemStatEffect`、`ItemTier`、`ItemTierDefinition`、`JOB_SCALING_BY_ID`
- `JobScalingKind`、`LEGACY_AFFIX_STAT_MAP`、`LegacyAffixStat`、`MAGIC_WEAPON_ATK_RATIO`、`MAGIC_WEAPON_TYPES`、`MAX_REFINE_LEVEL`
- `OFFENSIVE_AFFIX_POOL`、`PIERCE_ELIGIBLE_WEAPON_TYPES`、`PRIMARY_AFFIXES`、`PRIMARY_AFFIX_BASE_VALUE`、`PrimaryAffixStat`、`RARE_IMPLICIT_DEFINITIONS`
- `RARE_IMPLICIT_MAP`、`RARITIES`、`REFINE_ORES`、`REFINE_ORE_IDS`、`REFINE_ORE_PRICES`、`REFINE_STAT_STEPS`
- `REFINE_SUCCESS_RATES`、`RELATIVE_GS_WEIGHTS`、`RELIC_ITEM_IDS`、`RUNES`、`RUNE_WORDS`、`RareImplicitDefinition`
- `RarityDefinition`、`RarityIndex`、`RefineAttemptResult`、`RefineKind`、`RefineOreDefinition`、`RefineOreId`
- `RuneEffects`、`RuneId`、`RuneWord`、`RuneWordSelection`、`SAFE_REFINE_LEVEL`、`SCALING_GS_WEIGHTS`
- `SECONDARY_AFFIXES`、`SKILL_AFFIX_DAMAGE_RANGE`、`SKILL_LEVEL_AFFIX`、`SLOT_BASE_DEF`、`SecondaryAffixStat`、`SkillDamageAffix`
- `SkillLevelTarget`、`SlotAffixPick`、`TWO_HANDED_WEAPON_TYPES`、`WEAPON_BASE_DAMAGE_RANGE`、`WEAPON_CARD_SLOTS_BY_RARITY`、`WEAPON_TYPE_POWER_WEIGHTS`
- `WIND_FEATHER_SKILLS`、`WindFeatherSkill`、`activeRuneWord`、`affixTierBands`、`affixTierCap`、`affixTierFloor`
- `affixTierRange`、`affixTierUnit`、`affixTierWeight`、`areAffixesValid`、`attemptForge`、`attemptRefine`
- `beginForgeReroll`、`beginTieredForgeReroll`、`buildGearAffixLines`、`buildKeyedGearAffixLines`、`calculateItemGearScore`、`calculateLegacyItemGearScore`
- `canConfirmForgeConversion`、`canEquipInSlot`、`canRefineInstance`、`collectRuneEffects`、`computeCardSellPrice`、`computeItemSellPrice`
- `computeRawBaseStats`、`computeRefinedBaseStats`、`confirmForgeConversion`、`defToDamageReduction`、`equipmentGroupId`、`equipmentNameKey`
- `equippedRuneWords`、`finishForgeReroll`、`finishTieredForgeReroll`、`forgeAffixAt`、`forgeChance`、`forgeCraftState`
- `forgeOre`、`forgeQualityAt`、`forgeQualityForState`、`forgeRerollCost`、`forgeRuleAt`、`forgeSocketContents`
- `forgeSocketLimit`、`forgeSocketQuality`、`forgeStepAt`、`forgeV1Quality`、`formatAffix`、`formatForgeSkillAffix`
- `formatGearAffixLine`、`formatGearAffixValue`、`formatGearStatEffect`、`formatItemDisplayName`、`formatKeyedGearName`、`formatSlotGearAffix`
- `gearBaseStatsSummary`、`gearEffectParam`、`gearMetaText`、`gearSlotId`、`gearTooltipContent`、`getAffixStatEffects`
- `getBaseAffixSlotCount`、`getBaseRefinement`、`getBasicAttackAffixValue`、`getCardSlotCount`、`getEffectiveItemTier`、`getEquipmentById`
- `getEquipmentSlotById`、`getGearAffixRefineMultiplier`、`getGearEffect`、`getGearStatEffects`、`getJobScaling`、`getLegacyDropAffixValue`
- `getOffensiveAffixPool`、`getPrimaryAffixSuffix`、`getRareImplicitEffects`、`getRarityByIndex`、`getRarityHexColor`、`getRefineKind`
- `getRefineMultiplier`、`getRefineOreId`、`getRefineOrePrice`、`getRefineSellRefund`、`getRefineSuccessRate`、`getSafeRefineLevel`
- `getSkillDamageAffixes`、`getStatWeights`、`getTierDefinition`、`hasAffixTierBand`、`hasEquippedForgeChoice`、`isForgeBase`
- `isForgeSkillEffectKind`、`isLegacyAffixStat`、`isPrimaryAffixStat`、`isRelicItem`、`isRuneId`、`isSecondaryAffixStat`
- `isTwoHandedWeapon`、`isValidGearInstance`、`listEquipmentBySlot`、`listGearEffects`、`matchRuneWord`、`materializeGearUpgrade`
- `normalizeItemTier`、`pickSlotAffixes`、`possibleRuneWords`、`previewForgeConversion`、`projectForgeGearV1`、`quoteForgeSocket`
- `quoteGearUpgrade`、`quoteTieredForgeCraft`、`rarityProbabilities`、`readForgeState`、`readGearSkillLevelAffix`、`resolveGearEffects`
- `rollAffixTier`、`rollAffixTierValue`、`rollForgePilot`、`rollGearEffects`、`rollRarityIndex`、`rollSlotDropAffixes`
- `rollTieredSlotAffixes`、`scoreItemBaseStats`、`scoreItemIntrinsic`、`scoreItemSkillAffixes`、`scoreItemTierAndQuality`、`scoreLegacyItemIntrinsic`
- `scoreStatEffect`、`selectForgeAffix`、`toggleForgeLock`、`toggleTieredForgeLock`、`translateItemAssetName`

</details>

<details>
<summary>倉庫（37）</summary>

- `ACCOUNT_STASH_STORAGE_KEY`、`AccountStash`、`AccountStashV1`、`EquipmentReference`、`FESTIVAL_FRAGMENT_IDS`、`GearDiscardBlock`
- `GearDiscardCheck`、`GearDiscardOwner`、`GearDiscardResult`、`GearInstance`、`GearRemovalResult`、`INVENTORY_CATEGORIES`
- `INVENTORY_SORT_OPTIONS`、`InventoryCategory`、`InventoryFilterState`、`InventoryMetadata`、`InventoryQueryResult`、`InventorySortKey`
- `LegacyStashOwner`、`ORE_IDS`、`VALUABLE_QUALITY_INDEX`、`checkGearDiscard`、`discardGear`、`filterAndSortInventory`
- `gearWearer`、`isAccountStashV1`、`isDiscardableStarter`、`isGearInstance`、`migrateForgeRefinements`、`migrateLegacyStash`
- `normalizeAccountStash`、`readAccountStash`、`removeCharacterGear`、`removeGearSafely`、`setItemProtection`、`takeLegacyZenyNotice`
- `zenyToKafra`

</details>

DONE
