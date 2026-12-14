import {
  AFFIX_SLOTS_BY_RARITY, DEFENSIVE_AFFIX_POOL, PRIMARY_AFFIX_BASE_VALUE, SECONDARY_AFFIXES, SKILL_AFFIX_DAMAGE_RANGE,
} from '../items/rarity.catalog';
import {
  getCardSlotCount, getOffensiveAffixPool, getTierDefinition, isPrimaryAffixStat, isRelicItem, isSecondaryAffixStat,
} from './equipment.rules';
import { ForgeQuality } from './forge.constants';
import { MAX_REFINE_LEVEL } from './refine.catalog';
import type { GearAffix, GearInstance } from './equipment.types';

/** 依原作槽位和階級上限選取可表示的新制詞條。 */
function projectAffixes(itemId: number, affixes: readonly unknown[], quality: number, tier: number): GearAffix[] {
  const remaining = affixes.filter((value): value is GearAffix => {
    const affix = value as Partial<GearAffix> | undefined;
    return typeof affix?.stat === 'string' && typeof affix.value === 'number' && Number.isFinite(affix.value);
  });
  const multiplier = getTierDefinition(tier).mult;
  const slots = AFFIX_SLOTS_BY_RARITY[quality] ?? [];
  const projected = slots.flatMap((slot) => {
    const pool = slot === 3 ? getOffensiveAffixPool(itemId) : DEFENSIVE_AFFIX_POOL;
    const index = remaining.findIndex(({ stat }) => slot <= 2
      ? isPrimaryAffixStat(stat)
      : isSecondaryAffixStat(stat) && pool.includes(stat));
    if (index < 0) return [];
    const [affix] = remaining.splice(index, 1);
    if (!affix) return [];
    const base = isSecondaryAffixStat(affix.stat) ? SECONDARY_AFFIXES[affix.stat].base : PRIMARY_AFFIX_BASE_VALUE;
    return [{ stat: affix.stat, value: Math.min(affix.value, Number((base * multiplier).toFixed(3))) }];
  });
  if (quality >= ForgeQuality.Legendary) {
    const skill = remaining.find((affix) => affix.stat === 'skill' && affix.skill);
    if (skill) {
      const [minimum, maximum] = SKILL_AFFIX_DAMAGE_RANGE;
      const { tier: _tier, ...legacySkill } = skill;
      projected.push({ ...legacySkill, value: Math.min(maximum, Math.max(minimum, skill.value)) });
    }
  }
  return projected;
}

/** 取得原作允許的品質。品質 5 保留給原作聖物基底。 */
export function forgeV1Quality(itemId: number, quality: number): number {
  return Math.max(0, Math.min(quality, isRelicItem(itemId) ? ForgeQuality.Artifact : ForgeQuality.Legendary));
}

/** 投影裝備與明確支援的詞條。由呼叫端把超出孔位的鑲嵌物退回存檔庫存。 */
export function projectForgeGearV1<G extends Omit<GearInstance, 'affixes' | 'jewels'> & {
  readonly affixes?: readonly unknown[];
  readonly jewels?: readonly unknown[];
  readonly [key: string]: unknown;
}>(gear: G, jewelLimit: number) {
  if (gear.forge === undefined && !gear.qualityUpgrade && !gear.baseProgress) return undefined;
  const quality = forgeV1Quality(gear.itemId, gear.quality ?? 0);
  const cardLimit = getCardSlotCount(gear.itemId, quality);
  const { baseProgress: _base, mvpOrigin: _origin, forge: _forge, refinement: _refinement, qualityUpgrade: _upgrade, gearEffects: _effects, runeSockets: _runeSockets, runes: _runes, runeWord: _runeWord, ...legacy } = gear;
  const cards = gear.cards.slice(0, cardLimit);
  const jewels = gear.jewels?.slice(0, jewelLimit);
  const affixes = projectAffixes(gear.itemId, gear.affixes ?? [], quality, gear.tier ?? 1);
  return {
    gear: { ...legacy, quality, refine: Math.min(gear.refine ?? 0, MAX_REFINE_LEVEL), cards, jewels, affixes },
    returnedCards: gear.cards.slice(cardLimit).filter((value): value is number => value !== null),
    returnedJewels: (gear.jewels ?? []).slice(jewelLimit).filter((value): value is string => typeof value === 'string'),
  };
}
