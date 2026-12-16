import {
  FORGE_AFFIX_BANDS, FORGE_FIXED_STATS, FORGE_MAX_REFINE, FORGE_MILESTONES, FORGE_PILOT,
  FORGE_PITY_POINTS, FORGE_QUALITIES, FORGE_RANDOM_STATS, FORGE_STEPS,
} from './forge.catalog';
import { FORGE_SHIELD_EFFECTS } from './forge-shield.rules';
import { ForgeQuality } from './forge.constants';
import { type ForgeQualityRule, type ForgeStep } from './forge.types';
import { ForgeSkillEffectKind } from './forge-skill-effect';
import { affixEffectKey, innateEffectKeys } from './affix-overlap.rules';
import { EQUIPMENT_CATALOG } from './equipment.catalog';
import { GearSlotKind, SecondaryAffixStat, type GearAffix, type GearInstance, type RefineKind } from './equipment.types';

/** 將效果與擲值分位保存在實例。升階時只變更數值區間。 */
export interface ForgeRoll {
  readonly stat: GearAffix['stat'];
  readonly skill?: string;
  readonly tierRoll: number;
  readonly valueRoll: number;
}

/** 保存已支付的候選、保底與裝備起始品質。沒有此欄位的裝備使用舊制。 */
export interface ForgeState {
  readonly version: 1;
  readonly startQuality: ForgeQuality;
  /** 已拆開精煉與升階的品質。缺省時以舊門檻計算，供舊局與舊存檔讀取。 */
  readonly refineQuality?: ForgeQuality;
  /** 已用獨立升階寫入 T 階詞綴。舊鑄造分位不再用於這件裝備。 */
  readonly tieredAffixes?: true;
  /** 舊最高品質的已取得或待選詞綴繼續使用原來的數值與欄位。 */
  readonly legacyRelic?: true;
  readonly failures: number;
  readonly rolls: readonly ForgeRoll[];
  readonly pending?: { readonly level: number; readonly choices: ForgeChoices; readonly conversion?: true };
  readonly locks?: readonly number[];
  readonly rerollsUsed?: number;
  readonly reroll?: { readonly index: number; readonly choices: ForgeChoices };
  readonly legacy?: {
    readonly quality?: number;
    readonly refine?: number;
    readonly cards: readonly (number | null)[];
    readonly jewels?: readonly unknown[];
    readonly affixes?: readonly unknown[];
  };
}

/** 保存一次確認所用的三個不同候選。 */
export type ForgeChoices = readonly [ForgeRoll, ForgeRoll, ForgeRoll];

/** 可逐件轉換的符文底材。新制掉落仍由測試開關決定。 */
export function isForgeBase(itemId: number): boolean {
  const def = EQUIPMENT_CATALOG[itemId];
  return !!def && !def.starter && (
    def.slot === GearSlotKind.Weapon || def.slot === GearSlotKind.Shield || def.slot === GearSlotKind.Armor ||
    def.slot === GearSlotKind.Garment || def.slot === GearSlotKind.Shoes
  );
}

/** 資源已由呼叫端驗證後，回傳唯一一次精煉應保存的裝備。 */
export interface ForgeAttempt<G> {
  readonly gear: G;
  readonly success: boolean;
  readonly step: ForgeStep;
}

/** 判斷存檔值是否可當作鍵值記錄檢查。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** 檢查已存擲值和目標是否屬於首批測試基底。 */
function isForgeRoll(value: unknown): value is ForgeRoll {
  /** 檢查存檔中的擲值是否落在含零、不含一的區間。 */
  const fraction = (n: unknown) => typeof n === 'number' && n >= 0 && n < 1;
  if (!isRecord(value) || !fraction(value['tierRoll']) || !fraction(value['valueRoll'])) return false;
  return isBaseForgeRoll(value) || FORGE_SHIELD_EFFECTS.some((effect) =>
    effect.stat === value['stat'] && ('skill' in effect ? effect.skill : undefined) === value['skill']);
}

/** 基本候選沒有技能或元素目標。 */
function isBaseForgeRoll(roll: { readonly stat?: unknown; readonly skill?: unknown }): boolean {
  return (FORGE_RANDOM_STATS as readonly unknown[]).includes(roll.stat) && roll.skill === undefined;
}

