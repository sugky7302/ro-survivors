# T23 第四批天賦、難度與狀態效果

2026-12-13。路徑以 `ro-survivors-ng/` 為準。其餘工作見 [TASK.md](TASK.md)。

## 程式位置

| 領域 | 資料與規則 | 舊版入口 | 對外轉匯 |
| --- | --- | --- | --- |
| [天賦](../../ro-survivors-ng/src/game/talents/index.ts) | `talents`、`talent-branches`、`second-job-talents` 與[配點規則](../../ro-survivors-ng/src/game/talents/talent.rules.ts) | [entities/talent](../../ro-survivors-ng/src/entities/talent/index.ts) | [`@game/skills`](../../ro-survivors-ng/src/game/skills/index.ts) |
| [難度](../../ro-survivors-ng/src/game/difficulty/index.ts) | `difficulty` 與[詞條、獎勵、掉落規則](../../ro-survivors-ng/src/game/difficulty/difficulty.rules.ts) | [entities/difficulty](../../ro-survivors-ng/src/entities/difficulty/index.ts) | [`@game/stages`](../../ro-survivors-ng/src/game/stages/index.ts) |
| [狀態效果](../../ro-survivors-ng/src/game/combat/status-effects/index.ts) | `expanded-statuses`、`monster-status-attacks` 與[抗性、施加及步進規則](../../ro-survivors-ng/src/game/combat/status-effects/status-effect.rules.ts) | [entities/status-effect](../../ro-survivors-ng/src/entities/status-effect/index.ts) | [`@game/monsters`](../../ro-survivors-ng/src/game/monsters/index.ts) |

- 天賦的職業識別碼來自 `game/jobs/job.constants.ts`。已移除 `entities/job/@x/talent.ts` 與對應例外。天賦樹及模擬器繼續使用舊入口。`talent-text-keys.ts` 只回傳語系鍵。
- 難度儲存鍵維持 `ro-survivors.difficulty.v1`。[儲存服務](../../ro-survivors-ng/src/web/adapters/difficulty/difficulty.repository.ts)負責存取瀏覽器。戰鬥基準和裝備效果量測直接讀取遊戲核心的預設難度。
- 狀態效果使用呼叫端提供的目標資料。[戰鬥模擬器](../../ro-survivors-ng/src/game/runtime/battle-player-statuses.ts)傳入單局亂數。遊戲核心不持有畫面或計時器。

## 公開入口與初始載入

`tsconfig.json` 維持原有八個精確的領域別名。三個獨立目錄各有 `index.ts`，舊入口只轉匯原本提供的名稱。[架構檢查](../../ro-survivors-ng/scripts/check-boundaries.mjs)逐一限定目標。[反例測試](../../ro-survivors-ng/scripts/check-static-data.test.mjs)涵蓋根入口、跨模組相對路徑、深層匯入及已移除的職業例外。最後一個使用端切換後，由 T51 移除舊入口與登記。

| 正式建置的轉匯方式 | 初始檔案 | 預估傳輸量 |
| --- | ---: | ---: |
| 三者都從 `@game` 轉匯 | 1.43 MB | 258.28 kB |
| 天賦從角色入口轉匯，難度從關卡入口轉匯，狀態效果從怪物入口轉匯 | 1.41 MB | 254.26 kB |
| 最終採用技能、關卡、怪物三個入口 | 919.07 kB | 207.28 kB |

正式建置的延遲載入檔案包含全部 1,494 個原有天賦識別碼。首頁主檔只引用獵鷹判定用的 `hunter.0.blitz`，沒有包含這批節點的名稱鍵。

## 資料與測試

- 六份 JSON 和六份 JSON Schema 與搬移前逐位元組相同。`docs/data-baseline.json` 只更改九筆來源路徑。91 組資料指紋的識別碼、筆數和雜湊均相同。`scripts/data-localization-exceptions.json` 同步更新天賦路徑。
- [天賦測試](../../ro-survivors-ng/src/game/talents/talent.rules.spec.ts)核對 23 個職業的血統與階級、1,494 個原有節點和 4 個二轉擴充節點。學習、開局及修飾技能須符合技能目錄。普攻和兩種元素修飾使用類別識別碼。
- [難度測試](../../ro-survivors-ng/src/game/difficulty/difficulty.rules.spec.ts)核對四個 Tier 3 詞條的 16 種組合。設定經 JSON 往返後須保留遮罩。簡易模式須清除全部詞條。
- [狀態測試](../../ro-survivors-ng/src/game/combat/status-effects/status-effect.spec.ts)核對九種狀態與 36 種一般怪物的攻擊來源及施加方向。

## 回歸結果

`pnpm run check` 通過。架構檢查涵蓋 1,258 個來源檔與 4,964 條本機依賴。60 份 JSON 及 Schema、91 組指紋、14,452 個語系鍵、359 項核心測試、33 項工具測試、正式建置與 5,069 項 Angular 測試均通過。41 項既有測試移至 Node，新增 4 項核心測試。另跑 `pnpm exec tsc --noEmit -p tsconfig.spec.json` 與 `node --test scripts/*.test.mjs`，型別檢查及全部 56 項工具測試通過。

七組戰鬥事件及快照、[劇情](measurements/story.json)、5,400 筆裝備評分樣本與 560 場裝備效果短程模擬均符合原基準。

