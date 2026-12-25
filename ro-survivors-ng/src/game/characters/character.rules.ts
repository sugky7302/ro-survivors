import { readTalentLoadouts } from './talent-loadouts';
import { normalizeTalentPool } from '../talents/talent.rules';
import { expeditionSelection } from '../equipment/loadouts/expedition';
import { activeAdvancement, secondarySpecialization } from './advancement';
import { getBaseJob, getSecondJobs, JobId } from '../jobs';
import {
  BASE_LEVEL_CAP, CURRENT_LEVEL_RULES, JOB_LEVEL_CAP, jobLevelLimit, isAwakened, PRIMARY_STATS, STAT_MAXIMUM, STAT_MINIMUM,
  baseExperienceToNext, grantExperience, jobExperienceToNext,
  migrateCharacterGrowth, remainingStatPoints,
} from './character-growth.rules';
import { CHARACTER_NAME_PATTERN, characterNameError } from './character-name.rules';
import type { Character, CharacterDraft, CharacterLook, CharacterRecord, CharacterStats, CharacterV1 } from './character.types';
import { CHARACTER_JOB_REFERENCES } from './character-jobs.catalog';
import type { CharacterJobReference } from './character-jobs.schema';

/** 獵人習得閃電衝擊天賦後，移動中的角色會帶著獵鷹。 */
export function hasHunterFalcon(character: Pick<CharacterV1, 'job' | 'talents'>): boolean {
  return character.job === JobId.Hunter && (character.talents?.['hunter.0.blitz'] ?? 0) > 0;
}

export const CHARACTER_STORAGE_KEY = 'ro-survivors.characters.v1';
export const MAX_CHARACTERS = 15;
export const DEFAULT_CHARACTER_LOOK: CharacterLook = { gender: 'm', hair: 1, hairColor: 0, cloth: 0 };
const ID_PATTERN = /^[\w-]{1,40}$/;

export { CHARACTER_JOB_REFERENCES } from './character-jobs.catalog';
const jobs = new Map<string, CharacterJobReference>(CHARACTER_JOB_REFERENCES.map((entry) => [entry.id, entry]));
const firstJobOrder: readonly string[] = CHARACTER_JOB_REFERENCES.filter(({ rank }) => rank === 1).map(({ id }) => id);
const promotionOrder = CHARACTER_JOB_REFERENCES.filter(({ rank }) => rank === 2).map(({ id }) => id);

/** 依存檔中的職業識別碼查詢角色資料，未知識別碼回傳 undefined。 */
export function characterJob(job: string): CharacterJobReference | undefined {
  return jobs.get(job);
}

/** 判斷職業可否由創角或城堡轉職取得，不檢查個別角色的進度。 */
export function isPlayableJob(job: JobId): boolean {
  if (characterJob(job)?.rank === 1) return true;
  const base = getBaseJob(job);
  return !!base && characterJob(base)?.rank === 1 && getSecondJobs(base).some(option => option.id === job);
}

/** 只接受可逐欄驗證的非空物件，排除陣列。 */
function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

/** 只接受可無損保存的非負整數，用於檢查存檔中的編號及數量。 */
function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

/** 驗證角色外觀。舊存檔可省略個人造型。 */
function isLook(value: unknown): value is CharacterLook {
  return isRecord(value) && (value['gender'] === 'm' || value['gender'] === 'f') &&
    ['hair', 'hairColor', 'cloth'].every((key) => isCount(value[key])) &&
    (value['personal'] === undefined || (isRecord(value['personal']) &&
      Object.entries(value['personal']).every(([key, entry]) => key === 'hairColor'
        ? isCount(entry)
        : ['outfit', 'hair', 'headwear', 'robe'].includes(key) &&
          typeof entry === 'string' && /^[a-z0-9_]+$/.test(entry))));
}

