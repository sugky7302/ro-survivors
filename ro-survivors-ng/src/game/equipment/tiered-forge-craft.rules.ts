import {
  AFFIX_TIER_COUNT, affixTierBands, rollAffixTierValue, type AffixTier,
} from '../items/affix-tiers.rules';
import { ForgeQuality } from './forge.constants';
import { FORGE_REROLL_LIMIT, readForgeState } from './forge.rules';
import type { GearAffix, GearInstance, TieredForgeCraft } from './equipment.types';

/** 讀取已升階資料時允許尚未驗證的舊存檔詞綴。 */
type TieredCraftGear = Pick<GearInstance, 'itemId' | 'quality' | 'refine' | 'forge' | 'qualityUpgrade'> & {
  readonly affixes?: readonly unknown[];
};

/** 一個可鑄造的隨機欄及當前階級的有效擲值範圍。 */
interface TieredCraftSlot {
  readonly index: number;
  readonly affix: GearAffix;
  readonly tier: AffixTier;
  readonly min: number;
  readonly max: number;
}

/** 驗證儲存用的非負整數，排除匯入的非有限數值。 */
function isCount(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0;
}

/** 只對可鑄造的隨機欄建立報價。沒有階級表的詞綴與繼承欄不可單獨重擲。 */
export function quoteTieredForgeCraft(gear: TieredCraftGear) {
  const upgrade = gear.qualityUpgrade;
  const quality = (gear.quality ?? ForgeQuality.Common) as ForgeQuality;
  if (upgrade?.version !== 1 || !Object.values(ForgeQuality).includes(quality)) return undefined;
  const forge = readForgeState(gear);
  if (gear.forge !== undefined && (!forge || forge.pending || forge.reroll)) return undefined;
  const state: TieredForgeCraft = upgrade.craft ?? { version: 1, locks: [], used: forge?.rerollsUsed ?? 0 };
  const slots = (gear.affixes ?? []).slice(upgrade.fixedCount, upgrade.fixedCount + upgrade.randomCount)
    .flatMap((entry, index): TieredCraftSlot[] => {
      const affix = entry as Partial<GearAffix> | null;
      const tier = affix?.tier;
      if (!affix || typeof affix.stat !== 'string' || !Number.isFinite(affix.value) ||
          !isCount(tier) || tier < 1 || tier > AFFIX_TIER_COUNT) return [];
      const band = affixTierBands(affix.stat)?.[tier - 1];
      if (!band) return [];
      return [{ index, affix: affix as GearAffix, tier: tier as AffixTier, min: band[0], max: band[1] }];
    });
  if (!slots.length) return undefined;
  const { pending } = state;
  const target = pending && slots.find(({ index }) => index === pending.index);
  if (pending && (!target || pending.tier !== target.tier || pending.stat !== target.affix.stat ||
      pending.before !== target.affix.value || pending.value < target.min || pending.value > target.max)) return undefined;
  return { quality, state, slots, pending: pending && target
    ? { index: pending.index, before: target.affix, after: { ...target.affix, value: pending.value } }
    : undefined };
}

/** 驗證保存的費用交易與鎖定形狀。裝備存檔使用這個入口。 */
export function isTieredForgeCraft(value: unknown): value is TieredForgeCraft {
  if (!value || typeof value !== 'object') return false;
  const { version, used, locks, pending } = value as Partial<TieredForgeCraft>;
  return version === 1 && isCount(used) && used <= FORGE_REROLL_LIMIT &&
    Array.isArray(locks) && locks.length <= 2 && new Set(locks).size === locks.length && locks.every(isCount) &&
    (pending === undefined || (pending !== null && typeof pending === 'object' && used < FORGE_REROLL_LIMIT &&
      isCount(pending.index) && !locks.includes(pending.index) &&
      isCount(pending.tier) && pending.tier >= 1 && pending.tier <= AFFIX_TIER_COUNT &&
      typeof pending.stat === 'string' && Number.isFinite(pending.before) && Number.isFinite(pending.value)));
}

/** 保存新版鑄造交易而不改動同件裝備的其他升階欄位。 */
function withTieredCraft<G extends TieredCraftGear>(gear: G, craft: TieredForgeCraft): G {
  return { ...gear, qualityUpgrade: { ...gear.qualityUpgrade!, craft } };
}

/** 產生一次同階候選。候選在付費寫入後才可確認。 */
export function beginTieredForgeReroll<G extends TieredCraftGear>(gear: G, index: number, rng: () => number): G | undefined {
  const quote = quoteTieredForgeCraft(gear);
  const slot = quote?.slots.find((entry) => entry.index === index);
  if (!quote || !slot || quote.state.pending || quote.state.locks.includes(index) || quote.state.used >= FORGE_REROLL_LIMIT) return undefined;
  const value = rollAffixTierValue(slot.affix.stat, slot.tier, rng);
  if (value === undefined) return undefined;
  return withTieredCraft(gear, {
    ...quote.state, pending: { index, stat: slot.affix.stat, tier: slot.tier, before: slot.affix.value, value },
  });
}

/** 完成已支付的重擲。保留原值時只清除候選，接受時只寫入該詞綴的數值。 */
export function finishTieredForgeReroll<G extends TieredCraftGear>(gear: G, index: number, candidate: number | null): G | undefined {
  const quote = quoteTieredForgeCraft(gear);
  if (!quote?.pending || quote.pending.index !== index || (candidate !== 0 && candidate !== null)) return undefined;
  const { pending: _pending, ...state } = quote.state;
  if (candidate === null || quote.pending.before.value === quote.pending.after.value) return withTieredCraft(gear, state);
  const position = gear.qualityUpgrade!.fixedCount + index;
  const affixes = gear.affixes!.map((entry, at) => at === position ? quote.pending!.after : entry);
  return withTieredCraft({ ...gear, affixes }, { ...state, used: state.used + 1 });
}

/** 鎖定一個已有 T 階的隨機欄。已付費的候選應先結算。 */
export function toggleTieredForgeLock<G extends TieredCraftGear>(gear: G, index: number): G | undefined {
  const quote = quoteTieredForgeCraft(gear);
  if (!quote || quote.state.pending || !quote.slots.some((slot) => slot.index === index)) return undefined;
  const { locks } = quote.state;
  if (locks.includes(index)) return withTieredCraft(gear, { ...quote.state, locks: locks.filter((slot) => slot !== index) });
  if (locks.length >= 2) return undefined;
  return withTieredCraft(gear, { ...quote.state, locks: [...locks, index] });
}
