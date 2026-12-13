/**
 * 遊戲內百科目錄與搜尋引擎（20 個單機章節，含 jewels、移除 online）。
 * 來源對齊：docs/wiki/PLAN.md 與 build/main-B5fPZH1M.js (D0)。
 */

import { CARD_CATALOG } from '@game/items';
import { CAST_DEX_DIVISOR, primaryCombatPreview } from '@game/characters';
import {
  EQUIPMENT_CATALOG, REFINE_ORES, REFINE_STAT_STEPS, REFINE_SUCCESS_RATES, defToDamageReduction,
} from '@game/equipment';
import { RARITIES } from '@web/shared/rarity';
import {
  JEWEL_BREAK_DUST, JEWEL_COLORS, JEWEL_COLOR_META, JEWEL_CRAFT_DUST_COST, JEWEL_CRAFT_KAFRA_COST,
  JEWEL_CRAFT_QUALITY_ODDS,
} from '@game/items';
import { getFirstJobs, getSecondJobs } from '@game/jobs';
import { PET_CATALOG } from '@game/inventory';
import { STAGES } from '@game/stages';

export const WikiSectionId = {
  Start: 'start',
  Stats: 'stats',
  Damage: 'damage',
  Curves: 'curves',
  Survival: 'survival',
  Skills: 'skills',
  Quality: 'quality',
  Run: 'run',
  Deity: 'deity',
  Jobs: 'jobs',
  Progress: 'progress',
  Gear: 'gear',
  Equip: 'equip',
  Collection: 'collection',
  Cards: 'cards',
  Jewels: 'jewels',
  Stages: 'stages',
  Plaza: 'plaza',
  Pets: 'pets',
  More: 'more',
  Tower: 'tower',
} as const;

/** 百科導覽與內文共用的章節識別碼。 */
export type WikiSectionId = (typeof WikiSectionId)[keyof typeof WikiSectionId];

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
  /** 近戰／遠程／魔法技能威力倍率（對齊 soul_linker `xr(atk, rank)`） */
  readonly powerMelee: number;
  readonly powerRanged: number;
  readonly powerMagic: number;
  readonly powerHybrid: number;
  /** 近戰普攻倍率（對齊 main `L9(powerMelee, jumpMelee)`） */
  readonly basicMeleePower: number;
  /** 最大生命值與相對基礎劍士（HP=100）之生命增量 */
  readonly maxHp: number;
  readonly maxHpPct: number;
  readonly maxHpBonus: number;
  /** 基礎自然回復（HP/s，0.1 × VIT）與肉塊回復倍率（1 + 0.02 × VIT） */
  readonly regen: number;
  readonly potionMult: number;
  readonly critPct: number;
  readonly fleePct: number;
  /** 雙重施法率（%，0.1% × DEX + 0.05% × LUK） */
  readonly doubleCastPct: number;
  /** DEF 轉減傷百分比（對齊 `xJ(def) = def / (def + 80)`） */
  readonly drPct: number;
  /** 加速數值（haste × 100，對齊 `aU × AGI × 100`）與技能冷卻縮減（%） */
  readonly haste: number;
  readonly cooldownReductionPct: number;
  /** 單體（基礎 2s）／範圍（基礎 5s）詠唱時間（秒，對齊 `VP`） */
  readonly singleCastSec: number;
  readonly areaCastSec: number;
  /** DEX 帶來的單體詠唱減免百分比（0..100） */
  readonly castHaste: number;
}