/** 驗證舊裝備的識別碼與插槽，允許省略詞綴與寶石。 */
function validLegacyGear(value: unknown): boolean {
  return isRecord(value) && typeof value['uid'] === 'string' && isCount(value['itemId']) &&
    Array.isArray(value['cards']) && value['cards'].every((id) => id === null || isCount(id)) &&
    ['affixes', 'jewels'].every((key) => value[key] === undefined || Array.isArray(value[key]));
}

/** 驗證角色欄位，並接受沒有單機試煉欄位的舊存檔。 */
export function isCharacterV1(value: unknown): value is CharacterV1 {
  return isRecord(value) &&
    typeof value['id'] === 'string' && ID_PATTERN.test(value['id']) &&
    typeof value['name'] === 'string' && CHARACTER_NAME_PATTERN.test(value['name']) &&
    typeof value['job'] === 'string' && (value['job'] === 'novice' || jobs.has(value['job'])) &&
    isCount(value['slot']) && value['slot'] < MAX_CHARACTERS &&
    (value['advancedJob'] === undefined || typeof value['advancedJob'] === 'string') &&
    (value['secondarySpec'] === undefined || isCount(value['secondarySpec'])) &&
    isLook(value['look']) && isRecord(value['record']) &&
    ['level', 'jobLevel'].every((key) => value[key] === undefined || (isCount(value[key]) && value[key] > 0)) &&
    (value['equipped'] === undefined || isRecord(value['equipped'])) &&
    (value['promotionTrialClaimed'] === undefined || value['promotionTrialClaimed'] === true) &&
    (value['legacyStageGearAccess'] === undefined || (Array.isArray(value['legacyStageGearAccess']) &&
      value['legacyStageGearAccess'].every((id) => typeof id === 'string'))) &&
    (value['stagesCleared'] === undefined || Array.isArray(value['stagesCleared'])) &&
    (value['inventory'] === undefined || (Array.isArray(value['inventory']) && value['inventory'].every(validLegacyGear))) &&
    ['cards', 'materials', 'jewels'].every((key) => {
      const map = value[key];
      return map === undefined || (isRecord(map) && Object.values(map).every(isCount));
    }) &&
    ['kafra', 'dust'].every((key) => value[key] === undefined || isCount(value[key])) &&
    (value['unlocks'] === undefined || Array.isArray(value['unlocks']));
}

/** 驗證角色數量、個別存檔及識別碼與欄位的唯一性。 */
export function isCharacterRosterV1(value: unknown): value is readonly CharacterV1[] {
  return Array.isArray(value) && value.length <= MAX_CHARACTERS && value.every(isCharacterV1) &&
    new Set(value.map(({ id }) => id)).size === value.length &&
    new Set(value.map(({ slot }) => slot)).size === value.length;
}

/** 建立新角色尚未出征時的獨立統計。 */
function emptyRecord(): CharacterRecord {
  return { bestTime: 0, bestLevel: 0, bestKills: 0, totalKills: 0, runs: 0, wins: 0 };
}

/** 建立單機角色時檢查識別碼、時間與角色欄位所需的資料。 */
export interface CharacterCreation {
  readonly id: string;
  readonly createdAt: number;
  readonly characters: readonly CharacterV1[];
}