/** 檢查此品質是否允許指定的效果。 */
function allowsForgeRoll(roll: ForgeRoll, rule: ForgeQualityRule): boolean {
  return isBaseForgeRoll(roll) || FORGE_SHIELD_EFFECTS.some((effect) =>
    effect.stat === roll.stat && ('skill' in effect ? effect.skill : undefined) === roll.skill && rule.kinds.includes(effect.kind));
}

const LEGACY_RELIC_QUALITY = 6;
const legacyRelicRule: ForgeQualityRule = {
  ...FORGE_QUALITIES[ForgeQuality.Artifact], random: 5, tiers: [3, 4], baseMultiplier: 1.24, score: 9,
};

/** 計算已達門檻數。讀取舊資料時以舊上限確認是否曾到第八階。 */
function reachedForgeQuality(start: number, refine: number): number {
  return start + FORGE_MILESTONES.filter((level) => level <= refine).length;
}

/** 取得已達成門檻後的品質，滿品質時不再升階。 */
export function forgeQualityAt(start: ForgeQuality, refine: number): ForgeQuality {
  return Math.min(ForgeQuality.Artifact, reachedForgeQuality(start, refine)) as ForgeQuality;
}

/** 取得指定精煉預覽等級的實際品質。已遷移實例固定使用儲存的品質。 */
export function forgeQualityForState(state: ForgeState, level: number): ForgeQuality {
  return state.refineQuality ?? forgeQualityAt(state.startQuality, level);
}

/** 取得攻防或詞綴用的品質規則。舊最高品質保留原有強度，顯示品質仍是遺物。 */
export function forgeRuleAt(state: ForgeState, level: number): ForgeQualityRule {
  const quality = forgeQualityForState(state, level);
  return quality === ForgeQuality.Artifact && state.legacyRelic ? legacyRelicRule : FORGE_QUALITIES[quality];
}

/** 檢查保存的候選是否能以同一個實例與等級繼續選擇。 */
export function readForgeState(gear: Pick<GearInstance, 'itemId' | 'forge' | 'refine' | 'quality'>): ForgeState | undefined {
  const data = gear.forge;
  const level = gear.refine ?? 0;
  if (!isForgeBase(gear.itemId) || !isRecord(data) || data['version'] !== 1 ||
      (data['startQuality'] !== LEGACY_RELIC_QUALITY && !Object.values(ForgeQuality).includes(data['startQuality'] as ForgeQuality)) ||
      (data['refineQuality'] !== undefined && !Object.values(ForgeQuality).includes(data['refineQuality'] as ForgeQuality)) ||
      (data['tieredAffixes'] !== undefined && data['tieredAffixes'] !== true) ||
      (data['legacyRelic'] !== undefined && data['legacyRelic'] !== true) ||
      !Number.isInteger(level) || level < 0 || level > FORGE_MAX_REFINE ||
      !Number.isInteger(data['failures']) || Number(data['failures']) < 0 || Number(data['failures']) > 7 ||
      !Array.isArray(data['rolls']) || !data['rolls'].every(isForgeRoll)) return undefined;
  if (data['tieredAffixes'] === true) {
    const upgraded = data as unknown as ForgeState;
    return upgraded.refineQuality !== undefined && !upgraded.pending && !upgraded.reroll &&
      upgraded.rolls.length === 0 && !upgraded.locks?.length ? upgraded : undefined;
  }
  const start = data['startQuality'] as number;
  const reachedLegacy = reachedForgeQuality(start, level) >= LEGACY_RELIC_QUALITY;
  const saved = data as unknown as ForgeState;
  const legacyRelic = saved.legacyRelic || (saved.refineQuality === undefined && reachedLegacy && (
    gear.quality === LEGACY_RELIC_QUALITY || start === LEGACY_RELIC_QUALITY ||
    saved.rolls.length === legacyRelicRule.random || (!!saved.pending && saved.rolls.length === legacyRelicRule.random - 1)
  ));
  const state: ForgeState = legacyRelic && (!saved.legacyRelic || start === LEGACY_RELIC_QUALITY)
    ? { ...saved, startQuality: Math.min(start, ForgeQuality.Artifact) as ForgeQuality, legacyRelic: true }
    : saved;
  const rule = forgeRuleAt(state, level);
  if (legacyRelic && rule !== legacyRelicRule) return undefined;
  const picked = state.rolls.map(rollKey);
  const specials = state.rolls.filter((roll) => !isBaseForgeRoll(roll)).length;
  if (new Set(picked).size !== picked.length || specials > rule.specialLimit ||
      !state.rolls.every((roll) => allowsForgeRoll(roll, rule))) return undefined;
  const locks = state.locks ?? [];
  if (!Array.isArray(locks) || locks.length > 2 || new Set(locks).size !== locks.length ||
      !locks.every((index) => Number.isInteger(index) && index >= 0 && index < state.rolls.length) ||
      (locks.length > 0 && rule.specialLimit === 0)) return undefined;
  const used = state.rerollsUsed ?? 0;
  if (!Number.isInteger(used) || used < 0 || used > FORGE_REROLL_LIMIT) return undefined;
  const { pending, reroll } = state;
  if (reroll !== undefined) {
    if (pending || !isRecord(reroll) || !Number.isInteger(reroll.index) || reroll.index < 0 ||
        reroll.index >= state.rolls.length || locks.includes(reroll.index) || used >= FORGE_REROLL_LIMIT ||
        !rule.specialLimit ||
        !validChoices(reroll.choices, state.rolls.filter((_, index) => index !== reroll.index), rule)) return undefined;
  }
  if (pending === undefined) return state.rolls.length === rule.random ? state : undefined;
  const grew = legacyRelic
    ? reachedLegacy && reachedForgeQuality(start, level - 1) < LEGACY_RELIC_QUALITY
    : rule.random > FORGE_QUALITIES[forgeQualityAt(state.startQuality, level - 1)].random;
  if (!isRecord(pending) || pending.level !== level || state.failures !== 0) return undefined;
  const withinSlots = pending.conversion === true
    ? !!state.legacy && state.rolls.length < rule.random
    : grew && state.rolls.length === rule.random - 1;
  return withinSlots && validChoices(pending.choices, state.rolls, rule) ? state : undefined;
}

