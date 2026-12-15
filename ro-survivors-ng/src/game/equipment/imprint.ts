import { affixTierBands } from '../items/affix-tiers.rules';
import { BASE_AFFIX_STATS, EXALTED_STATS } from './base-progress';
import type { GearAffix } from './equipment.types';

/** 印記只保存來源與已驗證的崇高數值，不承接裝備的技能、插槽或觸發器。 */
export interface Imprint {
  readonly id: string;
  readonly sourceUid: string;
  readonly affix: GearAffix & { readonly tier: 6 | 7 };
}

/** 僅接受未嫁接的 T6 或 T7 數值，拒絕越界與未知效果。 */
export function isExaltedAffix(value: unknown): value is Imprint['affix'] {
  if (!value || typeof value !== 'object') return false;
  const { stat, tier, value: amount } = value as Partial<GearAffix>;
  if (!stat || ![...BASE_AFFIX_STATS, ...EXALTED_STATS].some(key => key === stat) || (tier !== 6 && tier !== 7) ||
      typeof amount !== 'number' || Object.keys(value).some(key => !['stat', 'tier', 'value'].includes(key))) return false;
  if (stat === 'extraEcho') return amount === (tier === 7 ? 1 : 0.5);
  if (stat.startsWith('more_')) return amount === (tier === 7 ? 0.2 : 0.12);
  const band = affixTierBands(stat)?.[tier - 1];
  return !!band && amount >= band[0] && amount <= band[1];
}

/** 讀檔與嫁接共用同一組印記驗證。 */
export function isImprint(value: unknown): value is Imprint {
  if (!value || typeof value !== 'object') return false;
  const { id, sourceUid, affix } = value as Partial<Imprint>;
  return typeof sourceUid === 'string' && sourceUid.length > 0 && typeof id === 'string' &&
    id.startsWith(sourceUid + ':') && /^[0-3]$/.test(id.slice(sourceUid.length + 1)) && isExaltedAffix(affix);
}
