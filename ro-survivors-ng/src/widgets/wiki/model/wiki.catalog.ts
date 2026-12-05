/**
 * 遊戲內百科目錄與搜尋引擎（20 個單機章節，含 jewels、移除 online）。
 * 來源對齊：docs/wiki/PLAN.md 與 build/main-B5fPZH1M.js (D0)。
 */

import { CARD_CATALOG } from '@entities/card';
import { EQUIPMENT_CATALOG, RARITIES, REFINE_ORES, REFINE_STAT_STEPS, REFINE_SUCCESS_RATES, defToDamageReduction } from '@entities/item';
import { JEWEL_BREAK_DUST, JEWEL_COLORS, JEWEL_COLOR_META, JEWEL_CRAFT_DUST_COST, JEWEL_CRAFT_KAFRA_COST, JEWEL_CRAFT_QUALITY_ODDS } from '@entities/jewel';
import { getFirstJobs, getSecondJobs } from '@entities/job';
import { PET_CATALOG } from '@entities/pet';
import { STAGES } from '@entities/stage';

export type WikiSectionId =
  | 'start'
  | 'stats'
  | 'damage'
  | 'curves'
  | 'survival'
  | 'skills'
  | 'quality'
  | 'run'
  | 'deity'
  | 'jobs'
  | 'progress'
  | 'gear'
  | 'equip'
  | 'cards'
  | 'jewels'
  | 'stages'
  | 'plaza'
  | 'pets'
  | 'more'
  | 'tower';

export interface WikiSectionMeta {
  readonly id: WikiSectionId;
  readonly titleKey: string;
  readonly localizedTitles?: Readonly<Record<string, string>>;
  readonly keywords: readonly string[];
}

export interface WikiCalcInput {
  readonly str: number;
  readonly agi: number;
  readonly vit: number;
  readonly int: number;
  readonly dex: number;
  readonly luk: number;
  readonly gearAtk: number;
  readonly gearMatk: number;
  readonly gearDef: number;
  readonly jobRank: 1 | 2;
}

export interface WikiCalcOutput {
  readonly meleeAtk: number;
  readonly rangedAtk: number;
  readonly matk: number;
  readonly maxHpBonus: number;
  readonly critPct: number;
  readonly fleePct: number;
  readonly drPct: number;
  readonly haste: number;
  readonly castHaste: number;
}

/** 20 個單機適用百科章節（依原作 D0 順序，排除純線上 online 章節） */
export const WIKI_SECTIONS: readonly WikiSectionMeta[] = [
  {
    id: 'start',
    titleKey: 'Cómo se juega',
    localizedTitles: { es: 'Cómo se juega', en: 'How to play', 'zh-TW': '怎麼玩', 'pt-BR': 'Como jogar', ja: '遊び方' },
    keywords: ['start', 'guide', '入門', '新手', 'inicio', '怎麼玩'],
  },
  { id: 'stats', titleKey: 'Estadísticas', keywords: ['stats', 'str', 'agi', 'vit', 'int', 'dex', 'luk', '素質', '計算機'] },
  { id: 'damage', titleKey: 'Daño', keywords: ['damage', 'atk', 'matk', 'crit', '傷害', '公式', '爆擊'] },
  {
    id: 'curves',
    titleKey: 'Valores decrecientes',
    localizedTitles: { es: 'Valores decrecientes', en: 'Diminishing returns', 'zh-TW': '收益遞減', 'pt-BR': 'Retornos decrescentes', ja: '収穫逓減' },
    keywords: ['curves', 'def', 'refine', '曲線', '減傷', '圖表', '收益遞減'],
  },
  { id: 'survival', titleKey: 'Supervivencia', keywords: ['survival', 'hp', 'flee', 'dr', '生存', '迴避', '護甲'] },
  { id: 'skills', titleKey: 'Skills', keywords: ['skills', 'haste', 'area', '技能', '冷卻'] },
  { id: 'quality', titleKey: 'Calidad', keywords: ['quality', 'rarity', 'relic', '稀有度', '品質', '聖物', '詞綴'] },
  { id: 'run', titleKey: 'En partida', keywords: ['run', 'potion', 'elixir', 'blessing', '藥水', '聖水', '場內'] },
  {
    id: 'deity',
    titleKey: 'Deity por job',
    localizedTitles: { es: 'Deity por job', en: 'Deity by job', 'zh-TW': '各職業神祇', 'pt-BR': 'Divindade por classe', ja: '職業ごとの神格' },
    keywords: ['deity', 'odin', 'freya', 'thor', '神威', '神祇'],
  },
  { id: 'jobs', titleKey: 'Job', keywords: ['jobs', '1st', '2nd', 'talents', '職業', '轉職', '天賦'] },
  {
    id: 'progress',
    titleKey: 'Niveles y talentos',
    localizedTitles: { es: 'Niveles y talentos', en: 'Levels & talents', 'zh-TW': '等級與天賦', 'pt-BR': 'Níveis e talentos', ja: 'レベルとタレント' },
    keywords: ['progress', 'level', 'exp', '升級', '經驗', '進度', '等級'],
  },
  { id: 'gear', titleKey: 'Refinar', keywords: ['gear', 'refine', 'blacksmith', 'ore', '精煉', '鐵匠', '礦石'] },
  { id: 'equip', titleKey: 'Equipo', keywords: ['equip', 'weapon', 'armor', '裝備', '武器', '護甲'] },
  { id: 'cards', titleKey: 'Cartas', keywords: ['cards', 'socket', '卡片', '插卡', 'boss'] },
  { id: 'jewels', titleKey: 'Joyero', keywords: ['jewels', 'gem', 'dust', '寶石', '珠寶', '粉塵', 'tier 3'] },
  { id: 'stages', titleKey: 'Expediciones', keywords: ['stages', 'mvp', 'boss', 'prontera', 'geffen', '關卡', '遠征'] },
  {
    id: 'plaza',
    titleKey: 'La plaza de Prontera',
    localizedTitles: { es: 'La plaza de Prontera', en: 'Prontera plaza', 'zh-TW': '普隆德拉廣場', 'pt-BR': 'A praça de Prontera', ja: 'プロンテラ広場' },
    keywords: ['plaza', 'npc', 'town', '普隆德拉', '城鎮'],
  },
  { id: 'pets', titleKey: 'Pets', keywords: ['pets', 'intimacy', '寵物', '親密度'] },
  {
    id: 'more',
    titleKey: 'Logros e historia',
    localizedTitles: { es: 'Logros e historia', en: 'Achievements & story', 'zh-TW': '成就與劇情', 'pt-BR': 'Conquistas e história', ja: '実績とストーリー' },
    keywords: ['more', 'save', 'json', 'export', '存檔', '匯出', '單機', '成就'],
  },
  { id: 'tower', titleKey: 'Endless Tower', keywords: ['tower', 'endless', '魔物終結塔', '無盡'] },
];