/** 建立單機一轉角色。擴充一轉職業依原作直接開放。 */
export function createCharacter(draft: CharacterDraft, context: CharacterCreation): Character {
  const { id, createdAt, characters } = context;
  const job = characterJob(draft.job);
  if (!job || job.rank !== 1) {
    throw new Error('此職業目前無法建立角色。');
  }
  if (!ID_PATTERN.test(id) || characters.some((character) => character.id === id) || !isCount(createdAt)) {
    throw new Error('角色識別碼或建立時間無效。');
  }
  if (!isCount(draft.slot) || draft.slot >= MAX_CHARACTERS || characters.length >= MAX_CHARACTERS ||
      characters.some(({ slot }) => slot === draft.slot)) {
    throw new Error('指定角色欄位無法使用。');
  }
  const nameError = characterNameError(draft.name, characters);
  if (nameError) {
    const messages = {
      'invalid-name': '角色名稱長度須為 2 至 16 個合法字元。',
      'blocked-name': '此角色名稱無法使用。',
      'duplicate-name': '角色名稱已存在。',
    };
    throw new Error(messages[nameError]);
  }
  if (!isLook(draft.look)) throw new Error('角色外觀無效。');
  if (PRIMARY_STATS.some((stat) => !isCount(draft.stats[stat]) ||
      draft.stats[stat] < STAT_MINIMUM || draft.stats[stat] > STAT_MAXIMUM) ||
      remainingStatPoints(1, draft.stats) < 0) throw new Error('初始素質或點數預算無效。');

  return {
    id, createdAt, name: draft.name.trim(), job: draft.job, slot: draft.slot,
    look: { ...draft.look }, stats: { ...draft.stats }, record: emptyRecord(),
    level: 1, exp: 0, jobLevel: 1, jobExp: 0, levelRules: CURRENT_LEVEL_RULES,
    equipped: {}, talents: {}, starterGiven: false, legacyStageGearAccess: [],
  };
}

/** 依目前經驗表換算存檔的基本等級與當前職業等級。 */
function normalizedGrowth(saved: CharacterV1, job: JobId) {
  const jobCap = jobLevelLimit(saved, characterJob(job)?.rank ?? 1);
  /** 將缺漏、非有限或非正的舊經驗值歸零。 */
  const experience = (value: number | undefined) => typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
  return migrateCharacterGrowth({
    level: Math.min(saved.level ?? 1, BASE_LEVEL_CAP), exp: experience(saved.exp),
    jobLevel: Math.min(saved.jobLevel ?? 1, jobCap), jobExp: experience(saved.jobExp),
  }, activeAdvancement(saved) || (isAwakened(saved) && (saved.jobLevel ?? 0) > 50) ? CURRENT_LEVEL_RULES : saved.levelRules ?? 1, jobCap);
}

/** 將舊式二轉角色轉成原作單機格式。已遷移的角色直接保留二轉進度。 */
export function migrateStandalonePromotion(saved: Character): Character;
/** 轉換角色存檔時保留其他欄位與已配置的天賦。 */
export function migrateStandalonePromotion(saved: CharacterV1): CharacterV1;
/** 保存一轉進度，並為已有二轉配點的舊角色保留所需的最低職業等級。 */
export function migrateStandalonePromotion(saved: CharacterV1): CharacterV1 {
  const baseJob = saved.job === 'novice' ? JobId.Swordsman : saved.job;
  const promotion = saved.promotion ? characterJob(saved.promotion) : undefined;
  if (saved.id === 'dev' || saved['dev'] || promotion?.rank !== 2 || promotion.base !== baseJob) return saved;

  // 已進階的單機存檔可能仍以一轉職業搭配 promotion 儲存，不能再次重設 Job。
  const promoted = { ...saved, job: promotion.id };
  if (activeAdvancement(promoted)) return promoted;
  const progress = normalizedGrowth(saved, baseJob);
  // 原作天賦識別碼以職業及句點起首。原作讀檔會裁減超出職業等級的配點。
  const prefix = `${promotion.id}.`;
  const spent = Object.entries(saved.talents ?? {}).reduce((total, [id, points]) =>
    id.startsWith(prefix) && isCount(points) ? total + points : total, 0);

  return {
    ...saved,
    level: progress.level, exp: progress.exp,
    levelRules: Math.max(CURRENT_LEVEL_RULES, saved.levelRules ?? 0),
    standalonePromotion: saved.standalonePromotion ?? {
      version: 1, baseJob, baseJobLevel: progress.jobLevel, baseJobExp: progress.jobExp,
    },
    job: promotion.id,
    jobLevel: Math.max(1, Math.min(spent, JOB_LEVEL_CAP[2])),
    jobExp: 0,
  };
}

