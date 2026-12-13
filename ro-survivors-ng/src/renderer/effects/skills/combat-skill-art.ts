
// 來源：soul_linker-JI7_ZzFw.js 的各技能 fx、fxStart、fxTick 和 hitFx。
/** STR 在原作代表半徑下的圖層比例。零半徑表示採固定比例。 */
export type CombatStr = readonly [id: string, scale: number, referenceRadius?: number];

/** 相同的原作動畫可由單次命中或地面脈衝觸發。 */
export const COMBAT_STR: Readonly<Partial<Record<string, readonly CombatStr[]>>> = {
  str_concentration: [['str_concentration', 1]],
  str_dust: [['str_dust', 0.7]],
  str_loud: [['str_loud', 1]],
  fx_armored_cart: [['str_guardstance', 0.9]],
  fx_auto_guard: [['str_guardstance', 0.9]],
  fx_safety_wall: [['str_angelus', 0.8]],
  fx_union: [['str_angelus', 1]],
  fx_kaizel: [['str_angelus', 0.8]],
  fx_abracadabra_meteor: [['str_meteor1', 0.9]],
  fx_abracadabra_lightning: [['str_lightning', 0.7]],
  fx_provoke_hit: [['str_provoke', 0.8]],
  fx_lightning_strike: [['str_setsudan', 1, 130]],
  fx_counter_kick: [['str_counter_bottom', 1], ['str_counter', 1]],
  fx_holy_cross: [['str_cross', 0.55]],
  str_cross: [['str_cross', 1, 110]],
  fx_grand_cross: [['str_cross', 1, 110]],
  fx_lord_of_vermilion: [['str_lightning', 0.6]],
  fx_earth_spike: [['str_dust', 0.8]],
  fx_heavens_drive: [['str_dust', 1, 55]],
  fx_benedictio: [['str_cross', 1, 140]],
  fx_magnus_exorcismus: [['str_cross', 1, 120]],
  fx_mammonite: [['str_maemor', 0.9]],
  fx_cart_revolution: [['str_cartrevolution', 1]],
  fx_asura_strike: [['str_maemor', 1.2]],
  fx_raid: [['str_dkb1', 1, 110]],
  fx_rush_quake: [['str_dust', 1, 90]],
  fx_ore_discovery: [['str_dust', 1, 60]],
  fx_estin: [['str_windhit1', 0.9]],
  fx_fan_of_knives: [['str_dkb1', 0.65, 110]],
  fx_tracking_cast: [['str_tracking', 1]],
  fx_fire_pillar: [['str_firehit', 0.8]],
};

/** 原作精靈圖集及其獨立於事件落點半徑的比例。 */
export const COMBAT_ATLAS: Readonly<Partial<Record<string, readonly [id: string, scale: number, lift?: number]>>> = {
  fx_blessing: ['fx_blessing', 1, 110],
  fx_spread_attack: ['fx_spread', 1],
  fx_desperado: ['fx_desperado', 1],
  fx_tracking: ['fx_tracking', 1, 30],
  fx_fire_pillar_cast: ['fx_firepillar', 1],
};