/** 全形轉半形與小寫正規化（供多語系檢索使用） */
export function normalizeWikiQuery(raw: string): string {
  return raw
    .normalize('NFKC')
    .trim()
    .toLowerCase();
}

/** 依多關鍵字交集篩選章節清單 */
export function filterWikiSections(
  query: string,
  translate: (key: string) => string = (k) => k,
): readonly WikiSectionMeta[] {
  const normalized = normalizeWikiQuery(query);
  if (!normalized) return WIKI_SECTIONS;
  const tokens = normalized.split(/\s+/).filter(Boolean);
  return WIKI_SECTIONS.filter((sec) => {
    const haystack = normalizeWikiQuery(
      [sec.id, sec.titleKey, translate(sec.titleKey), ...sec.keywords].join(' '),
    );
    return tokens.every((tok) => haystack.includes(tok));
  });
}

/** 百科互動素質計算機（與角色面板衍生公式一致） */
export function evaluateWikiCalculator(input: WikiCalcInput): WikiCalcOutput {
  const rankBonus = input.jobRank === 2 ? 1.1 : 1;
  const meleeAtk = Math.round((input.gearAtk + input.str * 3) * rankBonus);
  const rangedAtk = Math.round((input.gearAtk + input.str + input.dex * 3) * rankBonus);
  const matk = Math.round((input.gearMatk + input.int * 3) * rankBonus);
  const maxHpBonus = Math.round(input.vit * 12);
  const critPct = Math.round((3 + input.luk * 0.3) * 10) / 10;
  const fleePct = Math.min(50, Math.round(input.agi * 0.5 * 10) / 10);
  const totalDef = input.gearDef + input.vit * 0.5;
  const drPct = Math.min(60, Math.round(defToDamageReduction(totalDef) * 1000) / 10);
  const haste = Math.round(input.agi * 0.4);
  const castHaste = Math.round(input.dex * 0.5);

  return {
    meleeAtk,
    rangedAtk,
    matk,
    maxHpBonus,
    critPct,
    fleePct,
    drPct,
    haste,
    castHaste,
  };
}

/** 彙總百科所需的實體靜態資料快照（直接引用 entities，零硬編碼脫節） */
export const WIKI_DATA_SNAPSHOT = {
  firstJobs: getFirstJobs(),
  secondJobsOf: getSecondJobs,
  rarities: RARITIES,
  refineRates: REFINE_SUCCESS_RATES,
  refineSteps: REFINE_STAT_STEPS,
  refineOres: REFINE_ORES,
  equipmentList: Object.values(EQUIPMENT_CATALOG),
  cardList: Object.values(CARD_CATALOG),
  jewelColors: JEWEL_COLORS,
  jewelMeta: JEWEL_COLOR_META,
  jewelBreakDust: JEWEL_BREAK_DUST,
  jewelCraftDust: JEWEL_CRAFT_DUST_COST,
  jewelCraftKafra: JEWEL_CRAFT_KAFRA_COST,
  jewelCraftOdds: JEWEL_CRAFT_QUALITY_ODDS,
  stages: STAGES,
  pets: PET_CATALOG,
} as const;
