import {
  FORGE_AFFIX_BANDS, FORGE_FIXED_STATS, FORGE_MAX_REFINE, FORGE_MILESTONES, FORGE_PILOT,
  FORGE_PITY_POINTS, FORGE_QUALITIES, FORGE_RANDOM_STATS, FORGE_SHIELD_SKILLS, FORGE_STEPS,
  ForgeQuality, type ForgeStep,
} from './forge.data';
import { SecondaryAffixStat, type GearAffix, type GearInstance, type RefineKind } from './types';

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
  readonly failures: number;
  readonly rolls: readonly ForgeRoll[];
  readonly pending?: { readonly level: number; readonly choices: readonly [ForgeRoll, ForgeRoll, ForgeRoll] };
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
  const fraction = (n: unknown) => typeof n === 'number' && n >= 0 && n < 1;
  if (!isRecord(value) || !fraction(value['tierRoll']) || !fraction(value['valueRoll'])) return false;
  return value['stat'] === 'skill'
    ? (FORGE_SHIELD_SKILLS as readonly unknown[]).includes(value['skill'])
    : (FORGE_RANDOM_STATS as readonly unknown[]).includes(value['stat']) && value['skill'] === undefined;
}

/** 取得已達成門檻後的品質，滿品質時不再升階。 */
export function forgeQualityAt(start: ForgeQuality, refine: number): ForgeQuality {
  return Math.min(ForgeQuality.Heirloom, start + FORGE_MILESTONES.filter((level) => level <= refine).length) as ForgeQuality;
}

/** 檢查保存的候選是否能以同一個實例與等級繼續選擇。 */
export function readForgeState(gear: Pick<GearInstance, 'itemId' | 'forge' | 'refine'>): ForgeState | undefined {
  const data = gear.forge;
  const level = gear.refine ?? 0;
  if (gear.itemId !== FORGE_PILOT.itemId || !isRecord(data) || data['version'] !== 1 ||
      !Object.values(ForgeQuality).includes(data['startQuality'] as ForgeQuality) ||
      !Number.isInteger(level) || level < 0 || level > FORGE_MAX_REFINE ||
      !Number.isInteger(data['failures']) || Number(data['failures']) < 0 || Number(data['failures']) > 7 ||
      !Array.isArray(data['rolls']) || !data['rolls'].every(isForgeRoll)) return undefined;
  const state = data as unknown as ForgeState;
  const rule = FORGE_QUALITIES[forgeQualityAt(state.startQuality, level)];
  const picked = state.rolls.map(rollKey);
  const specials = state.rolls.filter(({ stat }) => stat === 'skill').length;
  if (new Set(picked).size !== picked.length || specials > rule.specialLimit) return undefined;
  const pending = state.pending;
  if (pending === undefined) return state.rolls.length === rule.random ? state : undefined;
  const grew = rule.random > FORGE_QUALITIES[forgeQualityAt(state.startQuality, level - 1)].random;
  if (!isRecord(pending) || pending.level !== level || !grew || state.failures !== 0 ||
      state.rolls.length !== rule.random - 1 || !Array.isArray(pending.choices) || pending.choices.length !== 3 ||
      !pending.choices.every(isForgeRoll)) return undefined;
  const keys = pending.choices.map(rollKey);
  return new Set(keys).size === 3 && pending.choices.every((roll) =>
    !picked.includes(rollKey(roll)) &&
    (roll.stat !== 'skill' || specials < rule.specialLimit))
    ? state : undefined;
}

/** 取得已存詞條的效果鍵，同種指定技能不能重複占槽。 */
function rollKey(roll: ForgeRoll): string {
  return roll.skill ?? roll.stat;
}

/** 把保存的詞條依當前品質轉成既有裝備計算可讀的形狀。 */
export function forgeAffixAt(quality: ForgeQuality, roll: ForgeRoll, fixed = false): GearAffix {
  const [minTier, maxTier] = FORGE_QUALITIES[quality].tiers;
  const tier = !fixed && roll.tierRoll >= 0.75 ? maxTier : minTier;
  const band = roll.stat === SecondaryAffixStat.Hp ? FORGE_AFFIX_BANDS.hp
    : roll.stat === SecondaryAffixStat.Armor ? FORGE_AFFIX_BANDS.armorTenths
    : roll.stat === 'skill' ? FORGE_AFFIX_BANDS.skillPercent : FORGE_AFFIX_BANDS.primary;
  const [low, high] = band[tier - 1]!;
  const amount = fixed ? Math.round((low + high) / 2) : low + Math.floor(roll.valueRoll * (high - low + 1));
  const scale = roll.stat === 'skill' ? 100 : roll.stat === SecondaryAffixStat.Armor ? 10 : 1;
  return { stat: roll.stat, value: amount / scale, ...(roll.skill ? { skill: roll.skill } : {}) };
}

