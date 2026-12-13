import { normalizeCharacter } from '../../characters/character.rules';
import type { CharacterV1 } from '../../characters/character.types';
import { hasEquippedForgeChoice } from '../../equipment/forge.rules';
import { computeCharacterGearScore } from '../../equipment/stats/gear-score';
import type { AccountStash } from '../../inventory/account-stash';
import { evaluateStageUnlock, listStages } from '../stage.rules';

/** 擷取舊 GS 可進的關卡。劇情入口與普通入口共用關卡的 GS 資格。 */
function previousStageAccess(record: CharacterV1, stash: AccountStash): readonly string[] {
  const character = normalizeCharacter(record);
  const progress = { ...character, gearScore: computeCharacterGearScore(character, stash, true) };
  const stages = new Set<string>();
  for (const expanded of [false, true]) {
    const catalog = listStages(expanded);
    for (const [index, stage] of catalog.entries()) {
      if (stage.gsMin <= 0) continue;
      const unlock = evaluateStageUnlock(progress, index, expanded, true);
      if (unlock?.unlocked && !unlock.closed && (unlock.storyOk || stage.story)) stages.add(stage.id);
    }
  }
  return [...stages];
}

/** 只為尚未遷移且沒有待選詞條的角色計算舊入場資格。無變更時沿用原名單。 */
export function captureStageGearAccess(roster: readonly CharacterV1[], stash: AccountStash) {
  const captured = new Map<string, readonly string[]>();
  const updated = roster.map((record) => {
    if (record.legacyStageGearAccess !== undefined || hasEquippedForgeChoice(stash.inventory, record.equipped ?? {})) return record;
    const access = previousStageAccess(record, stash);
    captured.set(record.id, access);
    return { ...record, legacyStageGearAccess: access };
  });
  return { captured, updated: captured.size ? updated : roster };
}

/** 合併到剛讀出的名單，保留其他分頁已寫入的角色資料及入場資格。 */
export function mergeStageGearAccess(
  stored: readonly CharacterV1[], captured: ReadonlyMap<string, readonly string[]>,
): readonly CharacterV1[] {
  const next = stored.map((record) => record.legacyStageGearAccess === undefined && captured.has(record.id)
    ? { ...record, legacyStageGearAccess: captured.get(record.id) }
    : record);
  return next.some((record, index) => record !== stored[index]) ? next : stored;
}
