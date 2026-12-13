import { SkillType } from './skill.constants';
import { ACTIVE_SKILL_SPECS } from './skill-specs.catalog';

/** 原作技能計數單位（`soul_linker-JI7_ZzFw.js` `Mn.countUnit()` 及各子類）。 */
export const SkillCountUnit = {
  Projectile: 'proyectil',
  Target: 'objetivo',
  Pulse: 'pulso',
  Volley: 'andanada',
  Cell: 'celda',
  Orb: 'orbe',
  Arrow: 'flecha',
  Charge: 'carga',
} as const;
/** 由 SkillCountUnit 常數取得可用值。 */
export type SkillCountUnit = (typeof SkillCountUnit)[keyof typeof SkillCountUnit];

/** `Tw`：受 `CARD_PROJECTILE_CAP`（`NU = 3`）封頂的投射物類技能（`soul_linker` `@2497855`）。 */
export const PROJECTILE_CAP_SKILLS: ReadonlySet<string> = new Set([
  'atk_bow',
  'atk_gun',
  'atk_shuriken',
  'atk_rod',
  'atk_instrument',
  'arrow_repel',
]);

/** `UU`：不可獲得 `count` 升級卡的技能（`soul_linker` `@2497995`）。 */
export const ZERO_COUNT_SKILLS: ReadonlySet<string> = new Set(['atk_infused']);

const TARGET_UNIT_SKILLS: ReadonlySet<string> = new Set([
  'bash', 'firebolt', 'coldbolt', 'lightning', 'soul_strike', 'napalm', 'frost_diver',
  'double_strafe', 'arcane_shot', 'fire_arrow', 'holy_light', 'holy_smite', 'envenom',
  'sand_attack', 'poison_bomb', 'mammonite', 'cart_revolution', 'heel_drop', 'tracking',
  'brandish_spear', 'pierce', 'holy_cross', 'earth_spike', 'chain_combo', 'combo_finish',
  'asura_strike', 'sonic_blow', 'grimtooth', 'intimidate', 'steal_coin', 'solar_burst',
  'falling_star', 'esma', 'estin', 'estun', 'heal',
]);

const PULSE_UNIT_SKILLS: ReadonlySet<string> = new Set([
  'magnum', 'sword_dance', 'provoke', 'demoralizing_shout', 'thunderstorm', 'arrow_rain',
  'decrease_agi', 'fan_of_knives', 'zeny_rain', 'tornado_kick', 'roundhouse', 'flaming_petals',
  'lightning_strike', 'spread_attack', 'desperado', 'ground_drift', 'grand_cross',
  'meteor_storm', 'fire_pillar', 'frost_nova', 'storm_gust', 'lord_of_vermilion',
  'heavens_drive', 'dissonance', 'benedictio', 'magnus_exorcismus', 'raid', 'axe_tornado',
  'rush_quake', 'greed', 'ore_discovery', 'full_moon_kick',
]);

const VOLLEY_UNIT_SKILLS: ReadonlySet<string> = new Set(['arrow_shower']);
const CELL_UNIT_SKILLS: ReadonlySet<string> = new Set(['fire_wall', 'signum_crucis', 'aqua_benedicta', 'caltrops']);
const ORB_UNIT_SKILLS: ReadonlySet<string> = new Set(['sight', 'ruwach', 'call_spirits']);

/** 判斷近戰普通攻擊是否採用目標數上限。 */
export function isMeleeBasicSkill(skillId: string): boolean {
  return (
    skillId.startsWith('atk_') &&
    !PROJECTILE_CAP_SKILLS.has(skillId) &&
    !ZERO_COUNT_SKILLS.has(skillId)
  );
}

/** 取得技能在原作 `Mn.countUnit()` 對應的計數單位。 */
export function getSkillCountUnit(skillId: string): SkillCountUnit {
  if (isMeleeBasicSkill(skillId) || TARGET_UNIT_SKILLS.has(skillId)) return 'objetivo';
  if (VOLLEY_UNIT_SKILLS.has(skillId)) return 'andanada';
  if (PULSE_UNIT_SKILLS.has(skillId)) return 'pulso';
  if (CELL_UNIT_SKILLS.has(skillId)) return 'celda';
  if (ORB_UNIT_SKILLS.has(skillId)) return 'orbe';
  const spec = ACTIVE_SKILL_SPECS[skillId];
  if (spec?.type === SkillType.Orbit) return 'orbe';
  if (spec?.type === SkillType.Zone) return 'celda';
  return 'proyectil';
}