/** 原作散射粒子使用的貼圖、色調、數量及生命週期。 */
export const COMBAT_PARTICLES: Readonly<Partial<Record<string, readonly [
  id: string, color: number, count: number, duration: number,
]>>> = {
  fx_heal: ['tex_pok3', 0xb8ffb8, 10, 1100],
  fx_magnificat: ['tex_pok3', 0xffffff, 15, 1300],
  fx_kaupe: ['tex_pok3', 0xa8e1ff, 8, 700],
  fx_enchant_poison: ['tex_pok1', 0xc89cd0, 8, 800],
  fx_blitz_beat: ['tex_pok2', 0xfff2d0, 6, 500],
  fx_shield_bash_launch: ['tex_alpha_down', 0xffd29d, 10, 380],
  fx_shield_bash_end: ['tex_alpha_down', 0xd5ad83, 12, 380],
  fx_cart_rush_end: ['tex_alpha_down', 0xd9b37b, 12, 400],
  fx_cart_rush: ['tex_alpha_down', 0xffd060, 12, 520],
  fx_sandman: ['tex_pok1', 0xf0dfb0, 18, 1000],
  fx_lullaby: ['tex_pok1', 0xd8c9ff, 8, 900],
  fx_drum: ['tex_pok1', 0xffb070, 8, 900],
  fx_siegfried: ['tex_pok1', 0xa8e1ff, 8, 900],
  fx_shadowstep: ['tex_alpha_down', 0x9a9acc, 9, 520],
  fx_envenom: ['tex_pok1', 0xffb3ff, 10, 1000],
  fx_frost_nova: ['tex_ice', 0xd8efff, 14, 900],
  fx_endow_quake_cast: ['tex_magic_green', 0xb8ee91, 9, 500],
  fx_endow_quake_hit: ['tex_pok2', 0xa8db71, 6, 340],
  fx_storm_gust: ['tex_ice', 0xcfffff, 6, 700],
  fx_dissonance: ['tex_pok1', 0xffe4a0, 8, 900],
  fx_full_moon_kick: ['tex_pok3', 0xd8e0ff, 12, 700],
  fx_falling_star: ['tex_pok3', 0xe1e8ff, 6, 400],
  fx_esma: ['tex_pok3', 0xc8a9ff, 8, 700],
  fx_estun: ['tex_pok3', 0xffe8c0, 8, 700],
  fx_decrease_agi_hit: ['tex_slow', 0xa8ccff, 6, 760],
  fx_demoralizing_shout_hit: ['tex_ac_center2', 0xb998ff, 8, 680],
  fx_sand_attack: ['tex_alpha_down', 0xe0b475, 12, 330],
  fx_poison_bomb: ['tex_pok1', 0xacdb70, 12, 600],
  fx_arcane_shot: ['tex_pok3', 0xb28bff, 8, 420],
  fx_bash_cast: ['tex_alpha_center', 0xffffff, 18, 600],
  fx_holy_light_cast: ['tex_pok3', 0xffd977, 34, 600],
  fx_holy_smite: ['tex_pok3', 0xffc94a, 40, 420],
  fx_arcane_pull: ['tex_pok3', 0xb28bff, 10, 500],
};

/** 地面波紋與斬擊扇面共享生命週期。扇面的角度以度數保存。 */
export const COMBAT_WAVES: Readonly<Partial<Record<string, readonly [
  color: number, angle?: number,
]>>> = {
  fx_blessing: [0xffdfa0],
  fx_sightrasher_ring: [0xff8739],
  fx_cart_rush: [0xffb060],
  fx_armored_cart: [0xf6faff],
  fx_roundhouse: [0xfff0d0],
  fx_detecting: [0xffd8ba],
  fx_sandman: [0xe8d8b0],
  fx_lullaby: [0xc8b9ff],
  fx_magnificat: [0xb3ffb3],
  fx_abracadabra_ice: [0xbfe5ff],
  fx_abracadabra_heal: [0x9dff9d],
  fx_abracadabra_gravity: [0xb9a4e8],
  fx_abracadabra_luck: [0xffd372],
  fx_bash: [0xffe9c6],
  fx_holy_light: [0xffcaca],
  fx_holy_smite: [0xffd36a],
  fx_zeny_rain: [0xffd2aa],
  fx_zeny_advance_pulse: [0xffbd30],
  fx_cart_revolution: [0xffe0ab],
  fx_bash_slam: [0xffce91],
  fx_provoke: [0xff503e],
  fx_demoralizing_shout: [0xc098f0],
  fx_decrease_agi: [0xa8ccff],
  fx_arrow_shower: [0xf5e0b2, 60],
  fx_fire_arrow: [0xff791c],
  fx_brandish_spear: [0xe0d6ff, 130],
  fx_combo_finish: [0xffe4b6],
  fx_grimtooth: [0x8a69b8, 20],
  fx_axe_tornado: [0xffd994],
  fx_greed: [0xffe0ab],
  fx_solar_burst: [0xffa940, 100],
};

/** 原作 Es 的施法放射光紋可共用同一組材質。 */
export const COMBAT_CAST_SPARKS: ReadonlySet<string> = new Set([
  'fx_endure', 'fx_charge_attack', 'fx_bowling_bash', 'fx_spear_quicken', 'fx_hindsight',
  'fx_drum', 'fx_impositio', 'fx_fury', 'fx_weapon_perfection', 'fx_chemical_protection',
  'fx_new_moon_kick', 'fx_kaahi',
]);
