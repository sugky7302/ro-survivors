import type { KnightTrial } from '../talents/knight-trial';
import type { PerkId } from '../achievements/achievement-catalog.schema';
import type { AchievementProgress } from '../achievements/achievement.types';
import type { CardStatusInflictModifier } from '../cards/card-modifiers.rules';
import type { Character } from '../characters/character.types';
import type { WornCosmetics } from '../cosmetics/cosmetics.types';
import type { DifficultyConfig } from '../difficulty/difficulty.types';
import type { AccountStash } from '../inventory/account-stash';
import type { TowerProgress } from '../modes/endless-tower/tower.types';
import type { Hunt } from '../modes/expedition/hunt';
import type { MonsterTier } from '../monsters/monster.constants';
import type { PetCollection } from '../pets/pet.types';
import type { StoryController } from '../story/story-runtime';
import type { BattleMapBounds } from './battle-input';

/** 僅供整合測試使用的初始技能覆寫設定（不影響正式遊戲流程）。 */
export type BattleTestInitialSkill =
  | string
  | { readonly id: string; readonly level?: number };

/** 僅供整合測試使用的怪物生成規格（不影響正式遊戲流程）。 */
export interface BattleTestMonsterSpec {
  readonly defId: string;
  readonly x: number;
  readonly y: number;
  readonly hp?: number;
  readonly elite?: boolean;
  readonly tier?: MonsterTier;
  readonly isT3Unit?: boolean;
  readonly bornAtSec?: number;
  readonly statuses?: Partial<{
    readonly poisonMs: number;
    readonly poisonStacks: number;
    readonly poisonDps: number;
    readonly burnMs: number;
    readonly burnDps: number;
    readonly bleedMs: number;
    readonly bleedDps: number;
    readonly slowMs: number;
    readonly slowFactor: number;
    readonly stunMs: number;
    readonly freezeMs: number;
    readonly petrifyMs: number;
    readonly sleepMs: number;
    readonly curseMs: number;
    readonly silenceMs: number;
    readonly vulnMs: number;
    readonly vulnMult: number;
    readonly markedMs: number;
    readonly preyMs: number;
    readonly detectMarkMs: number;
    readonly detectMarkValue: number;
    readonly signumMs: number;
    readonly signumValue: number;
    readonly signumBurst: number;
  }>;
}