/**
 * 讀檔時一律丟棄的舊天賦。符文已移除（wizard.shadow、assassin.chain、assassin.venom）；
 * 舊被動「能量外套」已由巫師與賢者的主動技能取代（mage.1.energy_coat）。
 * 配點表不再含該節點，已花的點數會自然退回剩餘點數。
 */
const LEGACY_RUNE_TALENT_IDS: ReadonlySet<string> = new Set([
  'wizard.shadow', 'assassin.chain', 'assassin.venom', 'mage.1.energy_coat',
]);

/** 丟棄舊版符文天賦、符文之語選擇與符文盤欄位，其餘欄位維持原樣。舊配點已是已解鎖的卡，不需退點。 */
function stripLegacyRuneFields(input: CharacterV1): CharacterV1 {
  const { runeWordChoice: _choice, runeBoard: _board, runeBonusPoints: _bonus, ...rest } = input as CharacterV1 & {
    readonly runeWordChoice?: unknown; readonly runeBoard?: unknown; readonly runeBonusPoints?: unknown;
  };
  if (!input.talents || !Object.keys(input.talents).some((id) => LEGACY_RUNE_TALENT_IDS.has(id))) return rest;
  return { ...rest, talents: Object.fromEntries(Object.entries(input.talents).filter(([id]) => !LEGACY_RUNE_TALENT_IDS.has(id))) };
}

/** 為遊戲流程補齊角色欄位，並正規化原作與舊單機存檔。 */
export function normalizeCharacter(input: CharacterV1): Character {
  const saved = migrateStandalonePromotion(stripLegacyRuneFields(input));
  const job = saved.job === 'novice' ? JobId.Swordsman : saved.job;
  const progress = normalizedGrowth(saved, job);
  const stats = Object.fromEntries(PRIMARY_STATS.map((stat) => {
    const value = Number(saved.stats?.[stat]);
    return [stat, Number.isFinite(value) ? Math.max(STAT_MINIMUM, Math.min(STAT_MAXIMUM, Math.floor(value))) : STAT_MINIMUM];
  })) as Record<keyof CharacterStats, number>;
  const oldDyes: Readonly<Record<number, number>> = { 4: 1, 5: 2, 6: 3, 7: 1, 8: 2 };
  const cloth = saved.look.cloth >= 4 && saved.look.cloth < 17 ? oldDyes[saved.look.cloth] ?? 0 : saved.look.cloth;
  const promotedJob = saved.promotion ? characterJob(saved.promotion) : undefined;
  const promotion = promotedJob?.rank === 2 && (promotedJob.id === job || promotedJob.base === job)
    ? promotedJob.id : undefined;

  const talents = normalizeTalentPool(saved.talents ?? {}, promotion ?? job, progress.jobLevel, saved.spec, saved);
  return {
    ...saved, ...progress, job, promotion,
    talentLoadouts: readTalentLoadouts(saved.talentLoadouts),
    expedition: expeditionSelection.safeParse(saved.expedition).data,
    advancedJob: activeAdvancement(saved), secondarySpec: secondarySpecialization(saved),
    look: { ...saved.look, cloth },
    stats,
    talents, equipped: { ...saved.equipped },
    record: { ...emptyRecord(), ...saved.record },
    levelRules: Math.max(CURRENT_LEVEL_RULES, saved.levelRules ?? 0),
  };
}

/** 將角色移至指定欄位。目的地有人時交換位置，無效操作沿用原清單。 */
export function moveCharacter<T extends CharacterV1>(characters: readonly T[], id: string, slot: number): readonly T[] {
  const source = characters.find((character) => character.id === id);
  if (!source || source.slot === slot || !isCount(slot) || slot >= MAX_CHARACTERS) return characters;
  return characters.map((character) => {
    if (character.id === id) return { ...character, slot };
    if (character.slot === slot) return { ...character, slot: source.slot };
    return character;
  });
}

