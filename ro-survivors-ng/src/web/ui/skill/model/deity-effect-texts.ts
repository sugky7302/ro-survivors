import type { Translator } from '@web/adapters/locale';
import { deityScale, FIREBOLT_BURN_RAMP, MAGE_DEITY } from '@game/skills';

// soul_linker-JI7_ZzFw.js 的 dM／deityTexts，原作 1 至 10 階的效果索引。

const EFFECT_RANK_COUNTS = [10, 10, 10, 10, 1, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 10, 1, 10, 1, 10, 10, 10, 10, 10, 10, 1, 1, 1, 10, 10, 1, 10, 10, 10, 10, 10, 10, 10, 10, 1, 10, 1, 10, 10, 10, 10, 1, 10, 10, 10, 1, 10, 10, 1, 1, 1, 1, 10, 1, 1, 1, 10, 1, 1, 10, 10, 1, 10, 1, 10];
const STAT_EFFECTS = new Set([0, 1, 4, 6, 12, 14, 15, 16, 20, 21, 22, 23, 24, 27, 29, 34, 37, 39, 42, 46, 62, 63, 68]);

const EFFECTS_BY_SKILL: Readonly<Record<string, readonly number[]>> = {
  abracadabra: [0, 1, 2],
  acid_terror: [0, 3, 4, 5],
  aqua_benedicta: [0, 6, 7],
  arcane_shot: [0, 8],
  arrow_rain: [0, 6, 9],
  arrow_repel: [0, 6, 10],
  arrow_shower: [0, 6, 11],
  arrow_vulcan: [0, 3, 4, 5],
  asura_strike: [12, 2, 13],
  auto_counter: [0, 1, 2],
  auto_guard: [14, 15],
  axe_boomerang: [0, 3, 4, 5],
  axe_tornado: [0, 1, 2],
  back_stab: [12, 2, 13],
  bash: [12, 16, 17],
  beast_strafing: [0, 3, 4, 5],
  benedictio: [0, 1, 18],
  blessing: [14, 15, 19],
  blitz_beat: [0, 20, 2],
  bowling_bash: [12, 2, 13],
  brandish_spear: [0, 1, 2],
  call_homunculus: [0, 20, 21, 2],
  call_spirits: [0, 22, 21, 2],
  caltrops: [23, 24, 25],
  cart_revolution: [0, 26],
  cart_rush: [0, 27, 28],
  chain_combo: [12, 2, 13],
  charge_attack: [12, 2, 13],
  chemical_protection: [14, 15],
  claymore_trap: [0, 23, 6, 2],
  cloaking: [14, 15],
  coldbolt: [0],
  combo_finish: [0, 1, 2],
  concentration: [31, 32],
  counter_kick: [0, 1, 2],
  crazy_uproar: [14, 33],
  decrease_agi: [34, 1, 35],
  deluge: [0, 23, 6, 30],
  demonstration: [0, 23, 6, 36],
  demoralizing_shout: [37, 34, 38],
  desperado: [0, 1, 2],
  detecting: [34, 39, 18],
  dissonance: [0, 1, 2],
  divest_weapon: [34, 39, 18],
  double_strafe: [0, 40],
  drum_battlefield: [14, 15],
  earth_spike: [0, 29, 2],
  enchant_poison: [14, 15],
  endure: [14, 41],
  enlarge_weight: [14, 42, 43],
  envenom: [12, 44],
  esma: [0, 29, 18],
  estin: [0, 1, 45],
  estun: [12, 2, 13],
  falling_star: [0, 29, 2],
  fan_of_knives: [0, 46, 47],
  finger_offensive: [0, 3, 4, 5],
  fire_arrow: [0, 6, 48],
  fire_pillar: [0, 1, 36],
  fire_wall: [23],
  firebolt: [0],
  flaming_petals: [0, 1, 36],
  frost_nova: [0, 1, 30],
  full_moon_kick: [0, 1, 2],
  fury: [14, 15],
  graffiti: [0, 23, 6, 2],
  grand_cross: [0, 1, 18],
  greed: [0, 1, 2],
  grimtooth: [0, 1, 2],
  ground_drift: [0, 1, 2],
  heal: [0, 49],
  heavens_drive: [0, 1, 2],
  heel_drop: [12, 2, 13],
  hiding: [14, 50, 51],
  hindsight: [14, 15],
  holy_cross: [12, 18, 13],
  holy_light: [0, 6, 52],
  holy_smite: [12, 53],
  hp_recovery: [14, 15, 54],
  huuma: [0, 3, 4, 5],
  impositio: [14, 15],
  intimidate: [12, 2, 13],
  jupitel_thunder: [0, 3, 4, 5],
  kaahi: [14, 15],
  kaizel: [14, 15],
  kaupe: [14, 15],
  kunai: [0, 3, 4, 5],
  lightning: [0],
  lightning_strike: [0, 1, 45],
  lokis_veil: [34, 39, 18],
  lord_of_vermilion: [0, 1, 45],
  lullaby: [34, 39, 18],
  magnificat: [14, 15],
  magnum: [0, 37, 55],
  magnus_exorcismus: [0, 1, 18],
  mammonite: [12, 16],
  meteor_storm: [0, 1, 36],
  napalm: [6],
  new_moon_kick: [12, 2, 13],
  ore_discovery: [0, 1, 2],
  phantasmic_arrow: [0, 3, 4, 5],
  pierce: [12, 2, 13],
  poison_bomb: [0, 6, 56],
  potion_pitcher: [14, 15],
  provoke: [34, 37, 57],
  raid: [0, 1, 2],
  rapid_shower: [0, 3, 4, 5],
  retreat: [0, 58],
  roundhouse: [0, 1, 2],
  rush_quake: [0, 1, 2],
  ruwach: [0, 22, 59],
  safety_wall: [14, 15],
  sanctuary: [0, 23, 6, 18],
  sand_attack: [0, 6, 60],
  sandman: [34, 39, 18],
  shadowstep: [34, 23, 61],
  shield_bash: [62, 63, 64],
  shield_boomerang: [0, 3, 4, 5],
  shield_charge: [0, 1, 2],
  shuriken: [0, 3, 4, 5],
  siegfried: [14, 15],
  signum_crucis: [0, 23, 65],
  solar_burst: [0, 1, 36],
  sonic_blow: [12, 2, 13],
  soul_strike: [0],
  spear_boomerang: [0, 3, 4, 5],
  spear_quicken: [14, 15],
  spread_attack: [0, 1, 2],
  sprint: [14, 15],
  steal_coin: [12, 2, 13],
  storm_gust: [0, 1, 30],
  summon_flora: [0, 23, 6, 2],
  sword_dance: [0, 1, 66],
  throw_stone: [0, 67],
  thunderstorm: [6],
  tornado_kick: [0, 1, 2],
  tracking: [12, 2, 13],
  triple_action: [0, 3, 4, 5],
  union: [14, 15],
  vending: [0, 68, 69],
  venom_dust: [0, 23, 6, 2],
  venom_knife: [0, 3, 4, 5],
  volcano: [0, 23, 6, 36],
  warmth_sun: [0, 23, 6, 36],
  weapon_perfection: [14, 15],
  zeny_rain: [70],
};