/** 固定舊制已達品質並回傳可補發的粉塵。已遷移或無效的資料不再計算。 */
export function lockForgeRefineQuality<G extends Pick<GearInstance, 'itemId' | 'forge' | 'refine' | 'quality'>>(
  gear: G,
): { readonly gear: G; readonly dust: number } | undefined {
  const state = readForgeState(gear);
  if (!state || state.refineQuality !== undefined) return undefined;
  const level = gear.refine ?? 0;
  const quality = forgeQualityAt(state.startQuality, level);
  // 舊第八階已歸入遺物，仍補發當時從較低品質兌現的最後一階。
  const completed = state.legacyRelic && state.startQuality < ForgeQuality.Artifact ? LEGACY_RELIC_QUALITY : quality;
  const dust = completed - state.startQuality;
  return { gear: { ...gear, quality, forge: { ...state, refineQuality: quality } }, dust };
}

/** 讀入舊品質數值時改用遺物編號，保留原裝備及已付費的選詞資料。 */
export function normalizeLegacyRelic<G extends Pick<GearInstance, 'itemId' | 'forge' | 'refine' | 'quality'>>(gear: G): G {
  if (gear.quality !== LEGACY_RELIC_QUALITY) return gear;
  const state = readForgeState(gear);
  return { ...gear, quality: ForgeQuality.Artifact, ...(state && { forge: state }) };
}

/** 確認候選未占用同件裝備既有的效果與特殊詞條額度。 */
function validChoices(choices: unknown, rolls: readonly ForgeRoll[], rule: ForgeQualityRule): choices is ForgeChoices {
  if (!Array.isArray(choices) || choices.length !== 3 || !choices.every(isForgeRoll)) return false;
  const used = new Set(rolls.map(rollKey));
  const allowedSpecial = rolls.filter((roll) => !isBaseForgeRoll(roll)).length < rule.specialLimit;
  return new Set(choices.map(rollKey)).size === 3 &&
    choices.every((roll) => !used.has(rollKey(roll)) && allowsForgeRoll(roll, rule) && (isBaseForgeRoll(roll) || allowedSpecial));
}

