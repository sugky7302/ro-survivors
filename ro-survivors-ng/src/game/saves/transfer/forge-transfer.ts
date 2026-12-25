import { isCharacterRosterV1 } from '../../characters/character.rules';
import { forgeV1Quality, projectForgeGearV1 } from '../../equipment/forge-projection.rules';
import { readForgeState } from '../../equipment/forge.rules';
import { MAX_REFINE_LEVEL } from '../../equipment/refine.catalog';
import {
  ACCOUNT_STASH_STORAGE_KEY, isAccountStashV1, isGearInstance, migrateLegacyStash, type GearInstance,
} from '../../inventory/account-stash';
import { SKILL_LEVEL_AFFIX } from '../../items/item-identifiers';
import { getJewelSocketCount } from '../../jewels/jewel.rules';
import { isLoadoutRecord } from '../loadout-record';
import { isSaveRecord, SAVE_CHARACTERS_KEY, type SaveV1 } from '../save-v1';

/** 舊版單機倉庫仍可能帶有的符文欄位。符文已移除，轉出時一律剔除。 */
interface LegacyRuneStash {
  readonly runeFragments?: number;
  readonly runes?: unknown;
  readonly runeCatalog?: unknown;
  readonly runeRewardedRuns?: unknown;
}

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
  readonly omittedSkillLevel?: true;
}

/** 通知介面先完成已扣費的候選。 */
export class PendingForgeExportError extends Error {}

/** 產生相容 v1 副本。各來源的裝備參照和原始存檔均保持完整。 */
export function projectForgeArchive(
  save: SaveV1, allowPending: boolean = false,
): { readonly save: SaveV1; readonly differences: readonly ForgeV1Difference[] } {
  const data = { ...save.data };
  delete data['ro-survivors.presets.v1'];
  const account = data[ACCOUNT_STASH_STORAGE_KEY];
  const characters = data[SAVE_CHARACTERS_KEY];
  const stock = isAccountStashV1(account) ? account
    : account === undefined && isCharacterRosterV1(characters) ? migrateLegacyStash(characters) : {};
  const {
    expeditionVersion: _version, baseStones: _stones, affixShards: _shards, imprints: _imprints,
    settledRunIds: _settled, legacyZenyNotice: _notice, forgeDust: _dust, forgeDustWeek: _dustWeek,
    runeFragments: _fragments, runes: _runes, runeCatalog: _catalog, runeRewardedRuns: _rewarded, ...legacyStock
  } = stock as typeof stock & LegacyRuneStash;
  const cards = { ...stock.cards };
  const jewels = { ...stock.jewels };
  const differences: ForgeV1Difference[] = [];
  const changed = new Set<string>();
  /** 將單機版精煉與詞綴欄位投影至原作可表示的存檔。 */
  const project = (gear: GearInstance) => {
    if (gear.forge === undefined && !gear.qualityUpgrade && !gear.baseProgress) {
      const affixes = gear.affixes?.filter((affix) => !isSaveRecord(affix) || affix['stat'] !== SKILL_LEVEL_AFFIX);
      const { refinement, baseProgress, mvpOrigin, runes, ...legacy } = gear as GearInstance & { readonly runes?: unknown };
      const omittedSkillLevel = affixes?.length !== gear.affixes?.length;
      if (!baseProgress && !mvpOrigin && !runes && !refinement && !omittedSkillLevel) return gear;
      const refine = refinement ? Math.min(gear.refine ?? 0, MAX_REFINE_LEVEL) : gear.refine;
      if (!changed.has(gear.uid)) {
        changed.add(gear.uid);
        differences.push({
          uid: gear.uid, itemId: gear.itemId,
          fromQuality: gear.quality ?? 0, toQuality: gear.quality ?? 0,
          fromRefine: gear.refine ?? 0, toRefine: refine ?? 0,
          cards: 0, jewels: 0, affixes: affixes?.length ?? 0, ...(omittedSkillLevel && { omittedSkillLevel: true as const }),
        });
      }
      return { ...legacy, refine, affixes };
    }
    const state = readForgeState(gear);
    if (!allowPending && (state?.pending || state?.reroll || gear.qualityUpgrade?.craft?.pending)) throw new PendingForgeExportError();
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
    data[SAVE_CHARACTERS_KEY] = characters.map(({ expedition: _expedition, forgeStageEligibility: _eligibility, ...character }) => ({
      ...character,
      ...(character.inventory ? { inventory: character.inventory.map((gear) => isGearInstance(gear) ? project(gear) : gear) } : {}),
    }));
  }
  for (const key of Object.keys(data) as (keyof typeof data)[]) {
    const run = data[key];
    if (!key.startsWith('ro-survivors.run.v1.') || !isSaveRecord(run)) continue;
    const {
      hunt: _hunt, bossPhaseRules: _phases, fieldDiscoveryRules: _discoveryRules, forgeLoadout: _loadout,
      runId: _runId, skillLevelAffixRules: _levelRules, ...legacyRun
    } = run;
    const loadout = run['affixLoadout'];
    data[key] = { ...legacyRun,
      // 巢穴首次開放即依賴必要階段，移除版本會讓整份備份無法回讀。
      ...(run['stage'] === 'ant_nest' && { bossPhaseRules: _phases }),
      ...(isLoadoutRecord(loadout) && (_levelRules === 1 ||
        loadout.gear.some((entry) => isGearInstance(entry) && (entry.refinement !== undefined || entry.qualityUpgrade !== undefined))) && {
        affixLoadout: { ...loadout, gear: loadout.gear.map((entry) => isGearInstance(entry) ? project(entry) : entry) },
      }),
      ...(Array.isArray(run['runLoot']) && {
      runLoot: run['runLoot'].map((entry) => isGearInstance(entry) ? project(entry) : entry),
    }) };
  }
  if (_version || _stones || _shards || _imprints || differences.length || _settled !== undefined || _fragments !== undefined || _runes !== undefined || _catalog !== undefined || _rewarded !== undefined || _notice !== undefined || _dust !== undefined || _dustWeek !== undefined) {
    data[ACCOUNT_STASH_STORAGE_KEY] = { ...legacyStock, ...(inventory ? { inventory } : {}), cards, jewels };
  }
  return { save: { ...save, data }, differences };
}
