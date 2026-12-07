import type { MonsterAttributes } from '../monster-attributes';
import type { MonsterDef } from '../monster';

/**
 * E6 官網版本擴充怪物定義。
 * - E6-1 金字塔（Lv 41–50）：以 goblin_4、goblin_5 和 goblin_steam 的 HP、傷害與 EXP 向上延伸。
 * - E6-2 普隆德拉迷宮（Lv 51–60）：接在金字塔 side_winder（Lv 49，HP 10,800，傷害 64）之後等比延伸。
 * - E6-3 獸人村（Lv 61–70）：接在迷宮 baphomet_jr（Lv 58，HP 16,200，傷害 78）之後等比延伸；
 *   orc_archer 沿用原作 skel_archer / kobold_archer / goblin_archer 箭矢遠程投射物機制。
 * 移速與碰撞半徑沿用本機素材對應設定。
 */
export const EXPANDED_MONSTERS: readonly MonsterDef[] = [
  { id: 'verit', name: 'Verit', level: 41, hp: 7600, speed: 110, damage: 53, exp: 27, radius: 15, tier: 'normal' },
  { id: 'mummy', name: 'Mummy', level: 43, hp: 8400, speed: 70, damage: 55, exp: 28, radius: 17, tier: 'normal' },
  { id: 'matyr', name: 'Matyr', level: 44, hp: 8000, speed: 140, damage: 56, exp: 28, radius: 15, tier: 'normal' },
  { id: 'isis', name: 'Isis', level: 46, hp: 9200, speed: 95, damage: 59, exp: 30, radius: 17, tier: 'normal' },
  { id: 'minorous', name: 'Minorous', level: 48, hp: 10300, speed: 100, damage: 62, exp: 31, radius: 19, tier: 'normal' },
  { id: 'side_winder', name: 'Sidewinder', level: 49, hp: 10800, speed: 110, damage: 64, exp: 32, radius: 16, tier: 'normal' },
  { id: 'ancient_mummy', name: 'Ancient Mummy', level: 50, hp: 460000, speed: 85, damage: 79, exp: 950, radius: 24, tier: 'mini', scale: 1.5 },
  { id: 'hunter_fly', name: 'Hunter Fly', level: 52, hp: 12200, speed: 145, damage: 68, exp: 35, radius: 15, tier: 'normal' },
  { id: 'killer_mantis', name: 'Killer Mantis', level: 55, hp: 14000, speed: 105, damage: 73, exp: 38, radius: 18, tier: 'normal' },
  { id: 'baphomet_jr', name: 'Baphomet Jr.', level: 58, hp: 16200, speed: 115, damage: 78, exp: 41, radius: 17, tier: 'normal' },
  { id: 'orc_baby', name: 'Orc Baby', level: 61, hp: 17600, speed: 120, damage: 82, exp: 44, radius: 15, tier: 'normal' },
  { id: 'orc_zombie', name: 'Orc Zombie', level: 64, hp: 19800, speed: 88, damage: 86, exp: 47, radius: 18, tier: 'normal' },
  {
    id: 'orc_archer', name: 'Orc Archer', level: 67, hp: 18600, speed: 65, damage: 90, exp: 50, radius: 16, tier: 'normal',
    ranged: { range: 380, cd: 3.2, warn: 0, windup: 0.3, radius: 0, fx: 'fx_arrow', arrow: 560 },
  },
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
  hunter_fly: ro('wind', 2, 'insect', 'small'),
  killer_mantis: ro('earth', 1, 'insect', 'medium'),
  baphomet_jr: ro('shadow', 1, 'demon', 'small'),
  orc_baby: ro('earth', 1, 'demihuman', 'small'),
  orc_zombie: ro('undead', 1, 'undead', 'medium'),
  orc_archer: ro('earth', 1, 'demihuman', 'medium'),
};
