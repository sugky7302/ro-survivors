// 上游 759294e1 的一轉與二轉武器係數。規則隨本局版本保存。
const firstJobDamage: Readonly<Partial<Record<string, number>>> = {
  bash: 2.4, shield_bash: 2.4, magnum: 2.1, sword_dance: 2.1,
  holy_light: 2.6, ruwach: 1.35, signum_crucis: 1.35, aqua_benedicta: 1.35,
  envenom: 1.5, throw_stone: 1.5, sand_attack: 2.6, poison_bomb: 2.6,
  fan_of_knives: 2.6, caltrops: 2.6, arrow_shower: 2.1, arrow_rain: 2.1,
  fire_arrow: 2.1, mammonite: 1.85, triple_action: 2, rapid_shower: 2,
  spread_attack: 2, desperado: 2, ground_drift: 2, tracking: 2,
  shuriken: 4, kunai: 4, huuma: 4, flaming_petals: 8, lightning_strike: 8,
};
/** 二轉係數。依價值評估公式，偏弱且實測也偏低的招式補到一轉中位數的 75% 附近，單招最多 ×2。 */
const secondJobDamage: Readonly<Partial<Record<string, number>>> = {
  bowling_bash: 2, charge_attack: 2.5, holy_cross: 1.7, lord_of_vermilion: 3,
  fire_pillar: 2.35, storm_gust: 2.15, jupitel_thunder: 1.3, meteor_storm: 1.2,
  heavens_drive: 2.2, arrow_vulcan: 2.4, phantasmic_arrow: 3, finger_offensive: 2,
  chain_combo: 1.8, call_spirits: 1.6, grimtooth: 2.3, venom_knife: 1.8, sonic_blow: 1.95,
  back_stab: 2.5, raid: 1.4, estin: 3, pierce: 1.15, frost_nova: 2, claymore_trap: 2,
  magnus_exorcismus: 1.95, rush_quake: 1.3, new_moon_kick: 2, solar_burst: 1.1,
  combo_finish: 1.1, demonstration: 2,
};
const extraDamage: Readonly<Partial<Record<string, number>>> = {
  new_moon_kick: 1.3, full_moon_kick: 1.3, kunai: 1.3, shuriken: 1.3,
  lightning_strike: 2, flaming_petals: 2,
};
// 原作 Ae 登錄的二轉技能，與改寫版 S2 技能擴充旗標的範圍不同。
const secondJobIds = new Set([
  'brandish_spear', 'charge_attack', 'pierce', 'spear_boomerang', 'auto_counter', 'bowling_bash',
  'spear_quicken', 'shield_charge', 'holy_cross', 'grand_cross', 'shield_boomerang', 'auto_guard',
  'meteor_storm', 'fire_pillar', 'frost_nova', 'storm_gust', 'jupitel_thunder', 'lord_of_vermilion',
  'volcano', 'deluge', 'earth_spike', 'heavens_drive', 'hindsight', 'abracadabra',
  'blitz_beat', 'detecting', 'claymore_trap', 'sandman', 'beast_strafing', 'phantasmic_arrow',
  'arrow_vulcan', 'dissonance', 'lullaby', 'lokis_veil', 'drum_battlefield', 'siegfried',
  'sanctuary', 'safety_wall', 'benedictio', 'magnus_exorcismus', 'impositio', 'magnificat',
  'call_spirits', 'finger_offensive', 'chain_combo', 'combo_finish', 'fury', 'asura_strike',
  'sonic_blow', 'grimtooth', 'enchant_poison', 'venom_dust', 'cloaking', 'venom_knife',
  'back_stab', 'raid', 'divest_weapon', 'intimidate', 'steal_coin', 'graffiti',
  'axe_tornado', 'axe_boomerang', 'weapon_perfection', 'rush_quake', 'greed', 'ore_discovery',
  'acid_terror', 'demonstration', 'call_homunculus', 'summon_flora', 'potion_pitcher', 'chemical_protection',
  'warmth_sun', 'solar_burst', 'full_moon_kick', 'new_moon_kick', 'falling_star', 'union',
  'esma', 'estin', 'estun', 'kaizel', 'kaahi', 'kaupe',
]);

/** 判斷技能是否屬於原作 Ae 登錄的二轉技能。 */
export function isStandaloneSecondJobSkill(id: string): boolean {
  return secondJobIds.has(id);
}

/** 套用 1.4.0 技能係數及二轉傷害下限。治療領域保有原係數。 */
export function standaloneSkillDamageScale(id: string, base: number): number {
  const second = secondJobIds.has(id) && id !== 'sanctuary' && id !== 'deluge';
  const scaled = second ? Math.max(1.3, base) : base;
  return scaled * (firstJobDamage[id] ?? secondJobDamage[id] ?? 1) * (extraDamage[id] ?? 1);
}