export const DEITY_WIKI_MAX_RANK = 10;

/** 以實際階級說明原作 aT 的法師特殊效果及單機版普攻強化。 */
function deitySpecialLines(skillId: string, rank: number, translate: Translator, detailsOnly: boolean): readonly string[] {
  const prefix = 'battle.skillDeity.';
  if (skillId.startsWith('atk_')) {
    return [translate(prefix + 'basic', { bonus: Math.round(deityScale('basic', rank) * 100) })];
  }
  switch (skillId) {
    case 'coldbolt': return [translate(prefix + 'coldBolt', { chance: Math.min(100, Math.round(deityScale('coldbolt', rank) * 100)) })];
    case 'firebolt': return [translate(prefix + 'fireBolt', {
      bonus: FIREBOLT_BURN_RAMP.perStack * 100, seconds: FIREBOLT_BURN_RAMP.seconds,
      cap: FIREBOLT_BURN_RAMP.perStack * FIREBOLT_BURN_RAMP.maxStacks * 100,
    })];
    case 'fire_wall': return [translate(prefix + 'fireWall')];
    case 'thunderstorm': return [translate(prefix + 'thunderstorm', { damage: Math.round(deityScale('thunderstorm', rank) * 100) })];
    case 'lightning': return [translate(prefix + 'lightning', {
      targets: MAGE_DEITY.lightningJumps, damage: Math.round(deityScale('lightning', rank) * 100),
    })];
    case 'soul_strike': return [translate(prefix + 'soulStrike')];
    case 'napalm': return [translate(prefix + 'napalm', {
      count: MAGE_DEITY.napalmExtraHits, bonus: Math.round(deityScale('napalm', rank) * 100),
      seconds: MAGE_DEITY.napalmMarkSeconds,
    })];
    case 'frost_diver': return [
      translate(prefix + 'frostDiverFreeze', { seconds: MAGE_DEITY.frostDiverFreezeSeconds }),
      translate(prefix + 'frostDiver'),
    ];
    case 'sight': return [
      ...(detailsOnly ? [] : [translate(prefix + 'sightFlames', { count: Math.ceil(rank / 2) })]),
      translate(prefix + 'sight', { seconds: MAGE_DEITY.sightPulseSeconds, damage: Math.round(deityScale('sight', rank) * 100) }),
    ];
    default: return [];
  }
}

/** 依目前階級產生 HUD、選卡與百科共用的神祇效果。選卡可略過已顯示在數值列的加成。 */
export function deityEffectTexts(
  skillId: string, rank: number, translate: Translator = (key) => key, detailsOnly = false,
): readonly string[] {
  const currentRank = Math.max(1, Math.trunc(rank) || 1);
  const index = Math.min(DEITY_WIKI_MAX_RANK, currentRank) - 1;
  const effects = Object.hasOwn(EFFECTS_BY_SKILL, skillId) ? EFFECTS_BY_SKILL[skillId] : [];
  const lines = effects.filter((effect) => !detailsOnly || !STAT_EFFECTS.has(effect)).map((effect) => {
    const valueIndex = EFFECT_RANK_COUNTS[effect] === 1 ? 0 : index;
    return translate(`skill.deity.${effect}.${valueIndex}`);
  });
  return [...lines, ...deitySpecialLines(skillId, currentRank, translate, detailsOnly)];
}
