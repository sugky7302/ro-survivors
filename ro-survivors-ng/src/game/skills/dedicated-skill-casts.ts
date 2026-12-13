import { lookupCast } from './casts/registry';
import type { ActiveSkillSpec, SkillHitFlags } from './skill-specs.schema';
import { queryTalentExt } from '../characters/stats/compute-battle-stats';
import type { SkillExecutionHost, SkillGroundCast } from './skill-execution-host';
import { computeEffectiveSkillMod } from './skill-modifiers';
import type { DedicatedSkillCast } from './dedicated-skill-cast';
import { supportSkillCasts } from './support-skill-casts';
import { movementSkillCasts } from './movement-skill-casts';
import { merchantSkillCasts } from './merchant-skill-casts';
import { groundSkillCasts } from './ground-skill-casts';
import { falconSkillCasts } from './falcon-skill-casts';

/** 依技能識別碼查找客製施放。 */
const dedicatedCasts: Readonly<Partial<Record<string, DedicatedSkillCast>>> = {
  ...supportSkillCasts,
  ...movementSkillCasts,
  ...merchantSkillCasts,
  ...groundSkillCasts,
  ...falconSkillCasts,
};


/**
 * 執行所有客製化 `onFire` / 專屬技能行為（涵蓋全部 52 個 custom `ba`/`x9` 技能與所有技能內 `ie()` 查詢）。
 * 若非特化技能則回傳 `null`，交由通用技能執行流程處理。
 */
export function executeDedicatedSkill(
  spec: ActiveSkillSpec,
  eff: ReturnType<typeof computeEffectiveSkillMod>,
  rawDamage: number,
  hitFlags: SkillHitFlags,
  host: SkillExecutionHost,
  rank: number,
  groundCast?: SkillGroundCast,
): boolean | null {
  const ie = (key: string): number => queryTalentExt(host.derived, key);
  const durMs = (baseSec: number): number => Math.round(baseSec * 1000 * eff.durationFactor);
  const groundDurFactor = 1 + ie('groundDur');
  const deityRank = host.deityRank?.(spec.id) ?? 0;
  const areaX = groundCast?.area.x ?? host.playerX;
  const areaY = groundCast?.area.y ?? host.playerY;
  const cast = lookupCast(spec.id)?.cast ??
    (Object.hasOwn(dedicatedCasts, spec.id) ? dedicatedCasts[spec.id] : undefined);
  return cast?.({ spec, eff, rawDamage, hitFlags, host, rank, groundCast, ie, durMs, groundDurFactor, deityRank, areaX, areaY }) ?? null;
}
