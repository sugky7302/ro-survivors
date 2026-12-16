/** 進化配對：兩招各達 Lv.8 後，可在升級選卡融合。配對由 Arvin 於 2026-12-16 選定。 */
export interface EvolutionPair {
  readonly id: string;
  readonly skills: readonly [string, string];
}

/** 17 個職業各 2 組。招式識別碼取自技能資料。 */
export const EVOLUTION_PAIRS: readonly EvolutionPair[] = [
  { id: 'knight.charge', skills: ['charge_attack', 'pierce'] },
  { id: 'knight.brandish', skills: ['brandish_spear', 'spear_quicken'] },
  { id: 'crusader.shield', skills: ['shield_charge', 'shield_boomerang'] },
  { id: 'crusader.guard', skills: ['auto_guard', 'holy_cross'] },
  { id: 'wizard.meteor', skills: ['meteor_storm', 'fire_pillar'] },
  { id: 'wizard.frost', skills: ['frost_nova', 'storm_gust'] },
  { id: 'sage.elements', skills: ['volcano', 'deluge'] },
  { id: 'sage.spell', skills: ['hindsight', 'abracadabra'] },
  { id: 'hunter.arrow', skills: ['phantasmic_arrow', 'arrow_vulcan'] },
  { id: 'hunter.trap', skills: ['sandman', 'blitz_beat'] },
  { id: 'bard.discord', skills: ['dissonance', 'lullaby'] },
  { id: 'bard.veil', skills: ['lokis_veil', 'dissonance'] },
  { id: 'priest.sanctuary', skills: ['sanctuary', 'benedictio'] },
  { id: 'priest.exorcism', skills: ['magnus_exorcismus', 'impositio'] },
  { id: 'monk.combo', skills: ['chain_combo', 'combo_finish'] },
  { id: 'monk.fury', skills: ['finger_offensive', 'fury'] },
  { id: 'assassin.venom', skills: ['sonic_blow', 'venom_knife'] },
  { id: 'assassin.cloak', skills: ['cloaking', 'grimtooth'] },
  { id: 'rogue.stab', skills: ['back_stab', 'raid'] },
  { id: 'rogue.weaken', skills: ['divest_weapon', 'intimidate'] },
  { id: 'blacksmith.axe', skills: ['axe_tornado', 'axe_boomerang'] },
  { id: 'blacksmith.greed', skills: ['greed', 'ore_discovery'] },
  { id: 'alchemist.flora', skills: ['summon_flora', 'potion_pitcher'] },
  { id: 'alchemist.homunculus', skills: ['call_homunculus', 'chemical_protection'] },
  { id: 'taekwon.kick', skills: ['tornado_kick', 'roundhouse'] },
  { id: 'taekwon.heel', skills: ['heel_drop', 'tornado_kick'] },
  { id: 'ninja.flame', skills: ['flaming_petals', 'lightning_strike'] },
  { id: 'ninja.clone', skills: ['mirror_image', 'kunai'] },
  { id: 'gunslinger.burst', skills: ['rapid_shower', 'spread_attack'] },
  { id: 'gunslinger.ambush', skills: ['desperado', 'ground_drift'] },
  { id: 'star_gladiator.moon', skills: ['full_moon_kick', 'new_moon_kick'] },
  { id: 'star_gladiator.star', skills: ['falling_star', 'union'] },
  { id: 'soul_linker.esma', skills: ['esma', 'estin'] },
  { id: 'soul_linker.kaahi', skills: ['kaahi', 'kaupe'] },
];
