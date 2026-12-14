import { readForgeState } from '../forge.rules';
import { getEquipmentById } from '../equipment.rules';
import { WeaponType } from '../../items/item-identifiers';
import type { Character } from '../../characters/character.types';
import type { AccountStash } from '../../inventory/account-stash';
import { JobId } from '../../jobs/job.constants';
import { getJobLineage } from '../../talents/talent.rules';

/** 檢查指定職業（含一轉血統）是否可穿戴該裝備 */
export function canJobEquipItem(jobId: JobId, itemId: number): boolean {
  const def = getEquipmentById(itemId);
  if (!def) return false;
  if (jobId === JobId.SoulLinker) {
    if (def.wtype === WeaponType.Knuckle) return false;
    if (def.wtype === WeaponType.Staff) return true;
  }
  if (!def.jobs || def.jobs.length === 0) return true;
  const lineage = getJobLineage(jobId);
  return lineage.some((j) => def.jobs!.includes(j));
}

/** 悟靈士轉職或讀取舊檔時換下拳套。保留原物件及卡片，優先重用本人新手杖。 */
export function reconcileSoulLinkerWeapon(character: Character, stash: AccountStash, nextId: () => string) {
  const current = { character, stash };
  if ((character.promotion ?? character.job) !== JobId.SoulLinker) return current;
  const weapon = stash.inventory.find(item => item.uid === character.equipped['weapon']);
  if (weapon && getEquipmentById(weapon.itemId)?.wtype !== WeaponType.Knuckle) return current;
  const rod = stash.inventory.find(item => item.itemId === 1601 && item.owner === character.id && !readForgeState(item)?.pending);
  // 已經有杖但刻意空手的角色保留其選擇。
  if (!weapon && rod) return current;
  const starter = rod ?? { uid: nextId(), itemId: 1601, cards: [], owner: character.id, affixPoolRules: 2 as const };
  return {
    character: { ...character, equipped: { ...character.equipped, weapon: starter.uid } },
    stash: rod ? stash : { ...stash, inventory: [...stash.inventory, starter] },
  };
}
