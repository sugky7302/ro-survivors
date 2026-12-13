import type { AccountStash } from '../../inventory/account-stash';
import { JewelColor, type JewelUtilityKind } from '../../jewels/jewel.constants';
import { breakJewels, formatJewelKey, parseJewelKey, rollJewelQuality } from '../../jewels/jewel.rules';
import type { ParsedJewel } from '../../jewels/jewel.types';
import { JEWEL_CRAFT_DUST_COST, JEWEL_CRAFT_KAFRA_COST } from '../../jewels/jewels.catalog';

/** 批次拆解已選寶石並將獲得粉塵記入 stash.dust */
export function breakJewelsInStash(
  stash: AccountStash,
  selection: Readonly<Record<string, number>>,
): { readonly ok: boolean; readonly dustGained: number; readonly brokenCount: number; readonly stash: AccountStash } {
  const res = breakJewels(stash.jewels ?? {}, selection);
  if (res.brokenCount <= 0) {
    return { ok: false, dustGained: 0, brokenCount: 0, stash };
  }
  return {
    ok: true,
    dustGained: res.dustGained,
    brokenCount: res.brokenCount,
    stash: {
      ...stash,
      jewels: res.stock,
      dust: (stash.dust ?? 0) + res.dustGained,
    },
  };
}

/**
 * 依玩家指定顏色、屬性／技能（與黃寶石機能）打造 1 顆寶石。
 * 消耗 100 Gem Dust + 1,000 卡普拉點數，品質依 A5 機率表抽出。
 */
export function craftTargetedJewelInStash(
  stash: AccountStash,
  color: JewelColor,
  what: string,
  util?: JewelUtilityKind,
  rng: () => number = Math.random,
): {
  readonly ok: boolean;
  readonly reason?: 'insufficient_dust' | 'insufficient_kafra' | 'invalid_recipe';
  readonly jewelKey: string | null;
  readonly parsed: ParsedJewel | null;
  readonly stash: AccountStash;
} {
  const dust = stash.dust ?? 0;
  if (dust < JEWEL_CRAFT_DUST_COST) {
    return { ok: false, reason: 'insufficient_dust', jewelKey: null, parsed: null, stash };
  }
  if (stash.kafra < JEWEL_CRAFT_KAFRA_COST) {
    return { ok: false, reason: 'insufficient_kafra', jewelKey: null, parsed: null, stash };
  }

  const quality = rollJewelQuality(rng);
  const candidateKey = formatJewelKey(
    color === JewelColor.Citrine && util ? { color, what, util, quality } : { color, what, quality },
  );
  const parsed = parseJewelKey(candidateKey);
  if (!parsed) {
    return { ok: false, reason: 'invalid_recipe', jewelKey: null, parsed: null, stash };
  }

  const nextJewels: Record<string, number> = { ...(stash.jewels ?? {}) };
  nextJewels[candidateKey] = (nextJewels[candidateKey] ?? 0) + 1;

  return {
    ok: true,
    jewelKey: candidateKey,
    parsed,
    stash: {
      ...stash,
      dust: dust - JEWEL_CRAFT_DUST_COST,
      kafra: stash.kafra - JEWEL_CRAFT_KAFRA_COST,
      jewels: nextJewels,
    },
  };
}
