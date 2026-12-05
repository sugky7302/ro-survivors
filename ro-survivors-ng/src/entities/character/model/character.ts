import {
  BASE_LEVEL_CAP, CURRENT_LEVEL_RULES, JOB_LEVEL_CAP, PRIMARY_STATS, STAT_MAXIMUM, STAT_MINIMUM,
  baseExperienceToNext, grantExperience, jobExperienceToNext,
  migrateCharacterGrowth, remainingStatPoints,
} from './character-growth';
import { CHARACTER_NAME_PATTERN, characterNameError } from './character-name';
import type { Character, CharacterDraft, CharacterJobId, CharacterLook, CharacterRecord, CharacterStats, CharacterV1 } from './character.types';
import { CHARACTER_JOB_DATA } from './data/character-jobs.data';

export const CHARACTER_STORAGE_KEY = 'ro-survivors.characters.v1';
export const MAX_CHARACTERS = 15;
export const DEFAULT_CHARACTER_LOOK: CharacterLook = { gender: 'm', hair: 1, hairColor: 0, cloth: 0 };
const ID_PATTERN = /^[\w-]{1,40}$/;

export interface CharacterJobReference {
  readonly id: CharacterJobId;
  readonly base?: CharacterJobId;
  readonly tier: 'first' | 'extended';
  readonly rank: 1 | 2;
  readonly scaling: 'melee' | 'ranged' | 'magic';
  readonly starterItemIds: readonly number[];
}

export const CHARACTER_JOB_REFERENCES: readonly CharacterJobReference[] = CHARACTER_JOB_DATA;
const jobs = new Map<string, CharacterJobReference>(CHARACTER_JOB_REFERENCES.map((entry) => [entry.id, entry]));
const firstJobOrder: readonly string[] = CHARACTER_JOB_REFERENCES.filter(({ rank }) => rank === 1).map(({ id }) => id);
const promotionOrder = CHARACTER_JOB_REFERENCES.filter(({ rank }) => rank === 2).map(({ id }) => id);

