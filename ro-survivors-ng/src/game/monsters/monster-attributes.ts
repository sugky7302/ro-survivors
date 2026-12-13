/** RO 十大屬性識別碼（與原作 main-B5fPZH1M.js `_u` 一致）。 */
export const MonsterElement = {
  Neutral: 'neutral',
  Water: 'water',
  Earth: 'earth',
  Fire: 'fire',
  Wind: 'wind',
  Poison: 'poison',
  Holy: 'holy',
  Shadow: 'shadow',
  Ghost: 'ghost',
  Undead: 'undead',
} as const;

/** 依原作順序列出所有識別碼。 */
export const MONSTER_ELEMENTS = Object.values(MonsterElement);

/** 由 MonsterElement 常數取得可用值。 */
export type MonsterElement = (typeof MonsterElement)[keyof typeof MonsterElement];

/** RO 防禦屬性等級（1–4）。 */
export const ELEMENT_LEVELS = [1, 2, 3, 4] as const;
/** 限定防守方可用的屬性等級，供克制與抗性查表。 */
export type ElementLevel = (typeof ELEMENT_LEVELS)[number];

/** RO 十大種族識別碼（與原作 main-B5fPZH1M.js `e8` 一致）。 */
export const MonsterRace = {
  Formless: 'formless',
  Undead: 'undead',
  Brute: 'brute',
  Plant: 'plant',
  Insect: 'insect',
  Fish: 'fish',
  Demon: 'demon',
  Demihuman: 'demihuman',
  Angel: 'angel',
  Dragon: 'dragon',
} as const;

/** 依原作順序列出所有識別碼。 */
export const MONSTER_RACES = Object.values(MonsterRace);

/** 由 MonsterRace 常數取得可用值。 */
export type MonsterRace = (typeof MonsterRace)[keyof typeof MonsterRace];

/** RO 三種體型識別碼（與原作 main-B5fPZH1M.js `t8` 一致）。 */
export const MonsterSize = {
  Small: 'small',
  Medium: 'medium',
  Large: 'large',
} as const;

/** 依原作順序列出所有識別碼。 */
export const MONSTER_SIZES = Object.values(MonsterSize);
/** 由 MonsterSize 常數取得可用值。 */
export type MonsterSize = (typeof MonsterSize)[keyof typeof MonsterSize];

/**
 * 原作簡化屬性克制對照表（`main-B5fPZH1M.js` `@468282` `vv`）。
 * 攻擊屬性對列表中的防禦屬性造成 `1.5×` 傷害。
 */
export const ORIGINAL_ELEMENT_STRENGTHS: Readonly<Partial<Record<MonsterElement, readonly MonsterElement[]>>> = {
  water: ['fire'],
  fire: ['earth'],
  earth: ['wind'],
  wind: ['water'],
  holy: ['shadow', 'undead'],
  ghost: ['ghost'],
};

/**
 * 原作簡化同屬性抗性清單（`main-B5fPZH1M.js` `@468388` `yA`）。
 * 此五種屬性攻擊同屬性目標時傷害為 `0.75×`。
 */
export const ORIGINAL_ELEMENT_SELF_RESIST: readonly MonsterElement[] = [
  'water',
  'fire',
  'earth',
  'wind',
  'holy',
];

/**
 * 查詢原作簡化規則下克制指定防禦屬性的攻擊屬性清單（`main-B5fPZH1M.js` `@468680` `n8`）。
 */
export function getOriginalElementWeaknesses(defenseElement: MonsterElement): readonly MonsterElement[] {
  const result: MonsterElement[] = [];
  for (const [attackElement, targets] of Object.entries(ORIGINAL_ELEMENT_STRENGTHS) as [
    MonsterElement,
    readonly MonsterElement[],
  ][]) {
    if (targets.includes(defenseElement)) {
      result.push(attackElement);
    }
  }
  return result;
}

/**
 * 查詢原作簡化規則下指定防禦屬性所抵抗的同屬性（`main-B5fPZH1M.js` `@468747` `o8`）。
 * 僅水、火、地、風、聖回傳自身屬性；其餘屬性回傳 `null`。
 */
export function getOriginalElementResistance(defenseElement: MonsterElement): MonsterElement | null {
  return ORIGINAL_ELEMENT_SELF_RESIST.includes(defenseElement) ? defenseElement : null;
}

/**
 * 屬性顯示語系鍵（重用原作 `main-B5fPZH1M.js` `_u`；五語系字典皆已收錄）。
 * - 標題鍵：`'Elemento'`
 */
export const ELEMENT_LABEL_KEYS: Readonly<Record<MonsterElement, string>> = {
  neutral: 'monster.attribute.element.neutral',
  water: 'monster.attribute.element.water',
  earth: 'monster.attribute.element.earth',
  fire: 'monster.attribute.element.fire',
  wind: 'monster.attribute.element.wind',
  poison: 'monster.attribute.element.poison',
  holy: 'monster.attribute.element.holy',
  shadow: 'monster.attribute.element.shadow',
  ghost: 'monster.attribute.element.ghost',
  undead: 'monster.attribute.element.undead',
};

/**
 * 種族顯示語系鍵（重用原作 `main-B5fPZH1M.js` `e8`；五語系字典皆已收錄）。
 * - 標題鍵：`'Raza'`
 */
export const RACE_LABEL_KEYS: Readonly<Record<MonsterRace, string>> = {
  formless: 'monster.attribute.race.formless',
  undead: 'monster.attribute.race.undead',
  brute: 'monster.attribute.race.brute',
  plant: 'monster.attribute.race.plant',
  insect: 'monster.attribute.race.insect',
  fish: 'monster.attribute.race.fish',
  demon: 'monster.attribute.race.demon',
  demihuman: 'monster.attribute.race.demihuman',
  angel: 'monster.attribute.race.angel',
  dragon: 'monster.attribute.race.dragon',
};

/**
 * 體型顯示語系鍵（重用原作 `main-B5fPZH1M.js` `t8`；五語系字典皆已收錄）。
 * - 標題鍵：`'Tamaño'`
 */
export const SIZE_LABEL_KEYS: Readonly<Record<MonsterSize, string>> = {
  small: 'monster.attribute.size.small',
  medium: 'monster.attribute.size.medium',
  large: 'monster.attribute.size.large',
};
