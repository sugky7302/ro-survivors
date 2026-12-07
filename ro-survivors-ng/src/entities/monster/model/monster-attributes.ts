/** RO 十大屬性識別碼（與原作 main-B5fPZH1M.js `_u` 一致）。 */
export const MONSTER_ELEMENTS = [
  'neutral',
  'water',
  'earth',
  'fire',
  'wind',
  'poison',
  'holy',
  'shadow',
  'ghost',
  'undead',
] as const;

export type MonsterElement = (typeof MONSTER_ELEMENTS)[number];

/** RO 防禦屬性等級（1–4）。 */
export const ELEMENT_LEVELS = [1, 2, 3, 4] as const;
export type ElementLevel = (typeof ELEMENT_LEVELS)[number];

/** RO 十大種族識別碼（與原作 main-B5fPZH1M.js `e8` 一致）。 */
export const MONSTER_RACES = [
  'formless',
  'undead',
  'brute',
  'plant',
  'insect',
  'fish',
  'demon',
  'demihuman',
  'angel',
  'dragon',
] as const;

export type MonsterRace = (typeof MONSTER_RACES)[number];

/** RO 三種體型識別碼（與原作 main-B5fPZH1M.js `t8` 一致）。 */
export const MONSTER_SIZES = ['small', 'medium', 'large'] as const;
export type MonsterSize = (typeof MONSTER_SIZES)[number];

/** 怪物的擴充屬性、種族、體型與來源紀錄（獨立於原作 `MonsterDef`）。 */
export interface MonsterAttributes {
  readonly element: MonsterElement;
  readonly elementLevel: ElementLevel;
  readonly race: MonsterRace;
  readonly size: MonsterSize;
  /** 資料來源說明（RO 資料庫或原作自創變體推導依據）。 */
  readonly source: string;
  /** 是否為原作 RO Survivors 自創變體（官方 RO 資料庫無對應原怪）。 */
  readonly custom?: boolean;
}

/**
 * 屬性顯示語系鍵（重用原作 `main-B5fPZH1M.js` `_u`；五語系字典皆已收錄）。
 * - 標題鍵：`'Elemento'`
 */
export const ELEMENT_LABEL_KEYS: Readonly<Record<MonsterElement, string>> = {
  neutral: 'Neutro',
  water: 'Agua',
  earth: 'Tierra',
  fire: 'Fuego',
  wind: 'Viento',
  poison: 'Veneno',
  holy: 'Sagrado',
  shadow: 'Sombra',
  ghost: 'Fantasma',
  undead: 'No muerto',
};

/**
 * 種族顯示語系鍵（重用原作 `main-B5fPZH1M.js` `e8`；五語系字典皆已收錄）。
 * - 標題鍵：`'Raza'`
 */
export const RACE_LABEL_KEYS: Readonly<Record<MonsterRace, string>> = {
  formless: 'Amorfo',
  undead: 'No muerto',
  brute: 'Bestia',
  plant: 'Planta',
  insect: 'Insecto',
  fish: 'Pez',
  demon: 'Demonio',
  demihuman: 'Semihumano',
  angel: 'Ángel',
  dragon: 'Dragón',
};

/**
 * 體型顯示語系鍵（重用原作 `main-B5fPZH1M.js` `t8`；五語系字典皆已收錄）。
 * - 標題鍵：`'Tamaño'`
 */
export const SIZE_LABEL_KEYS: Readonly<Record<MonsterSize, string>> = {
  small: 'Pequeño',
  medium: 'Mediano',
  large: 'Grande',
};
