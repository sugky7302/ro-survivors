import { skillCastVolume } from '../../../battle-skill-audio';
import type { DedicatedSkillCast } from '../../dedicated-skill-cast';
import type { LineageDedicatedCastInput } from '../../skill-execution-host';
import { getEffectVal, mergeSkillHitFlags } from '../../rules/skill-values';
import { findStrongestTarget } from './strongest-target';

/** 將原有專屬入口的資料與共用查詢交給系譜。查詢只在處理器使用時執行。 */
export function withLineageCastHelpers(
  cast: (input: LineageDedicatedCastInput) => boolean,
): DedicatedSkillCast {
  return (input) => cast({
    ...input,
    effectValue: (key, fallback) => getEffectVal(input.spec, key, input.eff.effectRank, fallback),
    castVolume: skillCastVolume,
    mergeHitFlags: mergeSkillHitFlags,
    strongestTarget: (reach) => findStrongestTarget(input.host, reach),
  });
}
