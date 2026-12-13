# T23 第三批卡片、寶石與局內道具

2026-12-13。路徑以 `ro-survivors-ng/` 為準。進度見 [TASK.md](TASK.md)。

## 入口與責任

| 領域 | 純資料與規則 | 舊入口與顯示責任 |
| --- | --- | --- |
| [卡片](../../ro-survivors-ng/src/game/cards/index.ts) | `cards`、`expanded-cards`、掉落、鑲嵌與加成 | [card/index.ts](../../ro-survivors-ng/src/entities/card/index.ts) 轉匯原有名稱。文字規則只提供語系鍵。 |
| [寶石](../../ro-survivors-ng/src/game/jewels/index.ts) | `jewels`、技能歸屬、品質、合成、鑲嵌與評分 | [jewel/model/game.ts](../../ro-survivors-ng/src/entities/jewel/model/game.ts) 轉匯遊戲資料。[jewel-display.ts](../../ro-survivors-ng/src/entities/jewel/model/jewel-display.ts) 組合標籤與單手數值。 |
| [局內道具](../../ro-survivors-ng/src/game/run-items/index.ts) | `run-items`、`expanded-run-items`、`chest-items`、加成與寶箱價格 | [run-item/model/game.ts](../../ro-survivors-ng/src/entities/run-item/model/game.ts) 轉匯遊戲資料。`chest-item-copy.ts`、`run-item-effect.ts` 和 `run-item-tooltip.ts` 負責圖示與文字。 |

[共用設定](../../ro-survivors-ng/tsconfig.json)只新增 `@game/items`、`@game/equipment` 和 `@game/inventory`。第二批的三個轉接檔已切換。初始檔案從 1.05 MB 降至 919.07 kB。第三批沿用 [`@game/items`](../../ro-survivors-ng/src/game/items/index.ts) 轉匯三個獨立目錄，避免再擴大 `@game` 根入口。正式建置的初始檔案仍為 919.07 kB，預估傳輸量為 207.37 kB。

[架構檢查](../../ro-survivors-ng/scripts/check-boundaries.mjs)登記上述轉接檔，移除 `entities/job/@x/jewel.ts` 例外。[反例測試](../../ro-survivors-ng/scripts/check-static-data.test.mjs)涵蓋錯誤目標、深層匯入、未登記的相對路徑與 Renderer 越界。四份 TypeScript 設定均能解析三個別名，附加 `/index` 均無法解析。T51 在最後一個使用端切換後移除舊轉接。

## 資料與驗證

- 五份原有 JSON 及各自的 JSON Schema 與搬移前逐位元組相同。原有 90 組指紋只更新六筆來源路徑。`scripts/required-data-tables.json`、`scripts/required-baseline-ids.json` 和 [docs/data-baseline.json](../../ro-survivors-ng/docs/data-baseline.json) 已納入新目錄。
- [寶箱目錄](../../ro-survivors-ng/src/game/run-items/data/chest-items.data.json)取代 `chest-item-descriptions.ts` 內的 51 筆常值。依原有五類的順序逐筆比對，內容相同。新增 `run-items.chest` 指紋。[Zod 驗證](../../ro-survivors-ng/src/game/run-items/chest-items.schema.ts)拒絕重複識別碼、缺漏傷害藥水及品質端點不符的資料。
- [寶箱測試](../../ro-survivors-ng/src/game/run-items/chest-items.catalog.spec.ts)核對傷害藥水五個品質值、減傷區間方向與圖示。[跨領域測試](../../ro-survivors-ng/src/game/items/item-references.spec.ts)核對卡片來源、部位及六個基礎職業的技能歸屬。[顯示測試](../../ro-survivors-ng/src/entities/jewel/model/jewel-display.spec.ts)核對單手倍率、翻譯鍵和無效輸入。

## 回歸結果

`pnpm run check` 通過。架構檢查涵蓋 1,255 個來源檔與 4,951 條本機依賴。60 份 JSON 與 Schema、91 組指紋、14,452 個語系鍵、314 項核心測試、32 項工具測試、正式建置與 5,110 項 Angular 測試均通過。另跑 `pnpm exec tsc --noEmit -p tsconfig.spec.json` 和 `node --test scripts/*.test.mjs`，型別檢查和全部 55 項工具測試通過。

裝備分數 5,400 筆樣本及效果 560 場短程模擬均與第二批的輸出逐位元組相同。七組戰鬥事件與快照符合原基準。[劇情輸出](measurements/story.json)與原基準逐位元組相同。

```bash
node scripts/measure-gear-score.mjs --samples 5400 --format json
node scripts/measure-gear-effects.mjs --seeds 5 --seconds 1
node scripts/battle-arena-baseline.mjs
node qa/battle-story-profile.mjs
node qa/battle-density-profile.mjs ../docs/battle-fsd-split/measurements/density.json
```

