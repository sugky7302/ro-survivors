import type { ActiveSkillSpec, SkillHitFlags } from './skill-specs.schema';
import type { computeEffectiveSkillMod } from './skill-modifiers';
import type { SkillExecutionHost, SkillGroundCast } from './skill-execution-host';

/** 已準備的專用技能施放資料，包含當步的施放者及已鎖定區域。 */
interface DedicatedSkillCastContext {
  readonly spec: ActiveSkillSpec;
  readonly eff: ReturnType<typeof computeEffectiveSkillMod>;
  readonly rawDamage: number;
  readonly hitFlags: SkillHitFlags;
  readonly host: SkillExecutionHost;
  readonly rank: number;
  readonly groundCast?: SkillGroundCast;
  readonly ie: (key: string) => number;
  readonly durMs: (baseSec: number) => number;
  readonly groundDurFactor: number;
  readonly deityRank: number;
  readonly areaX: number;
  readonly areaY: number;
}

/** 執行一項已辨識的專用技能。未能完成施放時回傳 false。 */
export type DedicatedSkillCast = (context: DedicatedSkillCastContext) => boolean | null;
