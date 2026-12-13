import { skillLevelValue } from './skills.rules';

// 來源為 soul_linker 的 we[id].create() 與 main 的 _9()。威力類型與倍率取自技能規格。
const SkillDamageKind = {
  Hybrid: 'hybrid',
  Magic: 'magic',
  Melee: 'melee',
  Ranged: 'ranged',
  Neutral: 'neutral',
} as const;

/** 標示技能預覽採用的攻擊來源，供呼叫端套用相應威力。 */
type SkillDamageKind = (typeof SkillDamageKind)[keyof typeof SkillDamageKind];
const HIT_PREVIEWS: Readonly<Record<string, readonly [number, number, SkillDamageKind]>> = {
  bash: [122.5, 1.5, 'melee'],
  magnum: [36.4, 1.5, 'melee'],
  sword_dance: [15.7617, 1.2019, 'melee'],
  shield_bash: [52, 1, 'melee'],
  firebolt: [18.0929, 1.5, 'magic'],
  coldbolt: [19.0451, 1.5, 'magic'],
  lightning: [23.0446, 1.5, 'magic'],
  soul_strike: [23.2875, 1.4349, 'magic'],
  napalm: [51.75, 1.5, 'magic'],
  fire_wall: [18.1125, 1.5, 'magic'],
  sight: [26.565, 1, 'magic'],
  thunderstorm: [61.1297, 1.5, 'magic'],
  double_strafe: [31.7333, 1.5, 'ranged'],
  arrow_shower: [22, 1.5, 'ranged'],
  arrow_rain: [18, 1.5, 'ranged'],
  arrow_repel: [48, 1.5, 'ranged'],
  retreat: [20, 1.5, 'ranged'],
  arcane_shot: [19.8, 1.5, 'hybrid'],
  fire_arrow: [12.1, 1.5, 'hybrid'],
  holy_light: [119.025, 1.5, 'magic'],
  ruwach: [22, 1, 'magic'],
  signum_crucis: [10, 1, 'magic'],
  aqua_benedicta: [8.1, 1, 'magic'],
  holy_smite: [391, 1, 'melee'],
  envenom: [61.3333, 1.5, 'melee'],
  sand_attack: [22, 1.5, 'melee'],
  throw_stone: [34.02, 1.5, 'melee'],
  poison_bomb: [12, 1, 'melee'],
  fan_of_knives: [17, 1.3416, 'melee'],
  caltrops: [7, 1, 'melee'],
  mammonite: [142.5, 1, 'melee'],
  cart_revolution: [46, 1, 'melee'],
  zeny_rain: [11, 1, 'melee'],
  tornado_kick: [24, 1.5, 'ranged'],
  heel_drop: [30, 1.5, 'melee'],
  roundhouse: [22, 1.5, 'ranged'],
  counter_kick: [35, 1.291, 'ranged'],
  shuriken: [13, 1.5, 'ranged'],
  kunai: [11, 1.5, 'ranged'],
  huuma: [26, 1.5, 'ranged'],
  flaming_petals: [16, 1.5, 'magic'],
  lightning_strike: [26, 1.5, 'magic'],
  triple_action: [12, 1.5, 'ranged'],
  rapid_shower: [10, 1.5, 'ranged'],
  spread_attack: [26, 1.5, 'ranged'],
  desperado: [9, 1.5, 'ranged'],
  ground_drift: [34, 1.5, 'ranged'],
  tracking: [70, 1.5, 'ranged'],
};

/** 以首級傷害表或預設基值計算單次命中預覽，未收錄的技能回傳 undefined。 */
export function skillDamagePreview(skillId: string) {
  const preview = HIT_PREVIEWS[skillId];
  if (!preview) return undefined;
  const [base, scale, kind] = preview;
  return { base: (skillLevelValue(skillId, 'dmg', 1) ?? base) * scale, kind };
}