[四組密度](measurements/density.json)的事件、快照、投射物與敵人數均符合基準。Apple M1 Pro、Node v26.13.0 在 1,500 隻敵人下的三次單步耗時 p95 分別為 4.89、4.92 和 4.95 ms。量測不含瀏覽器繪製。T23 尚有其他領域待搬移。

## 舊入口匯出清單

以 TypeScript 比對 `src/entities/<領域>/index.ts` 的匯出名稱。第二批 276 個與第三批 126 個均一致。

<details>
<summary>卡片（54）</summary>

- `CARD_CATALOG`、`CARD_FILTER_SLOTS`、`CardAttackModifier`、`CardBonusDefinition`、`CardCompoundSlot`、`CardDefenseModifier`
- `CardDefinition`、`CardFilterOption`、`CardFilterSlot`、`CardJobScaling`、`CardSocketMutationResult`、`CardStatEffect`
- `CardStatusInflictId`、`CardStatusInflictModifier`、`CardStatusOnHitTakenModifier`、`CardStockMap`、`CardStripResult`、`CardTargetElement`
- `CardTargetModifier`、`CardTargetProfile`、`CardTargetRace`、`CardTargetSize`、`CardTransferResult`、`EXPANDED_CARD_CATALOG`
- `EXPANDED_CARD_DROPS`、`ExpandedCardDefinition`、`ExpandedCardDrop`、`ORIGINAL_CARD_EXPANDED_STATUS_INFLICTS`、`canCardFitGearSlot`、`cardNameKey`
- `collectCardBonusTexts`、`collectExpandedCardModifiers`、`collectExpandedCardStatusInflictors`、`collectExpandedCardStatusOnHitTaken`、`computeCardAttackMultiplier`、`computeCardDefenseMultiplier`
- `computeCardDefenseReduction`、`getCardArtworkId`、`getCardArtworkPath`、`getCardById`、`getExpandedCardById`、`getExpandedMonsterCardDrop`
- `getOriginalCardExpandedStatusInflicts`、`isExpandedCard`、`listCardsByFilter`、`listExpandedCards`、`listExpandedGenericDropCards`、`normalizeCardSlot`
- `scoreCard`、`scoreCardSlots`、`socketCard`、`stripAllCards`、`transferCards`、`unsocketCard`

</details>

<details>
<summary>寶石（51）</summary>

- `FixedJewelStatKey`、`JEWEL_BASIC_SKILL_PREFIX`、`JEWEL_BREAK_DUST`、`JEWEL_COLORS`、`JEWEL_COLOR_META`、`JEWEL_COLOR_NAME_KEYS`
- `JEWEL_CRAFT_DUST_COST`、`JEWEL_CRAFT_KAFRA_COST`、`JEWEL_CRAFT_QUALITY_ODDS`、`JEWEL_DOUBLE_SOCKET_MIN_QUALITY`、`JEWEL_EASY_MODE_DROP_CHANCE`、`JEWEL_FIXED_STATS`
- `JEWEL_FIXED_STAT_LABELS`、`JEWEL_FIXED_STAT_TO_PLAYER_STAT`、`JEWEL_MIN_ITEM_TIER`、`JEWEL_SKILL_TABLE`、`JEWEL_TWO_HANDED_MULTIPLIER`、`JEWEL_UTILITY_LABELS`
- `JEWEL_VALUE_CURVES`、`JewelBaseJobId`、`JewelBreakResult`、`JewelColor`、`JewelColorMeta`、`JewelCraftResult`
- `JewelQuality`、`JewelSkillOwner`、`JewelSkillSpec`、`JewelSocketMutationResult`、`JewelStockMap`、`JewelUtilityKind`
- `ParsedJewel`、`breakJewels`、`canSocketJewelInSlot`、`craftJewel`、`formatJewelKey`、`formatJewelLabel`
- `formatJewelValue`、`getJewelBreakDust`、`getJewelRequiredJob`、`getJewelSocketCount`、`getJewelValue`、`isBasicRedJewel`
- `listCraftableJewelTemplates`、`makeBasicJewelWhat`、`parseJewelKey`、`resolveJewelSkillOwner`、`rollJewelQuality`、`scoreJewel`
- `scoreJewelSlots`、`socketJewel`、`unsocketJewel`

</details>

<details>
<summary>局內道具（21）</summary>

- `DAMAGE_POTION_QUALITY_POINTS`、`EXPANDED_RUN_ITEM_LIST`、`EXPANDED_RUN_ITEM_SPECS`、`ExpandedRunItemEffect`、`ExpandedRunItemSlot`、`ExpandedRunItemSpec`
- `RunItemDef`、`RunItemSlot`、`RunItemTooltipSlot`、`chestCardCopy`、`chestCost`、`chestItemEffectRange`
- `chestItemIcon`、`chestItemsByGroup`、`getRunItem`、`isBlessing`、`isElixir`、`isPotion`
- `runItemStatBonus`、`runItemTooltip`、`runItemsBySlot`

</details>

DONE
