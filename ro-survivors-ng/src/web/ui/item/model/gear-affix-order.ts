const ELEMENTS = ['neutral', 'fire', 'water', 'wind', 'earth', 'poison', 'holy', 'dark', 'ghost'];

// 同一列的詞綴鍵與戰鬥效果鍵共用順位，讓穩定排序保留同類欄位的取得順序。
const GROUPS = [
  ['str'], ['agi'], ['vit'], ['int'], ['dex'], ['luk'],
  ['dmg', 'damageMult'], ['basic'], ['attackRate'],
  ['crit', 'critChance'], ['critDmg', 'critMult'],
  ['cd', 'haste', 'skillCooldown'], ['cast', 'castHaste'], ['doubleChance'], ['echoRate', 'extraEcho'],
  ['area', 'areaMult', 'skillArea'], ['reachMult'], ['extraProjectiles', 'skillProjectile'],
  ['projSpeedMult'], ['pierce', 'pierceChance'],
  ['shape_physical'], ['shape_magic'], ['dotDmg'], ['skillSummon'], ['skillHealing'],
  ...ELEMENTS.map(element => ['damage_' + element]),
  ['shape_melee'], ['shape_projectile'], ['shape_rangedStrike'], ['shape_aura'], ['shape_ground'],
  ['shape_orbit'], ['shape_area', 'skillShapeDamage'],
  ['skillLevel'], ['skill'],
  ['bossUndeadMult'], ['lowHpDamage'], ['more_melee', 'more_projectile', 'more_area', 'more_magic'],
  ['hp', 'maxHp'], ['maxHpPct'], ['regen'], ['potionMult'],
  ['armor'], ['damageReduction'], ['flee', 'dodge'],
  ...ELEMENTS.map(element => ['resist_' + element]),
  ['spd', 'speedMult'], ['stunChance'], ['pickup', 'pickupRadius'],
  ['exp', 'expMult'], ['zeny', 'zenyMult'], ['discovery'],
];

const ORDER = new Map(GROUPS.flatMap((keys, index) => keys.map(key => [key, index] as const)));

/** 取得裝備詞綴的顯示順位。舊制元素與形態由 skill 指定，未知詞綴排在末尾。 */
export function gearAffixOrder(stat: string, skill?: string): number {
  if (stat === 'skillElement') stat = 'damage_' + skill;
  if (stat === 'skillShapeDamage' && skill) stat = 'shape_' + skill;
  return ORDER.get(stat) ?? (stat.startsWith('shape_') ? ORDER.get('shape_area')! : GROUPS.length);
}