/** 設定單局的角色與規則。劇情局在開局或還原時須提供該局專用的控制器。 */
export interface BattleInitConfig {
  /** 房間制試玩由選門推進，停用原關卡的計時波次與選卡。 */
  readonly roomTrial?: true;
  /** 本次遠征的據點樓層。只影響場景和房間配置，不提高區域難度。 */
  readonly roomFloor?: number;
  /** 結算時查詢本區曾嘗試精煉的實例，失敗但累積保底的裝備也要保留。 */
  readonly roomSmithAttempts?: ReadonlySet<string>;
  /** 新版普隆德拉一般遠征使用 15 分鐘腳本，續玩以存檔為準。 */
  readonly firstExpedition?: boolean;
  /** 首張遠征與狩獵掉裝採計裝備尋寶的版本。續玩缺省表示原規則。 */
  readonly fieldDiscoveryRules?: 1;
  /** 新遠征使用三段計時。舊重播與續玩以存檔旗標為準。 */
  readonly phasedSkills?: boolean;
  /** 舊場次即使已套用怪物等級縮放，也不追溯套用等級雙防。 */
  readonly monsterDefenseRules?: boolean;
  /** 保存職業專屬 MVP 倍率，舊場次缺省時沿用首領通用倍率。 */
  readonly mvpSkillRules?: boolean;
  /** 啟用時凱阿希在非致死受擊結算後回血。 */
  readonly kaahiPostHitHealRules?: boolean;
  /** 只有啟用預警反擊的場次才將離開傷害區視為還擊踢觸發條件。 */
  readonly dodgeCounterRules?: boolean;
  /** 保存拳聖光環脈衝與流星追擊版本，舊場次缺省時沿用原規則。 */
  readonly starSkillRules?: boolean;
  /** 依快照或重播版本決定天賦分組與技能成長規則。 */
  readonly talentGrowthRules?: boolean;
  readonly expeditionPlan?: import('../equipment/loadouts/expedition-pool').ExpeditionPlan;
  /** 開發試玩使用首級限定卡與四分鐘結算，波次仍由正式關卡供應。 */
  readonly gunpowderBashTrial?: true;
  /** 正式狩獵入口提供職業限定的局內天賦。 */
  readonly officialTalents?: true;
  /** 只由騎士試玩入口指定局內試玩卡。 */
  readonly knightTalentTrial?: KnightTrial;
  /** 指定開發模式可抽取的一張刺客卡。 */
  readonly assassinTrial?: import('../talents/assassin-trials').AssassinTrialId;
  /** 試玩只抽出開場指定的一張巫師天賦。 */
  readonly wizardTalentsTrial?: import('../talents/wizard-trial').WizardTrialTalent;
  /** 僅用於訓練複本。固定目標取代波次，停用擊殺結算與通關。 */
  readonly training?: true;
  /** 舊重播和舊快照直接指定 false。 */
  readonly overflowRules?: boolean;
  /** 供續玩指定 S2 技能池。缺少時由新局的關卡與擴充設定決定。 */
  readonly secondJobSkillRules?: boolean;
  /** 舊快照及舊重播指定 false，保留開局時的選卡規則。 */
  readonly skillPoolRules?: boolean;
  /** 舊續玩與舊重播指定 false，使用原作經驗曲線。 */
  readonly earlyExpRules?: boolean;
  /** 舊續玩與舊重播指定 false，沿用逐波怪物池。 */
  readonly stageMixPoolRules?: boolean;
  /** 新局使用 1.4 原作遭遇；舊續玩與重播為 false。 */
  readonly nativeEncounterRules?: boolean;
  /** 新局套用原作的怪物縮放（`g.damage` 爬升、`mobHp`、`mobAtk`）；舊續玩與舊重播為 false。 */
  readonly monsterScalingRules?: boolean;
  /** 新局：投射物目標數＝同時瞄準的不同敵人數；舊續玩與舊重播為 false。 */
  readonly projectileTargetsRules?: boolean;
  /** 新局預設啟用獨立目標數。舊續玩與重播明確關閉。 */
  readonly multiTargetRules?: boolean;
  /** 缺省的新局啟用原子，續玩及重播由各自版本指定。 */
  readonly skillAtomsRules?: boolean | 1 | 2 | 3 | 4;
  /** 啟用逐關爬升、原作取整及最終 MVP 登場規則。 */
  readonly stageRampRules?: boolean;
  /** 特殊副本新局加入兩位挑戰首領。舊續玩明確關閉。 */
  readonly arenaChallengeRules?: boolean;
  /** 輸出 `char_exp` 除錯事件（作弊局一律輸出）。 */
  readonly debugEvents?: boolean;
  /** 舊續玩與重播傳入 false。新場次預設使用新版倍率。 */
  readonly damagePotionRules?: boolean;
  /** 寶箱重抽是否使用新規則；舊續玩與舊重播為 false。 */
  readonly chestRerollRules?: boolean;
  /** 舊續玩與舊重播指定 false，沿用原作首領必掉的高難度飽和規則。 */
  readonly bossLootRules?: boolean;
  /** 由新局啟用，續玩與重播依各自保存的旗標。 */
  readonly standaloneBalanceRules?: boolean;
  /** 啟用 2.6.0 戰鬥平衡：升級卡增傷、地面技能全範圍命中、拳刃修練與捨命攻擊新數值。 */
  readonly combatBalanceRules?: boolean;
  /** 新局：通關後的關卡依角色等級調整怪物強度；續玩依快照旗標，舊重播為 false。 */
  readonly dynamicLevelRules?: boolean;
  /** 新局：怪物與首領依角色等級與關卡最低等級動態計算；續玩依快照旗標，舊重播為 false。 */
  readonly monsterLevelRules?: boolean;
  /** 只供校準腳本使用：覆寫關卡的怪物等級校準倍率，不寫入快照。 */
  readonly levelCalibrationOverride?: { readonly hp: number; readonly damage: number };
  /** 新局使用擴充遭遇的新裝備掉落表。續玩與重播依紀錄版本決定。 */
  readonly expansionGearRules?: boolean;
  /** 缺省使用版 2；續玩及重播依保存版本指定，未錄製效果時用 false。 */
  readonly gearEffectRules?: boolean | 1 | 2;
  /** 續玩時還原的裝備效果 ID。 */
  readonly gearEffectIds?: readonly string[];
  /** 續玩時還原的效果狀態。 */
  readonly gearEffectState?: import('../equipment/gear-effects/gear-effect-state').GearEffectState;
  /** 新局預設啟用部位詞綴，續玩及重播傳入錄製版本。 */
  readonly affixPoolRules?: 1 | 2 | boolean;
  readonly affixTierRules?: boolean;
  /** 續玩或重播可關閉未錄製的有效等級詞綴規則。 */
  readonly skillLevelAffixRules?: boolean;
  /** 續玩或重播使用錄製的入場裝備。 */
  readonly affixLoadout?: import('../saves/loadout-record').LoadoutRecord;
  /** 舊續玩與舊重播指定 false，dmgBase 0 的技能沿用舊版 14 點基礎傷害。 */
  readonly zeroDamageSkillRules?: boolean;
  readonly deadTargetMultiHitRules?: boolean;
  /** 新局預設在滿 HP 時保留肉。舊續玩與舊重播傳入 false。 */
  readonly meatPickupRules?: boolean;
  /** 舊有續玩快照要求保留原技能修飾規則。 */
  readonly forgeSkillRules?: boolean;
  readonly character: Character;
  readonly stash: AccountStash;
  readonly stageId: string;
  readonly hunt?: Hunt;
  /** 新狩獵、巢穴與訓練啟用必要階段及有主召喚。舊局維持開局規則。 */
  readonly bossPhaseRules?: 1;
  readonly difficulty: DifficultyConfig;
  readonly isStory?: boolean;
  /** 劇情局在模擬步內交付擊殺。控制器只屬於本局，不寫入快照。 */
  readonly storyController?: StoryController;
  readonly useIncense?: boolean;
  readonly pets?: PetCollection;
  readonly wornCosmetics?: WornCosmetics;
  readonly achievementProgress?: AchievementProgress;
  readonly activePerks?: readonly PerkId[];
  readonly mapBounds?: BattleMapBounds;
  /** 無盡之塔起始樓層（僅 stageId === 'endless' 時生效）。 */
  readonly towerStartFloor?: number;
  /** 無盡之塔本角色已解鎖最高樓層上限（僅 stageId === 'endless' 時生效）。 */
  readonly towerMaxFloor?: number;
  /** 樓層模式（原作 `endless.preset !== null` / `mode:"floors"`）：true=「Por pisos」按樓層開始，false/未設=無盡波次模式。 */
  readonly towerFloorsMode?: boolean;
  /** 無盡之塔永久強化與預設技能快照（僅 stageId === 'endless' 時生效）。 */
  readonly towerProgress?: TowerProgress;
  /** 選用：塔連擊時間縮短秒數（預設 0，即原作 2026-12-02 bundle 的 `tS = 3` 秒；供連擊詛咒縮短測試與擴充）。 */
  readonly towerComboDecayReductionSec?: number;
  /** 選用：本局基礎種子（樓層模式抽卡固定種子 = seed ^ Math.imul(floor, 2654435761)）。未設定時以 0 為基礎。 */
  readonly seed?: number;
  /** 啟用擴充內容（預設 false，確保既有測試與原作黃金值不變；戰鬥頁開局時由 ExpandedContentSetting 傳入）。 */
  readonly expandedContent?: boolean;
  /** 僅供既有鉤子測試建立已選卡片效果，正式對局不從角色配點取得效果。 */
  readonly testInitialTalentEffects?: Readonly<Record<string, number>>;
  /** 僅供整合測試指定角色開場主動技能（未設定時不影響正式遊戲）。 */
  readonly testInitialSkills?: readonly BattleTestInitialSkill[];
  /** 僅供整合測試注入擴充狀態施加詞綴（未設定時僅依裝備擴充卡片彙整）。 */
  readonly testStatusInflictors?: readonly CardStatusInflictModifier[];
  /** 測試可注入 [0, 1) 的亂數。若要保存狩獵快照，亂數流必須支援 capture。 */
  readonly rng?: () => number;
}
