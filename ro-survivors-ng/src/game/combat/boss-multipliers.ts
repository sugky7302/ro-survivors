import { TALENT_CATALOG } from '../talents/talents.catalog';

export const BOSS_POISON_MULT = 0.4;
export const BOSS_SKILL_DAMAGE_SCALE: Readonly<Record<string, number>> = {
  bash: 0.65,
  envenom: 0.65,
  throw_stone: 0.65,
  mammonite: 0.65,
  double_strafe: 0.35,
  holy_smite: 0.35,
  ruwach: 0.35,
  heel_drop: 0.35,
  triple_action: 0.35,
  tracking: 0.35,
  firebolt: 0.4,
  coldbolt: 0.4,
  lightning: 0.4,
  soul_strike: 0.4,
  holy_light: 0.65,
  sight: 0.4,
  thunderstorm: 0.4,
  arrow_rain: 0.4,
  decrease_agi: 0.4,
  tornado_kick: 0.4,
  roundhouse: 0.4,
  flaming_petals: 0.4,
  lightning_strike: 0.4,
  spread_attack: 0.4,
  desperado: 0.4,
  ground_drift: 0.4,
  meteor_storm: 0.4,
  fire_pillar: 0.4,
  frost_nova: 0.4,
  storm_gust: 0.4,
  lord_of_vermilion: 0.4,
  heavens_drive: 0.4,
  dissonance: 0.4,
  benedictio: 0.4,
  magnus_exorcismus: 0.4,
  full_moon_kick: 0.4,
  magnum: 0.55,
  sword_dance: 0.55,
  provoke: 0.55,
  demoralizing_shout: 0.55,
  fan_of_knives: 0.55,
  zeny_rain: 0.55,
  grand_cross: 0.55,
  raid: 0.55,
  axe_tornado: 0.55,
  rush_quake: 0.55,
  greed: 0.55,
  ore_discovery: 0.55,
  cart_revolution: 0.8,
};

export const BOSS_BASIC_SWORD_LINE_SCALE = 0.65; // CQ.sword
export const BOSS_BASIC_SHADOW_SCALE = 0.2; // CQ.shadow

/** 非簡易模式對 MVP 的職業專屬倍率，取代同技能的一般首領倍率。 */
export const MVP_SKILL_SCALES: Readonly<Record<string, Readonly<Record<string, number>>>> = {
  // 鐵匠的斧技與手推車補足單體傷害，保留商人金錢攻擊與露天商店的原倍率。
  blacksmith: {
    atk_axe: 1.35, axe_tornado: 1.25, axe_boomerang: 1.65, rush_quake: 1.25, cart_rush: 1.6,
    cart_revolution: 1.5, ore_discovery: 1.15, greed: 1.1, zeny_rain: 0.9,
  },
  // 悟靈士優先補靈魂系輸出。還擊踢與已套用二轉係數的艾斯提維持原值。
  soul_linker: { esma: 2.5, estun: 2, heel_drop: 0.6, tornado_kick: 0.7, roundhouse: 0.7 },
  star_gladiator: {
    tornado_kick: 1.6, roundhouse: 1.6, heel_drop: 1.75, full_moon_kick: 1.6,
    counter_kick: 1.35, new_moon_kick: 2.2, solar_burst: 2.2, falling_star: 2.2,
  },
  alchemist: {
    acid_terror: 3, demonstration: 2.3, vending: 2.1, cart_rush: 2, zeny_rain: 1.1,
  },
};

/** 分類索引對應職業天賦目錄。表內只列出取代職業倍率的技能，未列出的技能保持原值。 */
export const MVP_BRANCH_SCALES: Readonly<Record<string, Partial<Record<number, Readonly<Record<string, number>>>>>> = {
  // 鍛造的衝擊震地冷卻較長，未學會時也能靠斧普攻與手推車追擊。
  blacksmith: {
    1: { atk_axe: 2, rush_quake: 3.5, cart_rush: 2.2, cart_revolution: 2.2 },
  },
  soul_linker: {
    1: { estun: 4, heel_drop: 1.05, tornado_kick: 1.1, roundhouse: 1.1 },
    2: { atk_rod: 1.45, heel_drop: 1.35, tornado_kick: 1.35, roundhouse: 1.35 },
  },
};

/** 新局按本職天賦投入最多的分類決定加成。並列或未配點時沿用職業倍率。 */
export function mvpBranch(job: string, talents: Readonly<Record<string, number>> = {}): number | undefined {
  const overrides = MVP_BRANCH_SCALES[job];
  if (!overrides) return undefined;
  const spent = new Map<number, number>();
  for (const [id, points] of Object.entries(talents)) {
    const node = TALENT_CATALOG[id];
    if (node?.job !== job || points <= 0) continue;
    spent.set(node.branch, (spent.get(node.branch) ?? 0) + points);
  }
  const max = Math.max(0, ...spent.values());
  const leaders = [...spent.keys()].filter(index => spent.get(index) === max);
  return leaders.length === 1 && overrides[leaders[0]] ? leaders[0] : undefined;
}
