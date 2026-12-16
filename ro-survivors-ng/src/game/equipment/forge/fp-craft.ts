import type { AccountStash, EquipmentReference, GearInstance } from '../../inventory/account-stash';
import { affixEffectKey, innateEffectKeys } from '../affix-overlap.rules';
import { affixTierBands, rollAffixTierValue, type AffixTier } from '../../items/affix-tiers.rules';
import { BASE_AFFIX_STATS as STATS, BASE_LIMITS, isBaseProgress } from '../base-progress';
import { getEquipmentById } from '../equipment.rules';
import type { GearAffix } from '../equipment.types';
import { gearSkillLevelTargets } from '../skill-level-affix.rules';

/** 鐵匠預覽的單筆操作。付款時依裝備與庫存重新產生報價。 */
export interface FpOffer {
  readonly action: 'add' | 'upgrade' | 'reroll';
  readonly index: number;
  readonly shard: string;
  readonly owned: number;
  readonly affix: GearAffix & { readonly tier: AffixTier };
  readonly low: number;
  readonly high: number;
}

/** 產生合法操作與結果範圍，不擲骰或修改庫存。無碎片時仍能查看成本。 */
export function fpOffers(stash: AccountStash, gear: GearInstance): FpOffer[] {
  const base = gear.baseProgress;
  if (!isBaseProgress(base) || gear.unid || gear.forge || gear.qualityUpgrade ||
      !getEquipmentById(gear.itemId) || !stash.inventory.includes(gear)) return [];
  const limit = BASE_LIMITS[base.tier].affixes;
  const current = (gear.affixes ?? []) as readonly GearAffix[];
  if (current.length > limit || current.some(a => !a || typeof a.stat !== 'string')) return [];
  const result: FpOffer[] = [];
  const targets = gearSkillLevelTargets(gear.itemId, gear.quality ?? 0);

  /** 取得目標階的數值範圍。固定值沒有可重擲的區間。 */
  function offer(action: FpOffer['action'], index: number, affix: GearAffix, tier: number): void {
    if (!Number.isInteger(tier) || tier < 1 || tier > 5) return;
    const { stat, skill } = affix;
    const level = stat === 'skillLevel';
    if (level ? !targets.some(id => id === skill) : !STATS.some(id => id === stat) || skill !== undefined) return;
    const band = level ? (tier === 5 ? [2, 2] : [1, 1]) : affixTierBands(stat)?.[tier - 1];
    if (!band) return;
    const [low, high] = band as readonly [number, number];
    if (action === 'reroll' && low === high) return;
    const shard = level ? 'skillLevel.' + skill : stat;
    result.push({ action, index, shard, owned: stash.affixShards?.[shard] ?? 0, low, high,
      affix: { stat, tier: tier as AffixTier, value: low, ...(skill && { skill }) } });
  }

  current.forEach((affix, index) => {
    const tier = affix.tier ?? 1;
    if (!Number.isInteger(tier) || tier < 1 || tier > 5) return;
    offer('upgrade', index, affix, tier + 1);
    offer('reroll', index, affix, tier);
  });
  if (current.length < limit) {
    const used = new Set(current.map(a => a.stat));
    const innate = innateEffectKeys(gear.itemId, gear.affixPoolRules);
    for (const stat of STATS) {
      if (!used.has(stat) && !innate.has(affixEffectKey(stat))) offer('add', current.length, { stat, value: 0 }, 1);
    }
    if (!used.has('skillLevel')) {
      for (const skill of targets) offer('add', current.length, { stat: 'skillLevel', skill, value: 1 }, 1);
    }
  }
  return result;
}

/** 驗證最新裝備、持有權與成本後才消耗亂數。失敗時不扣 FP 或碎片。 */
export function craftWithFp(
  stash: AccountStash, gear: GearInstance, request: FpOffer, characterId: string,
  others: readonly EquipmentReference[], rng: () => number = Math.random,
): AccountStash | undefined {
  const base = gear.baseProgress;
  if (!base || base.fp < 1 || (gear.owner && gear.owner !== characterId) ||
      others.some(c => c.id !== characterId && Object.values(c.equipped).includes(gear.uid))) return;
  const quote = fpOffers(stash, gear).find(q => q.action === request.action && q.index === request.index &&
    q.shard === request.shard && q.affix.tier === request.affix.tier);
  if (!quote || !Number.isSafeInteger(quote.owned) || quote.owned < 1) return;
  const value = quote.low === quote.high ? quote.low :
    rollAffixTierValue(quote.affix.stat, quote.affix.tier, rng);
  if (value === undefined || !Number.isFinite(value) || value < quote.low || value > quote.high) return;
  const affixes = [...(gear.affixes ?? [])];
  affixes[quote.index] = { ...quote.affix, value };
  const next = { ...gear, affixes, baseProgress: { ...base, fp: base.fp - 1 } };
  const affixShards = { ...stash.affixShards };
  if (quote.owned === 1) delete affixShards[quote.shard];
  else affixShards[quote.shard] = quote.owned - 1;
  return { ...stash, affixShards, inventory: stash.inventory.map(item => item === gear ? next : item) };
}
