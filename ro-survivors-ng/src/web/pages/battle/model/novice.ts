import {
  CHARACTER_STORAGE_KEY, createCharacter, DEFAULT_CHARACTER_LOOK, initialStats, type Character,
} from '@game/characters';
import { ACCOUNT_STASH_STORAGE_KEY, normalizeAccountStash } from '@game/inventory';
import { getJob, type JobId } from '@game/jobs';
import { assignStarterGear } from '@web/adapters/account-stash';
import { readProgressEntries, replaceProgressEntries } from '@web/adapters/save-game';
import type { StoragePort } from '@web/adapters/storage';
import { createUuidV4 } from '@web/shared/uuid';

const careers = [
  ['swordsman', 'bash', 'bash'], ['mage', 'firebolt', 'firebolt'], ['archer', 'double_strafe', 'doubleStrafe'],
  ['thief', 'envenom', 'envenom'], ['acolyte', 'holy_light', 'holyLight'], ['merchant', 'mammonite', 'mammonite'],
  ['taekwon', 'tornado_kick', 'tornadoKick'], ['ninja', 'shuriken', 'shuriken'], ['gunslinger', 'triple_action', 'tripleAction'],
] as const;

/** 使用同一組角色識別碼預覽起始裝備。只有玩家確認的職業會寫入試玩帳號。 */
function outfit(job: JobId, identity: Pick<Character, 'id' | 'name' | 'createdAt'>, gender: 'm' | 'f', novice = false) {
  const character = createCharacter({
    job, name: identity.name, slot: 0, stats: initialStats(),
    look: { ...DEFAULT_CHARACTER_LOOK, gender, cloth: novice ? 2 : 0 },
  }, { characters: [], id: identity.id, createdAt: identity.createdAt ?? Date.now() });
  return assignStarterGear(character, normalizeAccountStash({ expeditionVersion: 2 }), createUuidV4);
}

/** 暫借輕裝與短劍動作。這份角色不得進入帳號或續玩快照。 */
export function noviceOutfit(gender: 'm' | 'f') {
  return outfit('thief', { id: createUuidV4(), createdAt: Date.now(), name: 'Mimi' }, gender, true);
}

/** 產生互斥的九種建角結果，預覽、戰場和回城共用相同裝備識別碼。 */
export function careerChoices(hero: Character) {
  return careers.map(([job, core, hint]) => ({
    job, core, hint: 'global.trial.' + hint, label: getJob(job)!.nameKey,
    ...outfit(job, hero, hero.look.gender),
  }));
}

/** 轉職面板只接受同一批暫存候選。 */
export type CareerChoice = ReturnType<typeof careerChoices>[number];

/** 僅在空白試玩帳號一次寫入角色和綁定裝備，保留同分頁的其他進度。 */
export function saveCareer(storage: StoragePort, choice: CareerChoice): void {
  const progress = new Map(readProgressEntries(storage));
  if (JSON.parse(progress.get(CHARACTER_STORAGE_KEY) ?? '[]').length) throw new Error('角色已存在。');
  progress.set(CHARACTER_STORAGE_KEY, JSON.stringify([choice.character]));
  progress.set(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify(choice.stash));
  replaceProgressEntries(progress, storage);
}
