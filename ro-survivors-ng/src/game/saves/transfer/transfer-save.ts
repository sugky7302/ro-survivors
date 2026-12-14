import { ACHIEVEMENT_STORAGE_KEY } from '../../achievements/achievement.constants';
import { progressionDyes } from '../../achievements/achievement.rules';
import { isCharacterRosterV1, migrateStandalonePromotion } from '../../characters/character.rules';
import { TOWER_DYE_REWARDS } from '../../cosmetics/tower-dyes.catalog';
import { ACCOUNT_STASH_STORAGE_KEY, isAccountStashV1 } from '../../inventory/account-stash';
import { bestClearedTowerFloor } from '../../modes/endless-tower/progress.rules';
import type { ProgressEntries } from '../progress-keys';
import { isRunStage, isRunSnapshotV1 } from '../run-session/snapshot-codec';
import {
  createStandaloneSave, parseStandaloneSave, type GameSave, type StandaloneSave,
} from '../save-standalone';
import {
  createSaveV1, isSaveRecord, parseSaveV1, saveV1Entries, SAVE_CHARACTERS_KEY, type SaveV1,
  type SaveValidators,
} from '../save-v1';
import { projectForgeArchive, type ForgeV1Difference } from './forge-transfer';

export const gameSaveValidators: SaveValidators = {
  characters: isCharacterRosterV1,
  account: isAccountStashV1,
  run: isRunSnapshotV1,
};

/** 在相容 v1 封套內更新二轉角色與染色，並省略新版試煉與入場資格標記。 */
function migrateTransferProgress(save: SaveV1): SaveV1 {
  const roster = save.data[SAVE_CHARACTERS_KEY];
  if (!isCharacterRosterV1(roster)) return save;
  const data = { ...save.data, [SAVE_CHARACTERS_KEY]: roster.map(
    ({ promotionTrialClaimed: _trial, legacyStageGearAccess: _access, ...character }) => migrateStandalonePromotion(character),
  ) };
  const stored = data[ACHIEVEMENT_STORAGE_KEY];
  const achievements = isSaveRecord(stored) ? stored : {};
  const best = bestClearedTowerFloor(roster);
  const towerDyes = TOWER_DYE_REWARDS.filter(({ floor }) => floor <= best).map(({ name }) => name);
  const dyes = [...new Set([...progressionDyes(achievements['dyes'], roster), ...towerDyes])];
  if (dyes.length || Array.isArray(achievements['dyes'])) data[ACHIEVEMENT_STORAGE_KEY] = { ...achievements, dyes };
  return { ...save, data };
}

/** 驗證相容 v1 或單機備份。舊版產生的 v1 新制欄位也依相容規則投影。 */
export function readTransferSave(raw: string): GameSave {
  const full = parseStandaloneSave(raw, {
    ...gameSaveValidators, run: (value) => isRunSnapshotV1(value, (id) => id === 'endless' || isRunStage(id)),
  });
  if (full) return full;
  return projectForgeArchive(migrateTransferProgress(parseSaveV1(raw, gameSaveValidators)), true).save;
}

/** 建立可供玩家確認的相容匯出與差異清單。 */
export function previewTransferSave(
  entries: ProgressEntries, now: Date,
): { readonly save: SaveV1; readonly differences: readonly ForgeV1Difference[] } {
  return projectForgeArchive(migrateTransferProgress(createSaveV1(entries, now)));
}

/** 匯出完整的新制裝備和待選候選。 */
export function createFullTransferSave(entries: ProgressEntries, now: Date): StandaloneSave {
  return createStandaloneSave(createSaveV1(entries, now));
}

/** 先選擇能完整還原本機進度的備份格式，並產生匯入後的資料。由 Web 先下載再寫入。 */
export function prepareTransfer(
  entries: ProgressEntries, save: GameSave, now: Date,
): { readonly backup: GameSave; readonly replacement: ProgressEntries } {
  const source = createSaveV1(entries, now);
  const backup = needsStandaloneBackup(source) ? createStandaloneSave(source) : migrateTransferProgress(source);
  const data = { ...retainLocalCharacterProgress(save.version === 2 ? save.data : migrateTransferProgress(save).data, source.data) };
  // 舊檔不包含本機預設，不可因匯入而刪除既有配置。
  const presets = 'ro-survivors.presets.v1';
  if (!(presets in data) && presets in source.data) data[presets] = source.data[presets];
  const replacement = saveV1Entries({ format: 'ro-survivors-save', version: 1, exportedAt: save.exportedAt, data });
  return { backup, replacement };
}

/** 同一角色匯入舊檔時保留本機已領試煉獎勵及已保存的舊關卡資格。 */
function retainLocalCharacterProgress(incoming: SaveV1['data'], current: SaveV1['data']): SaveV1['data'] {
  const roster = incoming[SAVE_CHARACTERS_KEY];
  const local = current[SAVE_CHARACTERS_KEY];
  if (!isCharacterRosterV1(roster) || !isCharacterRosterV1(local)) return incoming;
  const previous = new Map(local.map((character) => [character.id, character]));
  return {
    ...incoming,
    [SAVE_CHARACTERS_KEY]: roster.map((character) => {
      const saved = previous.get(character.id);
      if (!saved) return character;
      const access = saved.legacyStageGearAccess;
      return {
        ...character,
        ...(saved.promotionTrialClaimed && { promotionTrialClaimed: true as const }),
        ...(access !== undefined && { legacyStageGearAccess: [...new Set([...access, ...(character.legacyStageGearAccess ?? [])])] }),
      };
    }),
  };
}

/** 保留相容匯入會省略的新制裝備、符文與續玩資料。 */
function needsStandaloneBackup(source: SaveV1): boolean {
  if ('ro-survivors.presets.v1' in source.data) return true;
  const account = source.data[ACCOUNT_STASH_STORAGE_KEY];
  if (isAccountStashV1(account) && (
    account.expeditionVersion || account.affixShards || account.baseStones || account.imprints ||
    account.runeFragments !== undefined || account.runes !== undefined || account.runeCatalog !== undefined ||
    account.runeRewardedRuns !== undefined || account.forgeDust !== undefined || account.forgeDustWeek !== undefined || account.inventory?.some((gear) =>
      gear.baseProgress || gear.forge !== undefined || gear.affixPoolRules !== undefined || gear.refinement !== undefined || gear.qualityUpgrade !== undefined)
  )) return true;
  const characters = source.data[SAVE_CHARACTERS_KEY];
  if (isCharacterRosterV1(characters) && characters.some((character) =>
    character.expedition || character.forgeStageEligibility?.length || character.legacyStageGearAccess?.length || character.runeWordChoice !== undefined || character.promotionTrialClaimed ||
    character.inventory?.some((gear) => gear['forge'] !== undefined || gear['affixPoolRules'] !== undefined || gear['refinement'] !== undefined || gear['qualityUpgrade'] !== undefined))) return true;
  return Object.entries(source.data).some(([key, run]) =>
    key.startsWith('ro-survivors.run.v1.') && (!isRunSnapshotV1(run) || run.hunt !== undefined || run.runId !== undefined ||
      run.forgeLoadout !== undefined || run.affixPoolRules !== undefined ||
      run.runLoot.some((gear) => gear['forge'] !== undefined || gear['affixPoolRules'] !== undefined || gear['refinement'] !== undefined || gear['qualityUpgrade'] !== undefined)));
}