```bash
node scripts/battle-arena-baseline.mjs
node qa/battle-story-profile.mjs
node scripts/measure-gear-score.mjs --samples 5400 --format json
node scripts/measure-gear-effects.mjs --seeds 5 --seconds 1
node qa/battle-density-profile.mjs ../docs/battle-fsd-split/measurements/density.json
```

[四組密度](measurements/density.json)的事件、快照、投射物與敵人數符合基準。首次量測與另一輪檢查重疊，1,500 隻敵人的第三次 p95 為 17.23 ms。完整檢查結束後單獨重測，三次 p95 分別為 4.93、4.90、4.91 ms，共 0 步超過 16.67 ms。環境為 Apple M1 Pro、Node v26.13.0。這些數據只涵蓋模擬步進，未計入瀏覽器繪製。

## 舊入口匯出清單

TypeScript 比對三個舊入口的匯出名稱、種類與型別簽章，共 119 項相符。

<details>
<summary>天賦（45）</summary>

- `SPEC_RESET_KAFRA_COST`、`TALENT_BRANCHES_BY_JOB`、`TALENT_CATALOG`、`TALENT_JOB_META`、`TALENT_MIN_COLUMNS`
- `TALENT_POINTS_PER_ROW`、`TALENT_RANK_POINT_CAPS`、`TalentAllocationMap`、`TalentBranchDefinition`、`TalentJobMeta`
- `TalentNodeDefinition`、`TalentSkillMod`、`TalentSpecResetResult`、`TalentStartSkill`、`allocateTalent`
- `canAllocateTalent`、`canDeallocateTalent`、`deallocateTalent`、`getBranchSpentPoints`、`getConflictingPath`
- `getJobBranches`、`getJobLineage`、`getJobTalents`、`getPrerequisiteIds`、`getRemainingTalentPoints`
- `getSpentPointsFromRow`、`getTalentById`、`getTalentDescription`、`getTalentPointsBudget`、`getTalentTreeColumns`
- `getTotalSpentPoints`、`hasInvalidJobOrOverBudget`、`hasNoPathConflict`、`isAllocationTreeValid`、`isSecondJobTalent`
- `meetsPrerequisites`、`meetsRowRequirement`、`meetsSpecConstraint`、`resetJobTalents`、`resetSpecialization`
- `sanitizeTalentAllocations`、`talentBranchKey`、`talentDescriptionKey`、`talentNameKey`、`talentRowRequirement`

</details>

<details>
<summary>難度（29）</summary>

- `BinaryFlag`、`DEFAULT_DIFFICULTY`、`DIFFICULTY_BANK_CAP`、`DIFFICULTY_PACE_OPTIONS`、`DIFFICULTY_PICK_RANGE`
- `DIFFICULTY_SLIDERS`、`DIFFICULTY_STORAGE_KEY`、`DifficultyConfig`、`DifficultyPace`、`DifficultySliderDefinition`
- `DifficultySliderKey`、`EASY_DIFFICULTY_PRESET`、`EASY_MODE_REWARD_FACTOR`、`MAX_SOLO_REWARD_MULT`、`TIER3_MODIFIERS`
- `TIER3_MODIFIER_MIN_STAGE_TIER`、`TIER3_MODIFIER_STEP_BONUS`、`Tier3ModifierDefinition`、`Tier3ModifierKey`、`applyEasyPreset`
- `calculateBaseRewardMult`、`calculateFinalDropMult`、`clearTier3Modifiers`、`countTier3Modifiers`、`encodeTier3ModifierMask`
- `getSliderByKey`、`getSliderMax`、`normalizeDifficulty`、`scaleByTier3Modifiers`

</details>

<details>
<summary>狀態效果（45）</summary>

- `ActiveStatusInstance`、`AggregatedStatusModifiers`、`EXPANDED_STATUS_CATALOG`、`EXPANDED_STATUS_IDS`、`ExpandedStatusDefinition`
- `ExpandedStatusId`、`HARD_CC_IMMUNITY_SEC`、`MONSTER_STATUS_ATTACKS`、`MONSTER_STATUS_ATTACK_LIST`、`MonsterStatusAttack`
- `STATUS_DOT_INTERVAL_SEC`、`STATUS_LABEL_KEYS`、`STATUS_RESISTANCE_CAP_STAT`、`StatusApplicationParams`、`StatusApplicationResult`
- `StatusDirection`、`StatusDotConfig`、`StatusEffectCategory`、`StatusImmunityProfile`、`StatusImmunityReason`
- `StatusImmunityResult`、`StatusModifierConfig`、`StatusRejectionReason`、`StatusStatWeights`、`StatusTargetElement`
- `StatusTargetRace`、`StatusTargetStats`、`StatusTargetTier`、`StatusTickResult`、`applyDamageToActiveStatuses`
- `checkStatusImmunity`、`computeStatusChanceResistance`、`computeStatusDurationResistance`、`computeStatusDurationSec`、`computeStatusStatModifiers`
- `deriveMonsterStatusStats`、`evaluateStatusApplication`、`getExpandedStatus`、`getMonsterStatusAttack`、`isExpandedStatusDirection`
- `isHardCcStatus`、`isImmuneToStatus`、`listExpandedStatuses`、`listMonsterStatusAttacks`、`tickActiveStatus`

</details>

DONE
