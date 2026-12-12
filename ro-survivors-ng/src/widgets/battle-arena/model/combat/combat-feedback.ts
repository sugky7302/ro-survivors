import type { SkillHitGroup, SkillPoint } from '../skills/skill-host-values';

/** 保存一次已結算的傷害回饋，排程僅延後呈現。 */
export interface CombatDamageFeedback extends SkillPoint {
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
}
