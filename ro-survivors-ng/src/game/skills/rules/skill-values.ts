import type { ActiveSkillSpec, SkillHitFlags } from '../skill-specs.schema';

/** 取得技能某個自定義效果值（如 endure 減傷、heal 治療量、provoke 易傷） */
export function getEffectVal(spec: ActiveSkillSpec, key: string, effectRank: number, fallback: number): number {
  const found = spec.effects?.find((e) => e.key === key);
  if (!found) return fallback;
  const raw = found.base + found.step * effectRank;
  return found.max !== undefined ? Math.min(found.max, raw) : raw;
}

/** 合併技能預設 hit 與天賦 `mod.hit` 命中旗標 */
export function mergeSkillHitFlags(
  base: SkillHitFlags | undefined,
  talentHit: SkillHitFlags | undefined,
  extra?: SkillHitFlags,
): SkillHitFlags {
  const out: Record<string, number | boolean | string | undefined> = {};
  for (const src of [base, talentHit, extra]) {
    if (!src) continue;
    for (const [k, v] of Object.entries(src)) {
      if (v === undefined) continue;
      if (typeof v === 'number' && typeof out[k] === 'number') {
        out[k] = (out[k] as number) + v;
      } else {
        out[k] = v;
      }
    }
  }
  return out;
}

/** 原作 Mn.finalCastTime 在技能第 1 級的 Tp 數值。 */
export function skillBaseCastTime(spec: ActiveSkillSpec): number {
  switch (spec.id) {
    case 'fire_wall': return 2;
    case 'thunderstorm':
    case 'soul_strike':
    case 'aqua_benedicta': return 1;
    case 'decrease_agi': return 1.5;
    default: return spec.castTime;
  }
}
