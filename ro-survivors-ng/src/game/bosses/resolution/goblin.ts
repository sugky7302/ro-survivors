import { showBlades } from './cast-resources';
import type { RuntimeMonster } from '../../spawning/wave-spawner';
import type { Point } from '../cast';
import type { GoblinRuntime } from '../goblin-encounter-runtime';
import type { GoblinJob } from '../goblin-encounter-queue';
import { enqueueBossAtom, type BossAtomTask } from '../boss-atom-queue';
import type { BossAttackHost, TreeBinding, Brain, EncounterFrame, BossBattleState } from '../boss-state';
import { walkableLanding, sweepDash, facePoint } from './movement';
import { emitBossImpact, setTreeTrace } from './effects';
import { warnTreeAtom } from './warnings';
import { hitTreeArea } from './damage';
import type { ResolutionFrame } from './handlers';
import { bindEncounter } from './encounter-frame';

/** 跳躍使用安全落點，命中後依原招式的位置顯示煙霧。 */
export function queueGoblinJump(
  battle: Pick<BossBattleState, 'nextWarning'>,
  monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost, handle: number,
  skillKey: string | undefined, at: number, target: Point, windupMs: number, radius: number, multiplier: number,
): void {
  const landing = walkableLanding(host.bounds, monster, target);
  const flightMs = Math.min(420, windupMs * 0.45);
  const start = at + (windupMs - flightMs);
  facePoint(monster, landing);
  brain.motion = { from: { x: monster.x, y: monster.y }, to: landing, start, end: start + flightMs, kind: 'jump' };
  tree.motionHandle = handle;
  warnTreeAtom(battle, brain, tree, host, { type: 'warn', at, handle, skillKey, windupMs, multiplier,
    area: { kind: 'circle', ...landing, radius }, pose: true, fx: 'quiet',
    goblinCue: { kind: 'trident', point: target, radius } });
}

/** 以相同來源和排程推進哥布林工作，不為每個動畫工作重建場地介面。 */
export function getGoblinRuntime(current: ResolutionFrame, task: BossAtomTask): GoblinRuntime {
  const { battle, monster, brain, tree, host } = current;
  const frame = battle.goblinFrame ??= createGoblinFrame(battle, monster, brain, tree, host, task);
  return bindEncounter(frame, current, task);
}

/** 將哥布林的長時間工作接到當前戰鬥介面。排程保留原施放的傷害來源。 */
function createGoblinFrame(
  battle: Pick<BossBattleState, 'nextWarning'>,
  monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost, task: BossAtomTask,
): EncounterFrame<GoblinRuntime> {
  const runtime: GoblinRuntime = {
    /** 以工作到期時刻計算後續排程。 */
    get at() { return frame.task.at; },
    /** 回傳本次工作所屬的首領。 */
    get source() { return frame.monster; },
    target: () => frame.host.target(),
    face: (point) => facePoint(frame.monster, point),
    pose: () => { frame.brain.animStart = frame.task.at; },
    dash: (from, to, durationMs) => {
      const start = frame.task.at;
      frame.brain.motion = { from, to, start, end: start + durationMs, kind: 'dash' };
      frame.tree.motionHandle = frame.task.handle;
    },
    jump: (to, windupMs, radius, multiplier) => queueGoblinJump(battle, frame.monster, frame.brain, frame.tree,
      frame.host, frame.task.handle, frame.task.skillKey, frame.task.at, to, windupMs, radius, multiplier),
    pull: (point) => {
      const target = frame.host.target();
      if (target) frame.host.pullPlayer?.(sweepDash(frame.host.bounds, target, point));
    },
    slow: (factor, duration) => frame.host.geffen?.slowPlayer(factor, duration),
    warn: (warning) => { warnTreeAtom(battle, frame.brain, frame.tree, frame.host,
      { ...warning, type: 'warn', at: frame.task.at, handle: frame.task.handle, skillKey: frame.task.skillKey }); },
    enqueue: (at, job: GoblinJob) => enqueueBossAtom(frame.tree.queue,
      { type: 'goblin', at, handle: frame.task.handle, skillKey: frame.task.skillKey, job }),
    reschedule: (at) => {
      frame.task.at = at;
      enqueueBossAtom(frame.tree.queue, frame.task);
    },
    hit: (area, damage) => { hitTreeArea(frame.monster, frame.host, area, damage, frame.task.skillKey); },
    nextTrace: () => battle.nextWarning++,
    trace: (id, style, areas) => setTreeTrace(frame.brain, id, style, areas),
    blades: (blades) => showBlades(frame.brain, frame.task.handle, blades),
    updateSpear: (index, blade) => {
      const all = frame.tree.spearsByHandle ??= new Map();
      const handle = frame.task.handle;
      let spears = all.get(handle);
      if (!spears) all.set(handle, spears = new Map());
      if (blade) spears.set(index, blade);
      else spears.delete(index);
      showBlades(frame.brain, handle, [...spears.values()]);
      if (spears.size === 0) all.delete(handle);
    },
    refreshSpears: () => {
      const spears = frame.tree.spearsByHandle?.get(frame.task.handle);
      showBlades(frame.brain, frame.task.handle, spears && [...spears.values()]);
    },
    areaEffect: (area, style) => frame.host.emit({ type: 'boss_area_fx', area, style, terrainOverlay: true }),
    effect: (point, size, impact) => emitBossImpact(frame.host, point, size, impact),
  };
  const frame = { monster, brain, tree, host, task, runtime };
  return frame;
}
