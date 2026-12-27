import type { DamageFactors } from '../combat/damage-factors';
import type { CombatArea } from '../combat/combat-area';
import type { SkillPoint, SkillHitGroup } from '../combat/hit';

/** 將共用地面範圍用於首領預警。直線的 radius 代表長度。 */
export type BattleBossArea = CombatArea;

export const BattleBossAreaFx = {
  Wave: 'wave',
  WaveCone: 'wave_cone',
  WaveCross: 'wave_cross',
  WaveInner: 'wave_inner',
  DeepTideWave: 'deep_tide_wave',
  Sound: 'sound',
  Slash: 'slash',
  Gold: 'gold',
  GoldDrop: 'gold_drop',
  GoldDash: 'gold_dash',
  Dark: 'dark',
  ShadowSmoke: 'shadow_smoke',
  Blaze: 'blaze',
  BlazeCone: 'blaze_cone',
  BlazeLine: 'blaze_line',
  Wood: 'wood',
  WoodLine: 'wood_line',
  Peach: 'peach',
  PeachLine: 'peach_line',
  Flour: 'flour',
  Rose: 'rose',
  JadeLine: 'jade_line',
  InkBurst: 'ink_burst',
  Wash: 'wash',
  Charge: 'charge',
  Venom: 'venom',
  Shaman: 'shaman',
  ShamanLine: 'shaman_line',
  Seismic: 'seismic',
  Thunder: 'thunder',
  Arrows: 'arrows',
  Guards: 'guards',
} as const;

/** 依招式選擇命中時的地面特效。 */
export type BattleBossAreaFx = (typeof BattleBossAreaFx)[keyof typeof BattleBossAreaFx];

/** 首領投射物在世界座標上的起訖位置及播放時間。 */
interface BattleBossFlightFx {
  readonly x: number;
  readonly y: number;
  readonly targetX: number;
  readonly targetY: number;
  readonly radius: number;
  readonly durationMs: number;
}

/** 從地面落點向上播放的圖集特效，選擇性疊加同位置的 STR。 */
export interface MonsterGroundSprite {
  readonly scale: number;
  readonly playbackRate: number;
  readonly str?: { readonly id: string; readonly scale: number };
}

/** 以技能命中群組的原始身分累計浮字。不得複製以免切斷群組。 */
export type DamageNumberSeries = SkillHitGroup;

/** 保存一次已結算的傷害回饋，排程僅延後呈現。 */
export interface CombatDamageFeedback extends SkillPoint {
  /** 一次結算要拆成的顯示段數，不代表新的命中或觸發。 */
  readonly hitCount?: number;
  /** 僅累加同一施放群組對同一目標的實際傷害，不含視覺回音。 */
  readonly sumHits?: true;
  readonly type: 'damage';
  readonly amount: number;
  readonly crit: boolean;
  /** 同一次命中的暴擊階級。 */
  readonly critTier?: number;
  readonly isPlayerTarget: boolean;
  readonly targetDefId?: string;
  readonly numberSeries?: SkillHitGroup;
  readonly numberTargetId?: number;
  /** 累計浮字沿用這次命中已算出的屬性倍率判斷色票。 */
  readonly numberElementMult?: number;
  readonly numberFinishedAtMs?: number;
  readonly skillId: string;
  readonly element?: string;
  readonly status?: 'poison' | 'burn' | 'bleed';
  readonly part?: string;
}

/** 保存當下或延遲播放的音效。延遲技能音效只使用音量及播放上限。 */
export interface CombatSoundFeedback {
  readonly type: 'sfx';
  readonly sound: string;
  readonly volume?: number;
  readonly limit?: number;
  readonly minIntervalMs?: number;
  readonly voiceKey?: string;
  /** 已排入武器接觸批次的音效可在接觸後依此偏移起音。 */
  readonly afterContactMs?: number;
}