/** 取得已存詞條的效果鍵，同種指定技能不能重複占槽。 */
export function rollKey(roll: Pick<ForgeRoll, 'stat' | 'skill'>): string {
  return roll.skill ? (roll.stat === 'skill' ? roll.skill : `${roll.stat}:${roll.skill}`) : roll.stat;
}

/** 把保存的詞條依當前品質轉成既有裝備計算可讀的形狀。 */
export function forgeAffixAt(quality: ForgeQuality | ForgeQualityRule, roll: ForgeRoll, fixed = false): GearAffix {
  const [minTier, maxTier] = (typeof quality === 'number' ? FORGE_QUALITIES[quality] : quality).tiers;
  const tier = !fixed && roll.tierRoll >= 0.75 ? maxTier : minTier;
  const band = roll.stat === SecondaryAffixStat.Hp ? FORGE_AFFIX_BANDS.hp
    : roll.stat === SecondaryAffixStat.Armor ? FORGE_AFFIX_BANDS.armorTenths
    : roll.stat === ForgeSkillEffectKind.Healing ? FORGE_AFFIX_BANDS.healing
    : roll.stat === ForgeSkillEffectKind.Element || roll.stat === ForgeSkillEffectKind.Summon ? FORGE_AFFIX_BANDS.elementDamage
    : roll.stat === 'skill' ? FORGE_AFFIX_BANDS.skillPercent : FORGE_AFFIX_BANDS.primary;
  const [low, high] = band[tier - 1]!;
  const amount = fixed ? Math.round((low + high) / 2) : low + Math.floor(roll.valueRoll * (high - low + 1));
  const scale = roll.stat === SecondaryAffixStat.Armor ? 10
    : band === FORGE_AFFIX_BANDS.hp || band === FORGE_AFFIX_BANDS.primary ? 1 : 100;
  return { stat: roll.stat, value: amount / scale, ...(roll.skill ? { skill: roll.skill } : {}) };
}

/** 產生尚未擁有的詞條候選。每項的分位會保存以支援升階。 */
function rollChoices(
  quality: ForgeQuality, rolls: readonly ForgeRoll[], count: number, rng: () => number,
  blocked: ReadonlySet<string> = new Set(),
): ForgeRoll[] {
  const pool: { stat: GearAffix['stat']; skill?: string }[] = FORGE_RANDOM_STATS.map((stat) => ({ stat }));
  const rule = FORGE_QUALITIES[quality];
  if (rolls.filter((roll) => !isBaseForgeRoll(roll)).length < rule.specialLimit) {
    pool.push(...FORGE_SHIELD_EFFECTS.filter(({ kind }) => rule.kinds.includes(kind)).map(({ kind: _kind, ...effect }) => effect));
  }
  const used = new Set(rolls.map(rollKey));
  const unused = pool.filter((effect) => !used.has(rollKey(effect)));
  // 避開底材已有的屬性；候選不足時才放寬，避免無法產生三個候選。
  const distinct = unused.filter((effect) => !blocked.has(affixEffectKey(effect.stat)));
  const available = distinct.length >= count ? distinct : unused;
  return Array.from({ length: count }, () => {
    const effect = available.splice(Math.floor(rng() * available.length), 1)[0]!;
    return { ...effect, tierRoll: rng(), valueRoll: rng() };
  });
}

/** 保存針對同一欄位且互不重複的三個候選。 */
export function forgeChoices(
  quality: ForgeQuality, rolls: readonly ForgeRoll[], rng: () => number, blocked?: ReadonlySet<string>,
): ForgeChoices {
  const [a, b, c] = rollChoices(quality, rolls, 3, rng, blocked);
  return [a!, b!, c!];
}

/** 同步實例品質和既有裝備欄位，讓其他畫面和戰鬥共用結果。 */
export function materializeForge<G>(
  gear: G,
  level: number,
  state: ForgeState,
): G & { readonly quality: ForgeQuality; readonly refine: number; readonly affixes: readonly GearAffix[]; readonly forge: ForgeState } {
  const quality = forgeQualityForState(state, level);
  const rule = forgeRuleAt(state, level);
  const fixed = FORGE_FIXED_STATS.slice(0, rule.fixed)
    .map((stat) => forgeAffixAt(rule, { stat, tierRoll: 0, valueRoll: 0.5 }, true));
  const affixes = [...fixed, ...state.rolls.map((roll) => forgeAffixAt(rule, roll))];
  return { ...gear, quality, refine: level, affixes, forge: state };
}