/** 20 個單機適用百科章節（依原作 D0 順序，排除純線上 online 章節） */
export const WIKI_SECTIONS: readonly WikiSectionMeta[] = [
  {
    id: 'start',
    titleKey: 'wiki.guide.howToPlay',
    localizedTitles: { es: 'Cómo se juega', en: 'How to play', 'zh-TW': '怎麼玩', 'pt-BR': 'Como jogar', ja: '遊び方' },
    keywords: ["Cómo se juega", 'start', 'guide', '入門', '新手', 'inicio', '怎麼玩'],
  },
  { id: 'stats', titleKey: 'wiki.guide.stats', keywords: ["Estadísticas", 'stats', 'str', 'agi', 'vit', 'int', 'dex', 'luk', '素質', '計算機'] },
  { id: 'damage', titleKey: 'wiki.guide.damageAtkMatk', keywords: ["Daño: ATK y MATK", 'Daño', 'damage', 'atk', 'matk', 'crit', '傷害', '公式', '暴擊'] },
  {
    id: 'curves',
    titleKey: 'wiki.guide.diminishingReturnsX948d52c2',
    localizedTitles: { es: 'Valores decrecientes', en: 'Diminishing returns', 'zh-TW': '收益遞減', 'pt-BR': 'Retornos decrescentes', ja: '収穫逓減' },
    keywords: ["Valores decrecientes", 'curves', 'def', 'refine', '曲線', '減傷', '圖表', '收益遞減'],
  },
  { id: 'survival', titleKey: 'wiki.guide.defenseStatuses', keywords: ["Defensa y estados", 'Supervivencia', 'survival', 'hp', 'flee', 'dr', '生存', '迴避', '護甲'] },
  { id: 'skills', titleKey: 'wiki.guide.skills', keywords: ["Skills", 'skills', 'haste', 'area', '技能', '冷卻'] },
  { id: 'quality', titleKey: 'wiki.guide.qualities', keywords: ["Calidades", 'Calidad', 'quality', 'rarity', 'relic', '稀有度', '品質', '聖物', '詞綴'] },
  { id: 'run', titleKey: 'wiki.guide.theRun', keywords: ["La partida", 'En partida', 'run', 'potion', 'elixir', 'blessing', '藥水', '聖水', '場內'] },
  {
    id: 'deity',
    titleKey: 'wiki.guide.deityByJob',
    localizedTitles: { es: 'Deity por job', en: 'Deity by job', 'zh-TW': '各職業神祇', 'pt-BR': 'Divindade por classe', ja: '職業ごとの神格' },
    keywords: ["Deity por job", 'deity', 'odin', 'freya', 'thor', '神威', '神祇'],
  },
  { id: 'jobs', titleKey: 'wiki.guide.jobs', keywords: ["Jobs", 'Job', 'jobs', '1st', '2nd', 'talents', '職業', '轉職', '天賦'] },
  {
    id: 'progress',
    titleKey: 'wiki.guide.levelsTalents',
    localizedTitles: { es: 'Niveles y talentos', en: 'Levels & talents', 'zh-TW': '等級與天賦', 'pt-BR': 'Níveis e talentos', ja: 'レベルとタレント' },
    keywords: ["Niveles y talentos", 'progress', 'level', 'exp', '升級', '經驗', '進度', '等級'],
  },
  { id: 'gear', titleKey: 'wiki.guide.gearRefine', keywords: ["Equipo y refine", 'Refinar', 'gear', 'refine', 'blacksmith', 'ore', '精煉', '鐵匠', '礦石'] },
  { id: 'equip', titleKey: 'wiki.guide.gearBySlot', keywords: ["Equipo por pieza", 'Equipo', 'equip', 'weapon', 'armor', '裝備', '武器', '護甲'] },
  { id: 'collection', titleKey: 'wiki.guide.collectionEquipment', keywords: ['collection', 'Kafra', '收藏商店', '武器商人'] },
  { id: 'cards', titleKey: 'wiki.guide.cardsBySlot', keywords: ["Cartas por pieza", 'Cartas', 'cards', 'socket', '卡片', '插卡', 'boss'] },
  { id: 'jewels', titleKey: 'wiki.guide.jewels', keywords: ["Gemas", 'Joyero', 'jewels', 'gem', 'dust', '寶石', '珠寶', '粉塵', 'tier 3'] },
  { id: 'stages', titleKey: 'wiki.guide.stages', keywords: ["Stages", 'Expediciones', 'stages', 'mvp', 'boss', 'prontera', 'geffen', '關卡', '遠征'] },
  {
    id: 'plaza',
    titleKey: 'wiki.guide.pronteraPlaza',
    localizedTitles: { es: 'La plaza de Prontera', en: 'Prontera plaza', 'zh-TW': '普隆德拉廣場', 'pt-BR': 'A praça de Prontera', ja: 'プロンテラ広場' },
    keywords: ["La plaza de Prontera", 'plaza', 'npc', 'town', 'armero', 'weapon dealer', '普隆德拉', '城鎮', '武器商人'],
  },
  { id: 'pets', titleKey: 'wiki.guide.pets', keywords: ["Pets", 'pets', 'intimacy', '寵物', '親密度'] },
  {
    id: 'more',
    titleKey: 'wiki.guide.achievementsStory',
    localizedTitles: { es: 'Logros e historia', en: 'Achievements & story', 'zh-TW': '成就與劇情', 'pt-BR': 'Conquistas e história', ja: '実績とストーリー' },
    keywords: ["Logros e historia", 'more', 'save', 'json', 'export', '存檔', '匯出', '單機', '成就'],
  },
  { id: 'tower', titleKey: 'wiki.guide.endlessTower', keywords: ["Endless Tower", 'tower', 'endless', '魔物終結塔', '無盡'] },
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
      [sec.id, translate(sec.titleKey), ...sec.keywords].join(' '),
    );
    return tokens.every((tok) => haystack.includes(tok));
  });
}

/** 將角色規則的結果整理為百科試算與既有呼叫端需要的精度。 */
export function evaluateWikiCalculator(input: WikiCalcInput): WikiCalcOutput {
  const result = primaryCombatPreview(input, input.gearAtk, input.gearMatk, input.jobRank, 100);
  const rounded = (value: number, digits: number) => Number(value.toFixed(digits));
  return {
    meleeAtk: Math.round(result.meleeAtk),
    rangedAtk: Math.round(result.rangedAtk),
    matk: Math.round(result.matk),
    powerMelee: rounded(result.powerMelee, 4),
    powerRanged: rounded(result.powerRanged, 4),
    powerMagic: rounded(result.powerMagic, 4),
    powerHybrid: rounded(result.powerHybrid, 4),
    basicMeleePower: rounded(result.basicMeleePower, 4),
    maxHp: result.maxHp,
    maxHpPct: Math.round(result.maxHpBonus * 100),
    maxHpBonus: result.maxHp - 100,
    regen: rounded(result.regen, 2),
    potionMult: rounded(result.potionMult, 4),
    critPct: rounded(result.critChance * 100, 1),
    fleePct: rounded(result.flee * 100, 1),
    doubleCastPct: rounded(result.doubleCast * 100, 2),
    drPct: rounded(defToDamageReduction(input.gearDef) * 100, 1),
    haste: rounded(result.haste * 100, 1),
    cooldownReductionPct: rounded(result.cooldownReduction * 100, 1),
    singleCastSec: rounded(result.singleCastSec, 2),
    areaCastSec: rounded(result.areaCastSec, 2),
    castHaste: Math.min(100, Math.round(input.dex / CAST_DEX_DIVISOR.single * 100)),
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
