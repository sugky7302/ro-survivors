import { ACCOUNT_STASH_STORAGE_KEY, isAccountStashV1, isGearInstance, migrateLegacyStash, type GearInstance } from '@entities/account-stash';
import { isCharacterRosterV1 } from '@entities/character';
import { forgeV1Quality, projectForgeGearV1, readForgeState } from '@entities/item';
import { getJewelSocketCount } from '@entities/jewel';
import { isSaveRecord, SAVE_CHARACTERS_KEY, type SaveV1 } from '@entities/save-game';

/** 每件轉換至相容存檔前需顯示的差異。 */
export interface ForgeV1Difference {
  readonly uid: string;
  readonly itemId: number;
  readonly fromQuality: number;
  readonly toQuality: number;
  readonly fromRefine: number;
  readonly toRefine: number;
  readonly cards: number;
  readonly jewels: number;
  readonly affixes: number;
}

/** 通知介面先完成已扣費的候選。 */
export class PendingForgeExportError extends Error {}

/** 產生相容 v1 副本。各來源的裝備參照和原始存檔均保持完整。 */
export function projectForgeArchive(
  save: SaveV1, allowPending: boolean = false,
): { readonly save: SaveV1; readonly differences: readonly ForgeV1Difference[] } {
  const data = { ...save.data };
  const account = data[ACCOUNT_STASH_STORAGE_KEY];
  const characters = data[SAVE_CHARACTERS_KEY];
  const stock = isAccountStashV1(account) ? account
    : account === undefined && isCharacterRosterV1(characters) ? migrateLegacyStash(characters) : {};
  const { runeFragments: _fragments, runes: _runes, runeCatalog: _catalog, runeRewardedRuns: _rewarded, ...legacyStock } = stock;
  const cards = { ...stock.cards };
  const jewels = { ...stock.jewels };
  const differences: ForgeV1Difference[] = [];
  const changed = new Set<string>();
  const project = (gear: GearInstance) => {
    if (gear.forge === undefined) return gear;
    const state = readForgeState(gear);
    if (!allowPending && (state?.pending || state?.reroll)) throw new PendingForgeExportError();
    const quality = forgeV1Quality(gear.itemId, gear.quality ?? 0);
    const result = projectForgeGearV1(gear, getJewelSocketCount(gear.tier, quality));
    if (!result) return gear;
    if (!changed.has(gear.uid)) {
      changed.add(gear.uid);
      for (const card of result.returnedCards) cards[card] = (cards[card] ?? 0) + 1;
      for (const jewel of result.returnedJewels) jewels[jewel] = (jewels[jewel] ?? 0) + 1;
      differences.push({
        uid: gear.uid, itemId: gear.itemId, fromQuality: gear.quality ?? 0, toQuality: quality,
        fromRefine: gear.refine ?? 0, toRefine: result.gear.refine,
        cards: result.returnedCards.length, jewels: result.returnedJewels.length, affixes: result.gear.affixes.length,
      });
    }
    return result.gear;
  };
  const inventory = stock.inventory?.map(project);
  if (isCharacterRosterV1(characters)) {
    data[SAVE_CHARACTERS_KEY] = characters.map(({ forgeStageEligibility: _eligibility, runeWordChoice: _word, ...character }) => ({
      ...character,
      ...(character.inventory ? { inventory: character.inventory.map((gear) => isGearInstance(gear) ? project(gear) : gear) } : {}),
    }));
  }
  for (const key of Object.keys(data) as (keyof typeof data)[]) {
    const run = data[key];
    if (!key.startsWith('ro-survivors.run.v1.') || !isSaveRecord(run)) continue;
    const { forgeLoadout: _loadout, runId: _runId, ...legacyRun } = run;
    data[key] = { ...legacyRun, ...(Array.isArray(run['runLoot']) && {
      runLoot: run['runLoot'].map((entry) => isGearInstance(entry) ? project(entry) : entry),
    }) };
  }
  if (differences.length || _fragments !== undefined || _runes !== undefined || _catalog !== undefined || _rewarded !== undefined) {
    data[ACCOUNT_STASH_STORAGE_KEY] = { ...legacyStock, ...(inventory ? { inventory } : {}), cards, jewels };
  }
  return { save: { ...save, data }, differences };
}
