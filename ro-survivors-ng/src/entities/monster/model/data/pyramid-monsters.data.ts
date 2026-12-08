import type { MonsterDef } from '../monster';

/** 原作 standalone-pyramid.js 的 PYRAMID_MONSTERS。音效取自各 sprite 的 actions。 */
export const PYRAMID_MONSTERS: readonly MonsterDef[] = [
  { id: 'mummy', name: 'Mummy', level: 26, hp: 2875, speed: 55, damage: 28, exp: 15, radius: 18, tier: 'normal',
    undead: true, attackSound: 'pyramid_mummy_attack', hurtSound: 'pyramid_mummy_damage', deathSound: 'pyramid_mummy_die' },
  { id: 'ancient_mummy', name: 'Ancient Mummy', level: 27, hp: 3385, speed: 90, damage: 31, exp: 17, radius: 18, tier: 'normal',
    undead: true, attackSound: 'pyramid_mummy_attack', hurtSound: 'pyramid_mummy_damage', deathSound: 'pyramid_mummy_die' },
  { id: 'isis', name: 'Isis', level: 28, hp: 3600, speed: 82, damage: 33, exp: 19, radius: 18, tier: 'normal',
    attackSound: 'pyramid_isis_attack', hurtSound: 'pyramid_isis_damage', deathSound: 'pyramid_isis_die' },
  { id: 'matyr', name: 'Matyr', level: 7, hp: 150, speed: 118, damage: 11, exp: 5, radius: 15, tier: 'normal',
    attackSound: 'pyramid_matyr_attack', hurtSound: 'pyramid_matyr_damage', deathSound: 'pyramid_matyr_die' },
  { id: 'mimic', name: 'Mimic', level: 27, hp: 2640, speed: 110, damage: 26, exp: 16, radius: 17, tier: 'normal',
    attackSound: 'pyramid_mimic_attack', hurtSound: 'pyramid_monster_metal', deathSound: 'pyramid_mimic_die2' },
];
