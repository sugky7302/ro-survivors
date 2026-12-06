import {
  ACCOUNT_STASH_STORAGE_KEY,
  isAccountStashV1,
  migrateLegacyStash,
  normalizeAccountStash,
  removeCharacterGear,
} from '@entities/account-stash';
import type { AccountStash, GearInstance } from '@entities/account-stash';
import {
  ACHIEVEMENT_STORAGE_KEY,
  completedAchievements,
  normalizeAchievements,
} from '@entities/achievement';
import type { AchievementProgress } from '@entities/achievement';
import {
  CHARACTER_STORAGE_KEY,
  characterJob,
  normalizeCharacter,
  removeCharacter,
} from '@entities/character';
import type { Character, CharacterV1 } from '@entities/character';
import { COSMETICS_STORAGE_KEY, parseCosmeticCollection } from '@entities/cosmetics';
import type { CosmeticCollection } from '@entities/cosmetics';
import {
  calculateItemGearScore,
  getCardSlotCount,
  getEquipmentById,
  isTwoHandedWeapon,
} from '@entities/item';
import type { GearAffix } from '@entities/item';
import { scoreCard } from '@entities/card';
import { JEWEL_TWO_HANDED_MULTIPLIER, scoreJewelSlots } from '@entities/jewel';
import { PET_CATALOG, PET_STORAGE_KEY } from '@entities/pet';
import type { PetCollection } from '@entities/pet';
import { runSnapshotKey } from '@entities/run-session';
import { isProgressKey, readProgressEntries, replaceProgressEntries } from '@entities/save-game';
import type { ProgressKey } from '@entities/save-game';
import type { StoragePort } from '@shared/lib/storage';

function readParsed(storage: StoragePort, key: string): unknown {
  const raw = storage.read(key);
  return raw === null ? undefined : JSON.parse(raw);
}

export function readStash(storage: StoragePort, characters: readonly CharacterV1[]): AccountStash {
  const saved = readParsed(storage, ACCOUNT_STASH_STORAGE_KEY);
  if (saved === undefined) return migrateLegacyStash(characters);
  if (!isAccountStashV1(saved)) throw new Error('帳號倉庫資料無效。');
  return normalizeAccountStash(saved);
}

/** 讀取並解析本機外觀收藏（含各角色穿戴中的外觀頭飾／武器／盾牌）。 */
export function readCosmetics(storage: StoragePort): CosmeticCollection {
  try {
    return parseCosmeticCollection(readParsed(storage, COSMETICS_STORAGE_KEY));
  } catch {
    return { owned: [], worn: {} };
  }
}

export function profileProgress(storage: StoragePort, characters: readonly CharacterV1[]) {
  const saved = readParsed(storage, ACHIEVEMENT_STORAGE_KEY) as
    Partial<AchievementProgress> | undefined;
  const collection = readParsed(storage, PET_STORAGE_KEY) as PetCollection | undefined;
  const unlocked = PET_CATALOG.filter((pet) => !pet.secret && collection?.pets?.[pet.id]);
  const progress = normalizeAchievements(saved, characters.map(normalizeCharacter));
  const count = completedAchievements(progress, {
    pets: unlocked.map(({ id }) => id),
    loyalPets: unlocked
      .filter(({ id }) => (collection?.pets[id]?.intimacy ?? 0) >= 910)
      .map(({ id }) => id),
  }).length;
  return { count, dyes: progress.dyes };
}

export function assignStarterGear(
  character: Character,
  stash: AccountStash,
  nextId: () => string,
): { character: Character; stash: AccountStash } {
  if (character.starterGiven) return { character, stash };
  const equipped = { ...character.equipped };
  const gear = (characterJob(character.job)?.starterItemIds ?? []).flatMap<GearInstance>(
    (itemId) => {
      const definition = getEquipmentById(itemId);
      if (!definition) return [];
      const uid = nextId();
      equipped[definition.slot] ??= uid;
      return [
        {
          uid,
          itemId,
          cards: Array.from({ length: getCardSlotCount(itemId) }, () => null),
          owner: character.id,
        },
      ];
    },
  );
  return {
    character: { ...character, equipped, starterGiven: true },
    stash: { ...stash, inventory: [...stash.inventory, ...gear] },
  };
}

export function saveRosterWithStash(
  storage: StoragePort,
  characters: readonly CharacterV1[],
  stash: AccountStash,
  deletedId?: string,
): void {
  const current = new Map(readProgressEntries(storage));
  current.set(CHARACTER_STORAGE_KEY, JSON.stringify(characters));
  current.set(ACCOUNT_STASH_STORAGE_KEY, JSON.stringify(stash));
  if (deletedId) {
    current.delete(runSnapshotKey(deletedId));
    deleteIfProgressKey(current, `ro-survivors.stages-seen.v1.${deletedId}`);
    const cosmetics = readParsed(storage, COSMETICS_STORAGE_KEY) as CosmeticCollection | undefined;
    if (cosmetics && Object.hasOwn(cosmetics.worn, deletedId)) {
      const worn = { ...cosmetics.worn };
      delete worn[deletedId];
      current.set(COSMETICS_STORAGE_KEY, JSON.stringify({ ...cosmetics, worn }));
    }
  }
  replaceProgressEntries(current, storage);
}

function deleteIfProgressKey(current: Map<ProgressKey, string>, key: string) {
  if (isProgressKey(key)) current.delete(key);
}

export function deleteRosterCharacter(
  storage: StoragePort,
  characters: readonly CharacterV1[],
  stash: AccountStash,
  id: string,
  deletePresets?: (characterId: string) => void,
): void {
  saveRosterWithStash(storage, removeCharacter(characters, id), removeCharacterGear(stash, id), id);
  deletePresets?.(id);
}

export function gearScore(character: CharacterV1, stash: AccountStash): number {
  const job = character.job === 'novice' ? 'swordsman' : character.job;
  return [...new Set(Object.values(character.equipped ?? {}))].reduce((sum, uid) => {
    const gear = stash.inventory.find((item) => item.uid === uid);
    if (!gear) return sum;
    const cards = gear.cards.reduce<number>(
      (total, card) => total + (card ? scoreCard(card, job) : 0),
      0,
    );
    const definition = getEquipmentById(gear.itemId);
    const jewels = scoreJewelSlots(
      (gear.jewels ?? []).filter((value): value is string => typeof value === 'string'),
      job,
      definition && isTwoHandedWeapon(definition) ? JEWEL_TWO_HANDED_MULTIPLIER : 1,
    );
    return (
      sum +
      calculateItemGearScore(
        {
          ...gear,
          affixes: gear.affixes as readonly GearAffix[] | undefined,
        },
        job,
        { cardScoresSum: cards, jewelScoresSum: jewels },
      )
    );
  }, 0);
}
