import type { CharacterStats, PrimaryStat } from '../character.types';
import { PRIMARY_STATS } from '../character-growth.rules';
import type { BattlePlayerStats } from './stats.types';

/** Base Lv.1 使用職業生命，從第二級起每級增加固定生命。 */
export const BASE_HP_PER_LEVEL = 5;

/** 新遠征與狩獵的裝備尋寶最多增加的掉落權重。 */
export const FIELD_GEAR_DISCOVERY_CAP = 0.20;

/** 計算總幸運對經濟的相對加成。保留原始精度，不套用於戰鬥、卡片或固定掉落。 */
export function luckRewards(luk: number) {
  const excess = Math.max(0, luk - 100);
  const effective = Math.min(100, Math.max(0, luk)) + 100 * excess / (100 + excess);
  return { goldBonus: effective * 0.003, discoveryBonus: effective * 0.002 };
}

/** 計算遠征裝備掉落使用的尋寶。缺省版本沿用 LUK 與套裝的原規則。 */
export function fieldDropDiscovery(
  stats: Pick<BattlePlayerStats, 'luckDiscoveryBonus' | 'gearDiscovery'>, rules?: 1,
) {
  const rawGear = Number.isFinite(stats.gearDiscovery) ? Math.max(0, stats.gearDiscovery) : 0;
  const appliedGear = rules === 1 ? Math.min(rawGear, FIELD_GEAR_DISCOVERY_CAP) : 0;
  return { rawGear, appliedGear, total: stats.luckDiscoveryBonus + appliedGear };
}

/** 提供首張遠征與狩獵的掉落倍率。城鎮預覽省略局內貪婪祕藥。 */
export function fieldRewardStats(
  stats: Pick<BattlePlayerStats, 'zenyMult' | 'luckGoldBonus' | 'luckDiscoveryBonus' | 'gearDiscovery'>,
  greedBonus = 0,
  discoveryRules?: 1,
) {
  return { zenyMult: stats.zenyMult + (stats.luckGoldBonus + greedBonus), discovery: fieldDropDiscovery(stats, discoveryRules).total };
}

/** 計算單一素質的收益。指定加成標籤時才使用技能倍率。 */
export function attributeScaling(points: number): number {
  return 1 + points * 0.005;
}

/** 職業初始生命以一級為準。外部只提供尚未套用六素質的面板及合法來源。 */
export interface ExpeditionBaseStats {
  readonly level: number;
  readonly hpAtLevelOne: number;
  readonly atk: number;
  readonly matk: number;
  readonly def: number;
  readonly mdef: number;
  readonly regen: number;
  readonly potionBonus: number;
  readonly stats: CharacterStats;
}

/** 每次從原始配點合計各來源，避免料理跨越門檻或重載時重複計入衍生加成。 */
export function expeditionStats(base: ExpeditionBaseStats, sources: readonly Partial<CharacterStats>[]) {
  const totals = { str: 0, agi: 0, vit: 0, int: 0, dex: 0, luk: 0 };
  for (const key of PRIMARY_STATS) totals[key] = base.stats[key];
  for (const source of sources) {
    for (const key of PRIMARY_STATS) totals[key] += source[key] ?? 0;
  }
  const { str, agi, vit, int, dex, luk } = totals;
  const quarter = Math.floor(base.level / 4);
  const hp = base.hpAtLevelOne + (base.level - 1) * BASE_HP_PER_LEVEL;
  const scaling = {} as Record<PrimaryStat, number>;
  for (const key of PRIMARY_STATS) scaling[key] = attributeScaling(totals[key]);
  return {
    totals, scaling, ...luckRewards(luk),
    meleeAtk: quarter + str + base.atk * scaling.str,
    rangedAtk: quarter + dex + base.atk * scaling.dex,
    matk: quarter + int * 1.5 + base.matk * scaling.int,
    def: base.def + Math.floor(base.level / 2) + Math.floor(vit / 2),
    mdef: base.mdef + quarter + int + Math.floor(vit / 5),
    maxHpBonus: vit * 0.01,
    unroundedHp: hp * (1 + vit * 0.01),
    maxHp: Math.round(hp * (1 + vit * 0.01)),
    regen: base.regen,
    potionMult: 1 + base.potionBonus + vit * 0.02,
    castPoints: dex + int / 2,
    aspdBonus: 2.6 * Math.sqrt(agi),
    fleePoints: agi,
    perfectFlee: Math.floor(luk / 10),
    critBonus: luk * 0.003,
  };
}
