import type { BattleSimulationContext } from './battle-simulation-context';
import type { RunSnapshotV1 } from '../saves/run-session/run-snapshot';
import type { GearInstance } from '../inventory/account-stash';
import { festivalBallsFromSnapshot, type restoreRunSnapshot } from '../saves/run-session/snapshot-codec';
import { PET_CATALOG } from '../pets/pet.rules';
import { snapshotRecord } from '../saves/run-session/pyramid-snapshot';
import { PASSIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import { EXPANDED_STATUS_IDS, type ExpandedStatusId } from '../combat/status-effects/status-effect.constants';
import { getExpandedStatus } from '../combat/status-effects/status-effect.rules';

/** 重建舊局被動等級與道具槽，略過無效的舊欄位。 */
export function restoreBonuses(
  state: Pick<BattleSimulationContext,
    | 'passiveRanks' | 'passives' | 'resolveRunItemSlot' | 'runItemSlots'
  >,
  restored: ReturnType<typeof restoreRunSnapshot>,
): void {
  const snap = restored.snapshot;
  // 還原被動技能
  state.passives = {};
  for (const [id, value] of snap.passives) {
    if (typeof id !== 'string') continue;
    const spec = PASSIVE_SKILL_SPECS[id];
    if (!spec) continue;
    if (typeof value === 'number' && Number.isFinite(value)) {
      state.passives[id] = value;
      continue;
    }
    const record = snapshotRecord(value);
    if (!record) continue;
    state.passives[id] = Object.fromEntries(Object.keys(spec.stats).flatMap((stat) => {
      const bonus = record[stat];
      return typeof bonus === 'number' && Number.isFinite(bonus) ? [[stat, bonus]] : [];
    }));
  }
  state.passiveRanks = {};
  for (const pair of snap.passiveRank) {
    if (typeof pair[0] === 'string' && typeof pair[1] === 'number') {
      state.passiveRanks[pair[0]] = pair[1];
    }
  }

  // 還原局內道具（相容原作槽位鍵 `{ item, vals, quality }` 與舊版道具鍵 `[itemId, { vals }]`）
  state.runItemSlots.clear();
  for (const [key, entry] of restored.runItems) {
    const vals = entry.vals.filter((v): v is number => typeof v === 'number');
    const rawItem = typeof entry['item'] === 'string' ? entry['item'] : key;
    const rawQuality = typeof entry['quality'] === 'number' ? Math.max(0, Math.trunc(entry['quality'])) : 0;
    const slotId = state.resolveRunItemSlot(key, rawItem);
    if (slotId) {
      state.runItemSlots.set(slotId, { item: rawItem, vals, quality: rawQuality });
    }
  }
}

/** 還原本局戰利品、擊殺與傷害帳本，不發放獎勵。 */
export function restoreLedger(
  state: Pick<BattleSimulationContext,
    | 'damageLogMap' | 'incomingDamage' | 'killsByMonster' | 'lootBalls'
    | 'lootCards' | 'lootEggs' | 'lootGear' | 'lootJewels'
    | 'mvpsDefeated' | 'noEgg'
  >,
  restored: ReturnType<typeof restoreRunSnapshot>,
): void {
  const snap = restored.snapshot;
  // 還原戰利品與統計
  state.lootGear = snap.runLoot.map((g) => {
    // v1 的 id 僅供舊格式辨認物品，還原現行裝備時移除重複欄位。
    const { id, ...gear } = g;
    return (snap.fieldRoute && gear['itemId'] === id ? gear : g) as unknown as GearInstance;
  });
  state.lootCards = [...snap.runCards];
  state.lootEggs = [...(snap.runEggs ?? [])];
  for (const eggItemId of state.lootEggs) {
    for (const pet of PET_CATALOG) {
      if (pet.egg === eggItemId) state.noEgg.add(pet.id);
    }
  }
  state.lootJewels = (snap.runJewels ?? []).filter((j): j is string => typeof j === 'string');
  state.lootBalls = [...festivalBallsFromSnapshot(snap)];
  state.mvpsDefeated = [...(snap.mvpsKilled ?? [])];

  state.killsByMonster = {};
  for (const [mobId, count] of restored.killsBy) {
    state.killsByMonster[mobId] = count;
  }

  state.damageLogMap.clear();
  state.incomingDamage.restore(snap.incomingDamage);
  for (const [skillId, parts] of restored.dmgLog) {
    const byPart: Record<string, number> = {};
    let total = 0;
    for (const [part, val] of parts) {
      byPart[part] = val;
      total += val;
    }
    const counts = snap.skillCounts?.[skillId];
    state.damageLogMap.set(skillId, {
      skillId,
      totalDamage: total,
      hits: counts && Number.isSafeInteger(counts.hits) && counts.hits >= 0 ? counts.hits : total > 0 ? 1 : 0,
      kills: counts && Number.isSafeInteger(counts.kills) && counts.kills >= 0 ? counts.kills : 0,
      maxHit: restored.dmgMax.get(skillId) ?? total,
      sinceSec: restored.dmgSince.get(skillId) ?? 0,
      byPart,
    });
  }
}

/** 按關卡與擴充模式還原玩家狀態，保留原有剩餘時間。 */
export function restorePlayerStatuses(
  state: Pick<BattleSimulationContext,
    | 'expandedContent' | 'playerStatusImmunityMs' | 'playerStatuses' | 'yggdrasilBrewUsed'
  >,
  snap: RunSnapshotV1,
): void {
  // 擴充模式：還原玩家異常狀態、硬控免疫倒數與天地樹果釀觸發狀態
  state.playerStatuses = [];
  state.playerStatusImmunityMs = {};
  state.yggdrasilBrewUsed = state.expandedContent && snap.yggdrasilBrewUsed === 1;
  if (state.expandedContent || snap.stage === 'glast_heim' || snap.stage === 'glast_rescue' || snap.stage === 'clock_tower') {
    const validIds = new Set<string>(state.expandedContent ? EXPANDED_STATUS_IDS : ['silence', 'stun']);
    if (Array.isArray(snap.playerStatuses)) {
      for (const entry of snap.playerStatuses) {
        if (
          typeof entry.id === 'string' &&
          validIds.has(entry.id) &&
          typeof entry.remainingMs === 'number' &&
          Number.isFinite(entry.remainingMs) &&
          entry.remainingMs > 0
        ) {
          const id = entry.id as ExpandedStatusId;
          const remainingSec = entry.remainingMs / 1000;
          const durationSec =
            typeof entry.durationMs === 'number' && Number.isFinite(entry.durationMs) && entry.durationMs > 0
              ? entry.durationMs / 1000
              : Math.max(remainingSec, getExpandedStatus(id).baseDurationSec);
          const tickAccSec =
            typeof entry.tickAccMs === 'number' && Number.isFinite(entry.tickAccMs) && entry.tickAccMs >= 0
              ? entry.tickAccMs / 1000
              : 0;
          const stacks =
            typeof entry.stacks === 'number' && Number.isFinite(entry.stacks) && entry.stacks >= 1
              ? Math.trunc(entry.stacks)
              : 1;
          state.playerStatuses.push({ id, remainingSec, durationSec, tickAccSec, stacks });
        }
      }
    }
    if (snap.playerStatusImmunityMs && typeof snap.playerStatusImmunityMs === 'object') {
      for (const [id, ms] of Object.entries(snap.playerStatusImmunityMs)) {
        if (validIds.has(id) && typeof ms === 'number' && Number.isFinite(ms) && ms > 0) {
          state.playerStatusImmunityMs[id as ExpandedStatusId] = ms;
        }
      }
    }
  }
}
