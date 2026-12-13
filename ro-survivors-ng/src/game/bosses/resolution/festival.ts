import { releaseCastRandom } from './cast-resources';
import type { RuntimeMonster } from '../../spawning/wave-spawner';
import {
  festivalProjectileEvent, resolveFestivalPeerPoint, type FestivalRuntime, type FestivalJob,
} from '../../modes/festival';
import { enqueueBossAtom, type BossAtomTask } from '../boss-atom-queue';
import type { BossAttackHost, TreeBinding, Brain, EncounterFrame, BossBattleState } from '../boss-state';
import { walkableLanding, facePoint } from './movement';
import { emitBossImpact, findEncounterUnit } from './effects';
import { warnTreeAtom } from './warnings';
import { enqueueTreeZone } from './zones';
import type { ResolutionFrame } from './handlers';
import { bindEncounter } from './encounter-frame';

/** 重用節慶的場地操作。當前工作保留施放來源和影響時間。 */
export function getFestivalRuntime(current: ResolutionFrame, task: BossAtomTask): FestivalRuntime {
  const { battle, monster, brain, tree, host } = current;
  const frame = battle.festivalFrame ??= createFestivalFrame(battle, monster, brain, tree, host, task);
  return bindEncounter(frame, current, task);
}

/** 將節慶工作的地形、搭檔及命中操作接到戰鬥狀態。 */
function createFestivalFrame(
  battle: Pick<BossBattleState, 'nextWarning'>,
  monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost, task: BossAtomTask,
): EncounterFrame<FestivalRuntime> {
  const runtime: FestivalRuntime = {
    /** 以工作到期時刻計算後續排程。 */
    get at() { return frame.task.at; },
    /** 回傳本次工作所屬的首領。 */
    get source() { return frame.monster; },
    target: () => frame.host.target(),
    safe: (point) => walkableLanding(frame.host.bounds, frame.monster, point),
    random: (last) => {
      const random = frame.tree.randomByHandle.get(frame.task.handle);
      if (last) releaseCastRandom(frame.tree, frame.task.handle);
      return random;
    },
    peer: (last) => {
      const handle = frame.task.handle;
      const release = last && !frame.tree.queue.some((item) =>
        item.handle === handle && item.type === 'festival' && item.job.kind === 'mochiPass');
      return resolveFestivalPeerPoint(frame.tree.festivalPeers, handle, release,
        (id) => findEncounterUnit(frame.host.geffen, id));
    },
    dash: (to, durationMs) => {
      const at = frame.task.at;
      const source = frame.monster;
      frame.brain.animStart = at;
      facePoint(source, to);
      frame.brain.motion = { from: { x: source.x, y: source.y }, to, start: at, end: at + durationMs, kind: 'dash' };
      frame.tree.motionHandle = frame.task.handle;
    },
    projectile: (from, to, radius, durationMs, height, style, spin) =>
      frame.host.emit(festivalProjectileEvent(frame.monster.id, from, to, radius, durationMs, height, style, spin)),
    warn: (warning) => warnTreeAtom(battle, frame.brain, frame.tree, frame.host,
      { ...warning, type: 'warn', at: frame.task.at, handle: frame.task.handle, skillKey: frame.task.skillKey }),
    enqueue: (at, job: FestivalJob) => enqueueBossAtom(frame.tree.queue,
      { type: 'festival', at, handle: frame.task.handle, skillKey: frame.task.skillKey, job }),
    persistMochi: (area, durationMs) =>
      enqueueTreeZone(battle, frame.brain, frame.tree, frame.task, area, durationMs, { style: 'mochi' }),
    slow: (factor, durationMs) => frame.host.geffen?.slowPlayer(factor, durationMs),
    areaEffect: (area, style) => frame.host.emit({ type: 'boss_area_fx', area, style, terrainOverlay: true }),
    effect: (point, radius, impact) => emitBossImpact(frame.host, point, radius, impact),
  };
  const frame = { monster, brain, tree, host, task, runtime };
  return frame;
}