export function characterJob(job: string): CharacterJobReference | undefined {
  return jobs.get(job);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function isCount(value: unknown): value is number {
  return Number.isSafeInteger(value) && (value as number) >= 0;
}

function isLook(value: unknown): value is CharacterLook {
  return isRecord(value) && (value['gender'] === 'm' || value['gender'] === 'f') &&
    ['hair', 'hairColor', 'cloth'].every((key) => isCount(value[key]));
}

function validLegacyGear(value: unknown): boolean {
  return isRecord(value) && typeof value['uid'] === 'string' && isCount(value['itemId']) &&
    Array.isArray(value['cards']) && value['cards'].every((id) => id === null || isCount(id)) &&
    ['affixes', 'jewels'].every((key) => value[key] === undefined || Array.isArray(value[key]));
}

export function isCharacterV1(value: unknown): value is CharacterV1 {
  return isRecord(value) &&
    typeof value['id'] === 'string' && ID_PATTERN.test(value['id']) &&
    typeof value['name'] === 'string' && CHARACTER_NAME_PATTERN.test(value['name']) &&
    typeof value['job'] === 'string' && (value['job'] === 'novice' || jobs.has(value['job'])) &&
    isCount(value['slot']) && value['slot'] < MAX_CHARACTERS &&
    isLook(value['look']) && isRecord(value['record']) &&
    ['level', 'jobLevel'].every((key) => value[key] === undefined || (isCount(value[key]) && value[key] > 0)) &&
    (value['equipped'] === undefined || isRecord(value['equipped'])) &&
    (value['stagesCleared'] === undefined || Array.isArray(value['stagesCleared'])) &&
    (value['inventory'] === undefined || (Array.isArray(value['inventory']) && value['inventory'].every(validLegacyGear))) &&
    ['cards', 'materials', 'jewels'].every((key) => {
      const map = value[key];
      return map === undefined || (isRecord(map) && Object.values(map).every(isCount));
    }) &&
    ['kafra', 'dust'].every((key) => value[key] === undefined || isCount(value[key])) &&
    (value['unlocks'] === undefined || Array.isArray(value['unlocks']));
}

export function isCharacterRosterV1(value: unknown): value is readonly CharacterV1[] {
  return Array.isArray(value) && value.length <= MAX_CHARACTERS && value.every(isCharacterV1) &&
    new Set(value.map(({ id }) => id)).size === value.length &&
    new Set(value.map(({ slot }) => slot)).size === value.length;
}

function emptyRecord(): CharacterRecord {
  return { bestTime: 0, bestLevel: 0, bestKills: 0, totalKills: 0, runs: 0, wins: 0 };
}

export interface CharacterCreation {
  readonly id: string;
  readonly createdAt: number;
  readonly characters: readonly CharacterV1[];
  readonly unlocks?: readonly string[];
}

export function createCharacter(draft: CharacterDraft, context: CharacterCreation): Character {
  const { id, createdAt, characters, unlocks = [] } = context;
  const job = characterJob(draft.job);
  if (!job || job.rank !== 1 || (job.tier === 'extended' && !unlocks.includes(job.id))) {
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
    equipped: {}, talents: {}, starterGiven: false,
  };
}

export function normalizeCharacter(saved: CharacterV1): Character {
  const job = saved.job === 'novice' ? 'swordsman' : saved.job;
  const jobCap = JOB_LEVEL_CAP[characterJob(job)?.rank ?? 1];
  const experience = (value: number | undefined) => typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : 0;
  const progress = migrateCharacterGrowth({
    level: Math.min(saved.level ?? 1, BASE_LEVEL_CAP), exp: experience(saved.exp),
    jobLevel: Math.min(saved.jobLevel ?? 1, jobCap), jobExp: experience(saved.jobExp),
  }, saved.levelRules ?? 1, jobCap);
  const stats = Object.fromEntries(PRIMARY_STATS.map((stat) => {
    const value = Number(saved.stats?.[stat]);
    return [stat, Number.isFinite(value) ? Math.max(STAT_MINIMUM, Math.min(STAT_MAXIMUM, Math.floor(value))) : STAT_MINIMUM];
  })) as Record<keyof CharacterStats, number>;
  const oldDyes: Readonly<Record<number, number>> = { 4: 1, 5: 2, 6: 3, 7: 1, 8: 2 };
  const cloth = saved.look.cloth >= 4 && saved.look.cloth < 17 ? oldDyes[saved.look.cloth] ?? 0 : saved.look.cloth;
  const promotion = saved.promotion && characterJob(saved.promotion)?.base === job ? saved.promotion : undefined;

  return {
    ...saved, ...progress, job, promotion, look: { ...saved.look, cloth },
    stats,
    talents: { ...saved.talents }, equipped: { ...saved.equipped },
    record: { ...emptyRecord(), ...saved.record },
    levelRules: Math.max(CURRENT_LEVEL_RULES, saved.levelRules ?? 0),
  };
}

export function moveCharacter<T extends CharacterV1>(characters: readonly T[], id: string, slot: number): readonly T[] {
  const source = characters.find((character) => character.id === id);
  if (!source || source.slot === slot || !isCount(slot) || slot >= MAX_CHARACTERS) return characters;
  return characters.map((character) => {
    if (character.id === id) return { ...character, slot };
    if (character.slot === slot) return { ...character, slot: source.slot };
    return character;
  });
}

export function renameCharacter<T extends CharacterV1>(characters: readonly T[], id: string, name: string): readonly T[] {
  if (characterNameError(name, characters, id)) return characters;
  return characters.map((character) => character.id === id ? { ...character, name: name.trim() } : character);
}

export function removeCharacter<T extends CharacterV1>(characters: readonly T[], id: string): readonly T[] {
  return characters.filter((character) => character.id !== id);
}

export function sortCharacters<T extends CharacterV1>(characters: readonly T[]): readonly T[] {
  const order = ({ job, promotion }: T) => {
    const index = firstJobOrder.indexOf(job);
    return (index < 0 ? firstJobOrder.length : index) * 100 +
      (promotion ? promotionOrder.indexOf(promotion) + 1 : 0);
  };
  return [...characters].sort((left, right) => order(left) - order(right) ||
    (right.level ?? 1) - (left.level ?? 1) || (left.createdAt ?? 0) - (right.createdAt ?? 0))
    .map((character, slot) => ({ ...character, slot }));
}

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

export function settleCharacterRun(character: Character, result: CharacterRunResult): Character {
  const { record } = character;
  const level = grantExperience(character, Math.round(result.baseExp), BASE_LEVEL_CAP, baseExperienceToNext);
  const job = grantExperience(
    { level: character.jobLevel, exp: character.jobExp },
    character.promotion ? 0 : Math.round(result.jobExp),
    JOB_LEVEL_CAP[characterJob(character.job)?.rank ?? 1],
    jobExperienceToNext,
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
