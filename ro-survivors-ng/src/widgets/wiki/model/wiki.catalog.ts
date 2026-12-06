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
  /** 近戰／遠程／魔法技能威力倍率（對齊 soul_linker `xr(atk, rank)`） */
  readonly powerMelee: number;
  readonly powerRanged: number;
  readonly powerMagic: number;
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
    titleKey: 'Cómo se juega',
    localizedTitles: { es: 'Cómo se juega', en: 'How to play', 'zh-TW': '怎麼玩', 'pt-BR': 'Como jogar', ja: '遊び方' },
    keywords: ['start', 'guide', '入門', '新手', 'inicio', '怎麼玩'],
  },
  { id: 'stats', titleKey: 'Estadísticas', keywords: ['stats', 'str', 'agi', 'vit', 'int', 'dex', 'luk', '素質', '計算機'] },
  { id: 'damage', titleKey: 'Daño: ATK y MATK', keywords: ['Daño', 'damage', 'atk', 'matk', 'crit', '傷害', '公式', '爆擊'] },
  {
    id: 'curves',
    titleKey: 'Valores decrecientes',
    localizedTitles: { es: 'Valores decrecientes', en: 'Diminishing returns', 'zh-TW': '收益遞減', 'pt-BR': 'Retornos decrescentes', ja: '収穫逓減' },
    keywords: ['curves', 'def', 'refine', '曲線', '減傷', '圖表', '收益遞減'],
  },
  { id: 'survival', titleKey: 'Defensa y estados', keywords: ['Supervivencia', 'survival', 'hp', 'flee', 'dr', '生存', '迴避', '護甲'] },
  { id: 'skills', titleKey: 'Skills', keywords: ['skills', 'haste', 'area', '技能', '冷卻'] },
  { id: 'quality', titleKey: 'Calidades', keywords: ['Calidad', 'quality', 'rarity', 'relic', '稀有度', '品質', '聖物', '詞綴'] },
  { id: 'run', titleKey: 'La partida', keywords: ['En partida', 'run', 'potion', 'elixir', 'blessing', '藥水', '聖水', '場內'] },
  {
    id: 'deity',
    titleKey: 'Deity por job',
    localizedTitles: { es: 'Deity por job', en: 'Deity by job', 'zh-TW': '各職業神祇', 'pt-BR': 'Divindade por classe', ja: '職業ごとの神格' },
    keywords: ['deity', 'odin', 'freya', 'thor', '神威', '神祇'],
  },
  { id: 'jobs', titleKey: 'Jobs', keywords: ['Job', 'jobs', '1st', '2nd', 'talents', '職業', '轉職', '天賦'] },
  {
    id: 'progress',
    titleKey: 'Niveles y talentos',
    localizedTitles: { es: 'Niveles y talentos', en: 'Levels & talents', 'zh-TW': '等級與天賦', 'pt-BR': 'Níveis e talentos', ja: 'レベルとタレント' },
    keywords: ['progress', 'level', 'exp', '升級', '經驗', '進度', '等級'],
  },
  { id: 'gear', titleKey: 'Equipo y refine', keywords: ['Refinar', 'gear', 'refine', 'blacksmith', 'ore', '精煉', '鐵匠', '礦石'] },
  { id: 'equip', titleKey: 'Equipo por pieza', keywords: ['Equipo', 'equip', 'weapon', 'armor', '裝備', '武器', '護甲'] },
  { id: 'cards', titleKey: 'Cartas por pieza', keywords: ['Cartas', 'cards', 'socket', '卡片', '插卡', 'boss'] },
  { id: 'jewels', titleKey: 'Gemas', keywords: ['Joyero', 'jewels', 'gem', 'dust', '寶石', '珠寶', '粉塵', 'tier 3'] },
  { id: 'stages', titleKey: 'Stages', keywords: ['Expediciones', 'stages', 'mvp', 'boss', 'prontera', 'geffen', '關卡', '遠征'] },
  {
    id: 'plaza',
    titleKey: 'La plaza de Prontera',
    localizedTitles: { es: 'La plaza de Prontera', en: 'Prontera plaza', 'zh-TW': '普隆德拉廣場', 'pt-BR': 'A praça de Prontera', ja: 'プロンテラ広場' },
    keywords: ['plaza', 'npc', 'town', 'armero', 'weapon dealer', '普隆德拉', '城鎮', '武器商人'],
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

// 原作素質終算常數（對齊 soul_linker `P0, uU, mU, pU, aU, jP, oU, tU, IP, sU, _U, xU, SU, GP, OP, bJ` 與 main `jv`）
const WIKI_STAT_SOFTCAP_START = 50;
const WIKI_STAT_SOFTCAP_CURVE = 10;
const WIKI_POWER_DIVISOR = 15.46;
const WIKI_POWER_COEFF = 0.045;
const WIKI_POWER_RANK_JUMP = 1.25;
const WIKI_AGI_HASTE = (1 / 0.6 - 1) / 99;
const WIKI_AGI_FLEE = 0.002;
const WIKI_LUK_FLEE = 0.001;
const WIKI_LUK_CRIT = 0.003;
const WIKI_DEX_DOUBLE = 0.001;
const WIKI_LUK_DOUBLE = 0.0005;
const WIKI_VIT_HP_PCT = 0.02;
const WIKI_VIT_REGEN = 0.1;
const WIKI_VIT_POTION = 0.02;
const WIKI_BASE_HP_SWORDSMAN = 100; // main `jv()` 使用 `Ia(_e("swordsman"))`

function wikiEffectiveStat(stat: number): number {
  const excess = stat - WIKI_STAT_SOFTCAP_START;
  if (excess <= 0) return stat;
  return (
    WIKI_STAT_SOFTCAP_START +
    2 * WIKI_STAT_SOFTCAP_CURVE * (Math.sqrt(1 + excess / WIKI_STAT_SOFTCAP_CURVE) - 1)
  );
}

function wikiPowerCurve(atk: number, rank: 1 | 2): number {
  const ratio = Math.max(0, atk) / WIKI_POWER_DIVISOR;
  const value = 1 + ratio * ratio * WIKI_POWER_COEFF;
  if (rank > 1) {
    return Math.max(value, WIKI_POWER_RANK_JUMP * wikiPowerCurve(atk, 1));
  }
  return value;
}

/** 百科互動素質計算機（與原作 `jv()` / `MJ` 及 `computeBattleStats` 完全一致） */
export function evaluateWikiCalculator(input: WikiCalcInput): WikiCalcOutput {
  const effStr = wikiEffectiveStat(input.str);
  const effDex = wikiEffectiveStat(input.dex);
  const effInt = wikiEffectiveStat(input.int);

  const meleeAtkRaw = input.gearAtk + 3 * effStr;
  const rangedAtkRaw = input.gearAtk + effStr + 3 * effDex;
  const matkRaw = input.gearMatk + 3 * effInt;

  const powerMelee = wikiPowerCurve(meleeAtkRaw, input.jobRank);
  const powerRanged = wikiPowerCurve(rangedAtkRaw, input.jobRank);
  const powerMagic = wikiPowerCurve(matkRaw, input.jobRank);
  const jumpMelee = powerMelee / wikiPowerCurve(meleeAtkRaw, 1);
  const basicMeleePower = Math.pow(powerMelee / jumpMelee, 0.5) * jumpMelee;

  const maxHp = Math.max(30, Math.round(WIKI_BASE_HP_SWORDSMAN * (1 + WIKI_VIT_HP_PCT * input.vit)));
  const maxHpPct = Math.round(WIKI_VIT_HP_PCT * input.vit * 100);
  const maxHpBonus = maxHp - WIKI_BASE_HP_SWORDSMAN;
  const regen = Number((WIKI_VIT_REGEN * input.vit).toFixed(2));
  const potionMult = Number((1 + WIKI_VIT_POTION * input.vit).toFixed(4));

  const critPct = Number(((0.03 + WIKI_LUK_CRIT * input.luk) * 100).toFixed(1));
  const fleeRaw = Math.min(0.5, WIKI_AGI_FLEE * input.agi + WIKI_LUK_FLEE * input.luk);
  const fleePct = Number((fleeRaw * 100).toFixed(1));
  const doubleCastPct = Number(((WIKI_DEX_DOUBLE * input.dex + WIKI_LUK_DOUBLE * input.luk) * 100).toFixed(2));

  const drPct = Number((defToDamageReduction(input.gearDef) * 100).toFixed(1));
  const hasteRaw = WIKI_AGI_HASTE * input.agi;
  const haste = Number((hasteRaw * 100).toFixed(1));
  const cooldownReductionPct = Number(((1 - 1 / (1 + hasteRaw)) * 100).toFixed(1));

  const singleCastSec = Number((2 * Math.max(0, 1 - input.dex / 100)).toFixed(2));
  const areaCastSec = Number((5 * Math.max(0, 1 - input.dex / 150)).toFixed(2));
  const castHaste = Math.min(100, Math.round(input.dex));

  return {
    meleeAtk: Math.round(meleeAtkRaw),
    rangedAtk: Math.round(rangedAtkRaw),
    matk: Math.round(matkRaw),
    powerMelee: Number(powerMelee.toFixed(4)),
    powerRanged: Number(powerRanged.toFixed(4)),
    powerMagic: Number(powerMagic.toFixed(4)),
    basicMeleePower: Number(basicMeleePower.toFixed(4)),
    maxHp,
    maxHpPct,
    maxHpBonus,
    regen,
    potionMult,
    critPct,
    fleePct,
    doubleCastPct,
    drPct,
    haste,
    cooldownReductionPct,
    singleCastSec,
    areaCastSec,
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
