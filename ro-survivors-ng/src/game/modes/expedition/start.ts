import { snapshotSkillsValid } from '../../runtime/snapshot-skills';
import { createBattleSimulator } from '../../runtime/battle-simulator';
import type { BattleInitConfig } from '../../runtime/battle-init';
import { bossSnapshotCompatibility, type RunSnapshotInspection, type RunSnapshotV1 } from '../../saves/run-session';
import type { LocalTowerReplay } from '../endless-tower/tower.types';
import { arenaVersionRules, expeditionConfigs, type ExpeditionOptions } from './expedition-config';

/** 入場判斷失敗時，由宿主決定回城或顯示版本提示。 */
export type ExpeditionStart =
  | { readonly ok: false; readonly reason: 'unreadable' | 'missing' | 'boss-expired' | 'boss-newer' | 'replay-newer' | null }
  | { readonly ok: true; readonly snapshot?: RunSnapshotV1; readonly requestedFloor?: number };

/** 優先驗證重播，避免套用目前角色的快照。其他局不得覆蓋不同關卡的未完成進度。 */
export function resolveExpeditionStart(input: {
  readonly stageId: string;
  readonly replayRequested: boolean;
  readonly replay?: LocalTowerReplay;
  readonly wantsResume: boolean;
  readonly character?: BattleInitConfig['character'];
  readonly read: RunSnapshotInspection;
  readonly floor?: number;
}): ExpeditionStart {
  const { stageId, replayRequested, replay, wantsResume, read, floor } = input;
  if (replay) {
    const version = bossSnapshotCompatibility(replay);
    if (version === 'expired') return { ok: false, reason: null };
    if (version === 'newer' ||
        (replay.affixPoolRules !== undefined && replay.affixPoolRules !== 1 && replay.affixPoolRules !== 2) ||
        (replay.skillLevelAffixRules !== undefined &&
          (replay.skillLevelAffixRules !== 1 || replay.affixPoolRules === undefined))) {
      return { ok: false, reason: 'replay-newer' };
    }
    return { ok: true, requestedFloor: replay.startFloor };
  }
  if (replayRequested) return { ok: false, reason: null };
  const snapshot = read.snapshot;
  if (wantsResume && (read.state !== 'ok' || !snapshot)) {
    return { ok: false, reason: read.state === 'invalid' ? 'unreadable' : 'missing' };
  }
  if (snapshot) {
    if (!wantsResume || snapshot.stage !== stageId) return { ok: false, reason: null };
    const version = bossSnapshotCompatibility(snapshot);
    if (version !== 'current') return { ok: false, reason: version === 'expired' ? 'boss-expired' : 'boss-newer' };
    if (input.character && !snapshotSkillsValid(snapshot, input.character)) return { ok: false, reason: 'unreadable' };
  }
  return { ok: true, snapshot: snapshot ?? undefined, requestedFloor: floor || snapshot?.cheat?.towerFloor };
}

/** 依當局版本開新局或還原快照。重播只採用錄製資料，向後跳轉沿用原始設定。 */
export function startExpedition(
  config: BattleInitConfig, options: Omit<ExpeditionOptions, 'rules'>, snapshot?: RunSnapshotV1,
) {
  const { replay } = options;
  if (config.training && (snapshot || replay || options.story || config.isStory || config.stageId !== 'prontera')) {
    throw new Error('訓練場只接受全新的普隆德拉單局。');
  }
  const rules = arenaVersionRules(replay, snapshot);
  const { base, initial } = expeditionConfigs(config, { ...options, rules });
  const simulator = createBattleSimulator();
  const state = snapshot && !replay ? simulator.fromSnapshot(snapshot, initial) : simulator.init(initial);
  return { base, simulator, state };
}
