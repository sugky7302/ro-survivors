import {
  BOSS_BASIC_SHADOW_SCALE, BOSS_BASIC_SWORD_LINE_SCALE, BOSS_POISON_MULT, BOSS_SKILL_DAMAGE_SCALE,
} from '../combat/boss-multipliers';

export const BOSS_SKILL_MULTIPLIERS = BOSS_SKILL_DAMAGE_SCALE;
export const BOSS_SPECIAL_MULTIPLIERS = {
  lineBasic: BOSS_BASIC_SWORD_LINE_SCALE, shadowBasic: BOSS_BASIC_SHADOW_SCALE, poison: BOSS_POISON_MULT,
  shieldBash: 1.4, extraArrows: 0.75, vendingCapsules: 0.25,
} as const;