/** 產生尚未擁有的詞條候選。每項的分位會保存以支援升階。 */
function rollChoices(quality: ForgeQuality, rolls: readonly ForgeRoll[], count: number, rng: () => number): ForgeRoll[] {
  const pool: { stat: GearAffix['stat']; skill?: string }[] = FORGE_RANDOM_STATS.map((stat) => ({ stat }));
  if (rolls.filter(({ stat }) => stat === 'skill').length < FORGE_QUALITIES[quality].specialLimit) {
    pool.push(...FORGE_SHIELD_SKILLS.map((skill) => ({ stat: 'skill' as const, skill })));
  }
  const used = new Set(rolls.map(rollKey));
  const available = pool.filter(({ stat, skill }) => !used.has(skill ?? stat));
  return Array.from({ length: count }, () => {
    const effect = available.splice(Math.floor(rng() * available.length), 1)[0]!;
    return { ...effect, tierRoll: rng(), valueRoll: rng() };
  });
}

/** 同步實例品質和既有裝備欄位，讓其他畫面和戰鬥共用結果。 */
function materialize<G>(
  gear: G,
  level: number,
  state: ForgeState,
): G & { readonly quality: ForgeQuality; readonly refine: number; readonly affixes: readonly GearAffix[]; readonly forge: ForgeState } {
  const quality = forgeQualityAt(state.startQuality, level);
  const fixed = FORGE_FIXED_STATS.slice(0, FORGE_QUALITIES[quality].fixed)
    .map((stat) => forgeAffixAt(quality, { stat, tierRoll: 0, valueRoll: 0.5 }, true));
  const affixes = [...fixed, ...state.rolls.map((roll) => forgeAffixAt(quality, roll))];
  return { ...gear, quality, refine: level, affixes, forge: state };
}

/** 把測試基底的新掉落標記為新制。普通測試品有 15% 成為粗糙。 */
export function rollForgePilot<G extends Pick<GearInstance, 'itemId' | 'quality' | 'refine' | 'forge'>>(
  gear: G,
  rng: () => number,
) {
  if (!FORGE_PILOT.enabled || gear.itemId !== FORGE_PILOT.itemId || gear.quality === ForgeQuality.Heirloom || (gear.refine ?? 0) !== 0 ||
      gear.forge !== undefined || !Object.values(ForgeQuality).includes(gear.quality as ForgeQuality)) return undefined;
  const quality = gear.quality === ForgeQuality.Common && rng() < 0.15
    ? ForgeQuality.Poor : gear.quality as ForgeQuality;
  const rolls: ForgeRoll[] = [];
  for (let i = 0; i < FORGE_QUALITIES[quality].random; i++) {
    rolls.push(rollChoices(quality, rolls, 1, rng)[0]!);
  }
  return materialize(gear, 0, { version: 1, startQuality: quality, failures: 0, rolls });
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
  if (!state || state.pending || !step) return undefined;
  const chance = forgeChance(step, state.failures);
  if (chance < 100 && rng() * 100 >= chance) {
    return { gear: { ...gear, forge: { ...state, failures: state.failures + 1 } }, success: false, step };
  }
  const quality = forgeQualityAt(state.startQuality, next);
  const saved: ForgeState = { ...state, failures: 0 };
  if (FORGE_QUALITIES[quality].random > state.rolls.length) {
    const [a, b, c] = rollChoices(quality, state.rolls, 3, rng);
    return {
      gear: materialize(gear, next, { ...saved, pending: { level: next, choices: [a!, b!, c!] } }),
      success: true,
      step,
    };
  }
  return { gear: materialize(gear, next, saved), success: true, step };
}

/** 接受一個已存候選，檢查等級以防舊畫面重送。不再扣材料或 Zeny。 */
export function selectForgeAffix<G extends Pick<GearInstance, 'itemId' | 'refine' | 'forge'>>(gear: G, level: number, index: number): G | undefined {
  const state = readForgeState(gear);
  if (state?.pending?.level !== level || !Number.isInteger(index) || index < 0 || index >= 3) return undefined;
  return materialize(gear, level, {
    version: 1,
    startQuality: state.startQuality,
    failures: state.failures,
    rolls: [...state.rolls, state.pending.choices[index]!],
  });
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
