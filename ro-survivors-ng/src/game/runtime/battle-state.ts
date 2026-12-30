import type { BattlePlayerState } from '../characters/player-state';
import type { BattleProjectileState, BattleZoneState } from '../combat/area-state';
import type { BattleComboState } from '../combat/combo-state';
import type { DifficultyConfig } from '../difficulty/difficulty.types';
import type { BattleLootLedger, BattlePickupState, BattleVendingState } from '../loot/pickup-state';
import type { BattleEndlessState } from '../modes/endless-tower/endless-state';
import type { BattleMonsterState } from '../monsters/monster-state';
import type { BattlePetState } from '../pets/pet-state';
import type { SceneFrame } from '../presentation/frame';
import type { BattlePickerState } from '../progression/picker-state';
import type { RunCheatState } from '../saves/run-session/run-snapshot';
import type { MirrorImage } from '../skills/mirror-image';
import type { BattleSkillDamageEntry } from '../skills/skill-state';
import type { BattleWaveState } from '../spawning/wave-state';
import type { BattleMapBounds, BattlePhase } from './battle-input';
import type { BattleSummary } from './battle-summary';

/** 提供渲染、操作與結算所需的當前戰況唯讀狀態。 */
export interface BattleState extends SceneFrame {
  /** 試玩房的剩餘敵人、機關與過門狀態。一般出征不提供。 */
  readonly roomCombat?: Readonly<import('./room-combat-state').RoomCombatState>;
  readonly cheat?: RunCheatState;
  /** 新開局啟用。舊快照和舊重播省略。 */
  readonly overflowRules?: true;
  /** 本局使用依完整職系組成的升級選卡池。 */
  readonly skillPoolRules?: true;
  /** 本局使用調降後的前期經驗門檻。 */
  readonly earlyExpRules?: true;
  /** 本局一般生成與獸潮從整關怪物聯集抽（原作 mixPool）。舊快照和舊重播省略。 */
  readonly stageMixPoolRules?: true;
  /** 本局使用 1.4 原作遭遇（獸人村、迷宮的原生物種組合）。舊快照省略。 */
  readonly nativeEncounterRules?: true;
  /** 本局套用原作怪物縮放（`g.damage` 爬升、`mobHp`、`mobAtk`）。舊快照和舊重播省略。 */
  readonly monsterScalingRules?: true;
  /** 本局投射物目標數為同時瞄準的不同敵人數（原作 `Gt.fire`）。舊快照和舊重播省略。 */
  readonly projectileTargetsRules?: true;
  /** 本局標準多目標技能使用獨立目標數加成。舊局省略。 */
  readonly multiTargetRules?: true;
  /** 保存三段計時與等級雙防的版本，供塔樓重播各自還原。 */
  readonly phasedSkills?: 1;
  readonly monsterDefenseRules?: 1;
  /** 保存職業專屬 MVP 倍率，舊場次缺省時沿用首領通用倍率。 */
  readonly mvpSkillRules?: 1;
  /** 啟用時凱阿希在非致死受擊結算後回血。 */
  readonly kaahiPostHitHealRules?: 1;
  /** 只有啟用預警反擊的場次才將離開傷害區視為還擊踢觸發條件。 */
  readonly dodgeCounterRules?: 1;
  /** 保存拳聖光環脈衝與流星追擊版本，舊場次缺省時沿用原規則。 */
  readonly starSkillRules?: 1;
  /** 依快照或重播版本決定天賦分組與技能成長規則。 */
  readonly talentGrowthRules?: 1;
  /** 重播依錄製時的職業卡池規則抽牌。 */
  readonly officialTalents?: 1;
  /** 目前場次啟用技能原子程式。 */
  readonly skillAtomsRules?: 1 | 2 | 3 | 4;
  /** 啟用逐關爬升、原作取整及最終 MVP 登場規則。 */
  readonly stageRampRules?: true;
  /** 場次使用新版傷害藥水倍率，供錄製重播保存。 */
  readonly damagePotionRules?: true;
  /** 本局寶箱重抽只從寶箱池抽（新規則）。缺少欄位時沿用舊行為。 */
  readonly chestRerollRules?: true;
  /** 本局以 HP 是否全滿決定能否拾取肉，供重播保存。 */
  readonly meatPickupRules?: true;
  /** 本局套用「首領不是必掉裝備」的機率上限。舊快照與舊重播省略。 */
  readonly bossLootRules?: true;
  /** 本局使用 1.4.0 的單機平衡與掉落規則。 */
  readonly standaloneBalanceRules?: true;
  readonly combatBalanceRules?: true;
  readonly dynamicLevelRules?: true;
  /** 本局怪物與首領依怪物等級曲線動態計算。取代 dynamicLevelRules；舊快照省略。 */
  readonly monsterLevelRules?: true;
  /** 啟用時本局使用擴充遭遇的新裝備掉落表。 */
  readonly expansionGearRules?: true;
  /** 本局使用部位詞綴。未設定時沿用舊池。 */
  readonly affixPoolRules?: 1 | 2;
  /** 本局一般掉落使用 T1～T7 詞綴階級；舊續玩與舊重播為 false。 */
  readonly affixTierRules?: true;
  /** 本局掉落帶裝備效果。舊快照省略時不產生效果。 */
  readonly gearEffectRules?: 1 | 2;
  /** 已穿戴裝備的效果 ID，供 HUD 顯示。 */
  readonly gearEffectIds?: readonly string[];
  /** 效果的冷卻、計時、計數與累計觸發次數。 */
  readonly gearEffectState?: import('../equipment/gear-effects/gear-effect-state').GearEffectState;
  /** 本局使用有效等級詞綴。 */
  readonly skillLevelAffixRules?: true;
  /** 本局讓原作 0 傷害技能不套用退回傷害。舊快照與舊重播省略。 */
  readonly zeroDamageSkillRules?: true;
  readonly deadTargetMultiHitRules?: true;
  readonly phase: BattlePhase;
  readonly difficulty: DifficultyConfig;
  readonly autoPick?: boolean;
  readonly autoChest?: boolean;
  readonly mapBounds: BattleMapBounds;
  readonly player: BattlePlayerState;
  readonly pet?: BattlePetState;
  readonly monsters: readonly BattleMonsterState[];
  /** 過場演員供場景渲染，與可受傷的戰鬥怪物分開。 */
  readonly storyActor?: BattleMonsterState;
  readonly mirrorImage?: Readonly<MirrorImage>;
  readonly vendingMachines?: readonly BattleVendingState[];
  readonly projectiles: readonly BattleProjectileState[];
  readonly zones: readonly BattleZoneState[];
  readonly pickups: readonly BattlePickupState[];
  readonly combo: BattleComboState;
  readonly wave: BattleWaveState;
  readonly loot: BattleLootLedger;
  readonly damageLog: readonly BattleSkillDamageEntry[];
  readonly pendingPicker: BattlePickerState | null;
  readonly summary: BattleSummary | null;
  readonly endless?: BattleEndlessState;
}
