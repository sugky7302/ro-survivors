import type { MonsterAttributes } from '../monster-attributes';
import type { MonsterDef } from '../monster';

/**
 * E6-1。等級落在金字塔 Lv 41–50。
 * 一般怪以 goblin_4、goblin_5 和 goblin_steam 的 HP、傷害與 EXP 向上延伸。
 * Mini 以 goblin_steamrider 為基準。移速與碰撞半徑沿用本機金字塔素材對應設定。
 */
export const EXPANDED_MONSTERS: readonly MonsterDef[] = [
  { id: 'verit', name: 'Verit', level: 41, hp: 7600, speed: 110, damage: 53, exp: 27, radius: 15, tier: 'normal' },
  { id: 'mummy', name: 'Mummy', level: 43, hp: 8400, speed: 70, damage: 55, exp: 28, radius: 17, tier: 'normal' },
  { id: 'matyr', name: 'Matyr', level: 44, hp: 8000, speed: 140, damage: 56, exp: 28, radius: 15, tier: 'normal' },
  { id: 'isis', name: 'Isis', level: 46, hp: 9200, speed: 95, damage: 59, exp: 30, radius: 17, tier: 'normal' },
  { id: 'minorous', name: 'Minorous', level: 48, hp: 10300, speed: 100, damage: 62, exp: 31, radius: 19, tier: 'normal' },
  { id: 'side_winder', name: 'Sidewinder', level: 49, hp: 10800, speed: 110, damage: 64, exp: 32, radius: 16, tier: 'normal' },
  { id: 'ancient_mummy', name: 'Ancient Mummy', level: 50, hp: 460000, speed: 85, damage: 79, exp: 950, radius: 24, tier: 'mini', scale: 1.5 },
];

function ro(
  element: MonsterAttributes['element'], elementLevel: MonsterAttributes['elementLevel'],
  race: MonsterAttributes['race'], size: MonsterAttributes['size'],
): MonsterAttributes {
  return { element, elementLevel, race, size, source: 'RO Renewal', inOriginalJr: false };
}

export const EXPANDED_MONSTER_ATTRIBUTES: Readonly<Record<string, MonsterAttributes>> = {
  verit: ro('undead', 1, 'undead', 'medium'),
  mummy: ro('undead', 2, 'undead', 'medium'),
  matyr: ro('shadow', 1, 'brute', 'medium'),
  isis: ro('shadow', 1, 'demon', 'large'),
  minorous: ro('fire', 2, 'brute', 'large'),
  side_winder: ro('poison', 1, 'brute', 'medium'),
  ancient_mummy: ro('undead', 2, 'undead', 'medium'),
};