/** 以去除首尾空白的名稱更新角色。驗證失敗時沿用原清單。 */
export function renameCharacter<T extends CharacterV1>(characters: readonly T[], id: string, name: string): readonly T[] {
  if (characterNameError(name, characters, id)) return characters;
  return characters.map((character) => character.id === id ? { ...character, name: name.trim() } : character);
}

/** 從清單排除指定角色，儲存與關聯資料清理由呼叫端處理。 */
export function removeCharacter<T extends CharacterV1>(characters: readonly T[], id: string): readonly T[] {
  return characters.filter((character) => character.id !== id);
}

/** 依一轉職系及二轉職業排序，並更新角色欄位。 */
export function sortCharacters<T extends CharacterV1>(characters: readonly T[]): readonly T[] {
  /** 依一轉來源與二轉順序計算排序鍵，未知職系排在已知職系之後。 */
  const order = ({ job, promotion }: T) => {
    const reference = characterJob(job);
    const index = firstJobOrder.indexOf(reference?.base ?? job);
    const secondJob = promotion ?? (reference?.rank === 2 ? reference.id : undefined);
    return (index < 0 ? firstJobOrder.length : index) * 100 +
      (secondJob ? promotionOrder.indexOf(secondJob) + 1 : 0);
  };
  return [...characters].sort((left, right) => order(left) - order(right) ||
    (right.level ?? 1) - (left.level ?? 1) || (left.createdAt ?? 0) - (right.createdAt ?? 0))
    .map((character, slot) => ({ ...character, slot }));
}

/** 記錄一局結算所需的成績、經驗與勝負狀態。 */
export interface CharacterRunResult {
  readonly time: number;
  readonly level: number;
  readonly kills: number;
  readonly win: boolean;
  readonly skipped?: boolean;
  readonly baseExp: number;
  readonly jobExp: number;
  readonly stage?: string;
  readonly stageFinalBoss?: string;
  readonly countMvps?: boolean;
  readonly mvps?: readonly string[];
}

/** 將一局的經驗與紀錄結算到當前職業。保留開發角色的舊式二轉規則。 */
export function settleCharacterRun(input: Character, result: CharacterRunResult): Character {
  const character = migrateStandalonePromotion(input);
  const { record } = character;
  const rank = characterJob(character.job)?.rank ?? 1;
  const level = grantExperience(character, Math.round(result.baseExp), BASE_LEVEL_CAP, baseExperienceToNext);
  const job = grantExperience(
    { level: character.jobLevel, exp: character.jobExp },
    character.promotion && rank === 1 ? 0 : Math.round(result.jobExp),
    jobLevelLimit(character, rank),
    (level) => jobExperienceToNext(level, character),
  );
  const mvps = result.mvps ?? [];
  const cleared = result.stage && result.stageFinalBoss && mvps.includes(result.stageFinalBoss)
    ? [...new Set([...(character.stagesCleared ?? []), result.stage])]
    : character.stagesCleared;
  return {
    ...character, ...level, jobLevel: job.level, jobExp: job.exp,
    stagesCleared: cleared,
    mvpsDefeated: result.countMvps === false
      ? character.mvpsDefeated : [...new Set([...(character.mvpsDefeated ?? []), ...mvps])],
    record: {
      ...record,
      runs: record.runs + (result.skipped ? 0 : 1),
      wins: record.wins + (result.win && !result.skipped ? 1 : 0),
      totalKills: record.totalKills + result.kills,
      bestTime: Math.max(record.bestTime, Math.floor(result.time)),
      bestLevel: Math.max(record.bestLevel, result.level),
      bestKills: Math.max(record.bestKills, result.kills),
      totalTime: result.skipped ? record.totalTime : (record.totalTime ?? 0) + Math.floor(result.time),
    },
  };
}