/** 戰鬥結算與首領演出共用的事件，保留命中群組身分。 */
export type CombatEvent =
  | CombatDamageFeedback
  | {
      /** 僅訓練場發送逐擊計算，傷害採用首領限制後的實際結算值。 */
      readonly type: 'training_hit';
      readonly atMs: number;
      readonly skillId: string;
      readonly trigger: 'normal' | 'echo' | 'auto' | 'card' | 'talent';
      readonly factors: DamageFactors;
      readonly sources?: Readonly<Record<string, number>>;
      readonly damage: number;
    }
  | { readonly type: 'damage_number_echo'; readonly series: DamageNumberSeries; readonly targetId: number }
  | { readonly type: 'player_avoid'; readonly blocked: boolean; readonly defId?: string }
  | { readonly type: 'life_drain'; readonly amount: number }
  | { readonly type: 'heal'; readonly x: number; readonly y: number; readonly amount: number }
  | { readonly type: 'shake'; readonly durationMs: number; readonly magnitude: number }
  | { readonly type: 'boss_cast'; readonly monsterId: number; readonly nameKey: string }
  | {
      readonly type: 'boss_area_fx';
      readonly area: BattleBossArea;
      readonly style: BattleBossAreaFx;
      /** 怪物的範圍效果與預警共用地面繪製層。 */
      readonly terrainOverlay?: true;
    }
  | (BattleBossFlightFx & { readonly type: 'boss_bubble' })
  | (BattleBossFlightFx & {
      readonly type: 'boss_festival_projectile';
      readonly monsterId: number;
      readonly height: number;
      readonly style: 'peach' | 'mochi';
      readonly spin: number;
    })
  | (BattleBossFlightFx & { readonly type: 'boss_ember'; readonly monsterId: number; readonly height: number; readonly style?: 'shaman' })
  | {
      readonly type: 'fx';
      readonly x: number;
      readonly y: number;
      readonly radius: number;
      readonly fx: string;
      readonly strKey?: string;
      /** 近戰接觸前播放，時長由武器接觸排程決定。 */
      readonly beforeMeleeContact?: true;
      /** 怪物的落點效果須在地形上方顯示。 */
      readonly terrainOverlay?: true;
      readonly sprite?: string;
      readonly spriteOptions?: { readonly scale: number; readonly playbackRate: number };
      readonly groundSprite?: MonsterGroundSprite;
      readonly angle?: number;
      readonly durationMs?: number;
      readonly targetX?: number;
      readonly targetY?: number;
      /** 刺客分身的落腳點、來源與攻擊朝向。畫面只使用模擬器已選定的目標。 */
      readonly assassinEcho?: {
        readonly lane: 'left' | 'right' | 'red';
        readonly x: number;
        readonly y: number;
        readonly fromX: number;
        readonly fromY: number;
        readonly windingMs?: number;
        /** 八方音速用零起算的連斬順序安排刀光與打擊層次。 */
        readonly strikeIndex?: number;
        readonly finale?: true;
      };
      /** 依實際攻擊順序排列的世界落點。只供多點特效重建路徑。 */
      readonly points?: readonly { readonly x: number; readonly y: number }[];
    }
  | CombatSoundFeedback
  | {
      readonly type: 'monster_spawn';
      readonly monsterId: number;
      readonly defId: string;
      readonly tier: 'normal' | 'mini' | 'mvp';
      readonly elite: boolean;
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly type: 'monster_die';
      readonly monsterId: number;
      readonly defId: string;
      readonly tier: 'normal' | 'mini' | 'mvp';
      readonly x: number;
      readonly y: number;
    }
  | {
      readonly type: 'boss_announce';
      readonly defId: string;
      readonly tier: 'mini' | 'mvp';
      readonly x: number;
      readonly y: number;
    }
  | { readonly type: 'boss_enrage'; readonly monsterId: number; readonly defId: string }
  | { readonly type: 'combo_tier'; readonly tier: number; readonly count: number }
  | { readonly type: 'revive'; readonly x: number; readonly y: number; readonly revivesLeft: number };