/** 把試行基底標記為新制。未指定固定品質時，普通有 15% 成為粗糙。 */
export function rollForgePilot<G extends Pick<GearInstance, 'itemId' | 'quality' | 'refine' | 'forge'>>(
  gear: G,
  rng: () => number,
  fixedQuality = false,
) {
  if (!FORGE_PILOT.enabled || gear.itemId !== FORGE_PILOT.itemId || (gear.refine ?? 0) !== 0 ||
      gear.forge !== undefined || !Object.values(ForgeQuality).includes(gear.quality as ForgeQuality)) return undefined;
  const quality = !fixedQuality && gear.quality === ForgeQuality.Common && rng() < 0.15
    ? ForgeQuality.Poor : gear.quality as ForgeQuality;
  const rolls: ForgeRoll[] = [];
  for (let i = 0; i < FORGE_QUALITIES[quality].random; i++) {
    rolls.push(rollChoices(quality, rolls, 1, rng)[0]!);
  }
  return materializeForge(gear, 0, { version: 1, startQuality: quality, failures: 0, rolls });
}

/** 取得指定目標等級的方案 C 資料。 */
export function forgeStepAt(level: number): ForgeStep | undefined {
  return FORGE_STEPS[level - 1];
}

/** 取得當次精煉的有效機率。失敗紀錄只作用於下一級。 */
export function forgeChance(step: ForgeStep, failures: number): number {
  return Math.min(100, step.chance + failures * FORGE_PITY_POINTS);
}

/** 依武器或防具選擇新制精煉材料。 */
export function forgeOre(step: ForgeStep, kind: RefineKind) {
  return step.ores[kind === 'weapon' ? 0 : 1];
}

/** 結算一次新制精煉。等待選詞時不擲骰，也不得再次扣款。 */
export function attemptForge<G extends Pick<GearInstance, 'itemId' | 'refine' | 'forge'>>(gear: G, rng: () => number): ForgeAttempt<G> | undefined {
  const state = readForgeState(gear);
  const next = (gear.refine ?? 0) + 1;
  const step = forgeStepAt(next);
  if (!state || state.pending || state.reroll || !step) return undefined;
  const chance = forgeChance(step, state.failures);
  if (chance < 100 && rng() * 100 >= chance) {
    return { gear: { ...gear, forge: { ...state, failures: state.failures + 1 } }, success: false, step };
  }
  const saved: ForgeState = { ...state, failures: 0 };
  if (state.refineQuality !== undefined) {
    return { gear: { ...gear, refine: next, forge: saved }, success: true, step };
  }
  const quality = forgeQualityAt(state.startQuality, next);
  if (forgeRuleAt(state, next).random > state.rolls.length) {
    const choices = forgeChoices(quality, state.rolls, rng, innateEffectKeys(gear.itemId));
    return {
      gear: materializeForge(gear, next, { ...saved, pending: { level: next, choices } }),
      success: true,
      step,
    };
  }
  return { gear: materializeForge(gear, next, saved), success: true, step };
}

/** 接受一個已存候選，檢查等級以防舊畫面重送。不再扣材料或 Zeny。 */
export function selectForgeAffix<G extends Pick<GearInstance, 'itemId' | 'refine' | 'forge'>>(
  gear: G, level: number, index: number, slot?: number, rng: () => number = Math.random,
): G | undefined {
  const state = readForgeState(gear);
  if (state?.pending?.level !== level || !Number.isInteger(index) || index < 0 || index >= 3 ||
      (slot !== undefined && slot !== state.rolls.length)) return undefined;
  const { pending, ...saved } = state;
  const rolls = [...state.rolls, pending.choices[index]!];
  const quality = forgeQualityForState(state, level);
  const next = pending.conversion && rolls.length < forgeRuleAt(state, level).random
    ? { level, conversion: true as const, choices: forgeChoices(quality, rolls, rng, innateEffectKeys(gear.itemId)) }
    : undefined;
  return materializeForge(gear, level, { ...saved, rolls, ...(next ? { pending: next } : {}) });
}

export const FORGE_REROLL_LIMIT = 5;
export const FORGE_LOCK_COST = 100;
export const FORGE_REROLL_ORE = 1011;

/** 取得稀有以上的隨機詞條操作資格。 */
export function forgeCraftState(gear: Pick<GearInstance, 'itemId' | 'refine' | 'forge'>): ForgeState | undefined {
  const state = readForgeState(gear);
  return state && !state.tieredAffixes && !state.pending && forgeQualityForState(state, gear.refine ?? 0) >= ForgeQuality.Rare
    ? state : undefined;
}

/** 取得一輪重擲的 Zeny 成本。 */
export function forgeRerollCost(quality: ForgeQuality): number {
  return 200 + 100 * (quality + 1);
}

/** 登記一輪已付費的重擲，確認前保留原詞條。 */
export function beginForgeReroll<G extends Pick<GearInstance, 'itemId' | 'refine' | 'forge'>>(
  gear: G, index: number, rng: () => number,
): G | undefined {
  const state = forgeCraftState(gear);
  if (!state || state.reroll || !state.rolls[index] || state.locks?.includes(index) ||
      (state.rerollsUsed ?? 0) >= FORGE_REROLL_LIMIT) return undefined;
  const quality = forgeQualityForState(state, gear.refine ?? 0);
  const choices = forgeChoices(quality, state.rolls.filter((_, slot) => slot !== index), rng,
    innateEffectKeys(gear.itemId));
  return { ...gear, forge: { ...state, reroll: { index, choices } } };
}

/** 確認使用候選或原詞條。只有有效換詞會占重擲次數。 */
export function finishForgeReroll<G extends Pick<GearInstance, 'itemId' | 'refine' | 'forge'>>(
  gear: G, index: number, candidate: number | null,
): G | undefined {
  const state = readForgeState(gear);
  if (!state?.reroll || state.reroll.index !== index) return undefined;
  const picked = candidate === null ? undefined : state.reroll.choices[candidate];
  if (candidate !== null && !picked) return undefined;
  const { reroll: _reroll, ...saved } = state;
  const level = gear.refine ?? 0;
  const original = state.rolls[index]!;
  const rule = forgeRuleAt(state, level);
  // 相同效果及數值的候選仍保留原分位，避免免費改寫未來升階的擲值。
  const changed = picked && (rollKey(original) !== rollKey(picked) ||
    forgeAffixAt(rule, original).value !== forgeAffixAt(rule, picked).value);
  if (!changed) return { ...gear, forge: saved };
  const rolls = saved.rolls.map((roll, slot) => slot === index ? picked : roll);
  return materializeForge(gear, level, { ...saved, rolls, rerollsUsed: (saved.rerollsUsed ?? 0) + 1 });
}

/** 更新一個隨機詞條的鎖定狀態。呼叫端負責扣除首次鎖定費用。 */
export function toggleForgeLock<G extends Pick<GearInstance, 'itemId' | 'refine' | 'forge'>>(
  gear: G, index: number,
): G | undefined {
  const state = forgeCraftState(gear);
  if (!state || state.reroll || !state.rolls[index]) return undefined;
  const locks = state.locks ?? [];
  if (locks.includes(index)) return { ...gear, forge: { ...state, locks: locks.filter((slot) => slot !== index) } };
  if (locks.length >= 2) return undefined;
  return { ...gear, forge: { ...state, locks: [...locks, index] } };
}

/** 計算新制基礎攻防的精煉倍率，+0 時為 1。 */
export function forgeRefineMultiplier(level: number): number {
  return forgeStepAt(Math.max(0, Math.min(FORGE_MAX_REFINE, level)))?.multiplier ?? 1;
}

/** 檢查已穿戴裝備是否有未完成的升階選詞。 */
export function hasEquippedForgeChoice(
  inventory: readonly (Pick<GearInstance, 'itemId' | 'refine' | 'forge'> & { readonly uid: string })[],
  equipped: Readonly<Record<string, string>>,
): boolean {
  const worn = new Set(Object.values(equipped));
  return inventory.some((gear) => worn.has(gear.uid) && !!readForgeState(gear)?.pending);
}
