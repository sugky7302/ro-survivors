import { fieldLine } from '../geometry';
import { releaseCastRandom, showBlades } from './cast-resources';
import { MonsterTier } from '../../monsters/monster.constants';
import type { RuntimeMonster } from '../../spawning/wave-spawner';
import type { Point } from '../cast';
import type { KoboldJob } from '../kobold-encounter-queue';
import type { KoboldRuntime } from '../kobold-encounter-runtime';
import { enqueueBossAtom, type BossAtomTask } from '../boss-atom-queue';
import type { BossAttackHost, TreeBinding, Brain, EncounterFrame, BossBattleState } from '../boss-state';
import { createBrain } from '../boss-brain';
import { clampToMap, walkableLanding, sweepDash, facePoint } from './movement';
import { emitBossImpact, findEncounterUnit } from './effects';
import { warnTreeAtom, moveTreeWarning } from './warnings';
import { hitTreeArea } from './damage';
import type { ResolutionFrame } from './handlers';
import { bindEncounter } from './encounter-frame';

/** 還原隊形的來源。若來源已死亡，移除該隊形留下的位移。 */
export function restoreFormation(brain: Brain, host: BossAttackHost): void {
  const saved = brain.pendingFormation!;
  brain.pendingFormation = undefined;
  const source = findEncounterUnit(host.geffen, saved.sourceId);
  if (!source || source.dead) {
    brain.motion = undefined;
    return;
  }
  brain.formation = { source, until: saved.until };
  if (brain.motion) brain.motion = { ...brain.motion, source };
}

/** 聯合攻擊沿用小隊的姿勢，只改變既有藍圖中可用的朝向與動畫。 */
export function poseKobolds(
  battle: Pick<BossBattleState, 'brains'>,
  host: BossAttackHost, aim: Point, at: number,
): void {
  for (const ally of host.geffen?.enemies ?? []) {
    if (ally.dead || (ally.defId !== 'kobold_axe' && ally.defId !== 'kobold_hammer' && ally.defId !== 'kobold_mace')) continue;
    const brain = battle.brains.get(ally);
    if (brain) brain.animStart = at;
    if (ally.x !== aim.x) ally.facingX = aim.x > ally.x ? 1 : -1;
  }
}

/** 依小隊順序安排站位及衝鋒，讓每條路線保留造成傷害的實體。 */
export function queueKoboldFormation(
  battle: Pick<BossBattleState, 'brains' | 'nextWarning' | 'rng'>,
  monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost, handle: number,
  skillKey: string | undefined, angle: number,
): void {
  const at = host.nowMs;
  const origin = { x: monster.x, y: monster.y };
  const allies = host.geffen?.enemies.filter((unit) =>
    unit !== monster && !unit.dead && unit.tier !== MonsterTier.Normal && unit.def.group === monster.def.group) ?? [];
  for (const [index, member] of [monster, ...allies].entries()) {
    let memberBrain = battle.brains.get(member);
    if (!memberBrain) {
      memberBrain = createBrain(battle, member, at, host.allowSummons, host.endless, host.allowFieldOnlyAttacks !== false,
        host.geffen?.tier3 ?? false, host.fieldStageId);
      battle.brains.set(member, memberBrain);
    }
    const lateral = (index % 2 ? 1 : -1) * Math.ceil(index / 2) * (90 + 75);
    const from = walkableLanding(host.bounds, monster, {
      x: origin.x - Math.sin(angle) * lateral, y: origin.y + Math.cos(angle) * lateral,
    });
    const to = { x: from.x + Math.cos(angle) * 600, y: from.y + Math.sin(angle) * 600 };
    member.facingX = Math.cos(angle) >= 0 ? 1 : -1;
    memberBrain.formation = { source: monster, until: at + 950 + 620 };
    memberBrain.motion = { from: { x: member.x, y: member.y }, to: from, start: at, end: at + 450, kind: 'dash', source: monster };
    warnTreeAtom(battle, brain, tree, host, { type: 'warn', at, handle, skillKey, area: fieldLine(from, angle, 600, 90),
      windupMs: 950, multiplier: 0, fx: 'quiet', pose: false,
      koboldCue: { kind: 'formation', memberId: member.id, to, damage: 2, first: index === 0 } });
  }
}

/** 重用犬妖工作介面，保留固定的隊形、碰撞與警示順序。 */
export function getKoboldRuntime(current: ResolutionFrame, task: BossAtomTask): KoboldRuntime {
  const { battle, monster, brain, tree, host } = current;
  const frame = battle.koboldFrame ??= createKoboldFrame(battle, monster, brain, tree, host, task);
  return bindEncounter(frame, current, task);
}

/** 將犬妖工作的追蹤及傷害接到當前排程。 */
function createKoboldFrame(
  battle: Pick<BossBattleState, 'brains' | 'nextWarning'>,
  monster: RuntimeMonster, brain: Brain, tree: TreeBinding, host: BossAttackHost, task: BossAtomTask,
): EncounterFrame<KoboldRuntime> {
  const runtime: KoboldRuntime = {
    /** 以工作到期時刻計算後續排程。 */
    get at() { return frame.task.at; },
    /** 回傳本次工作所屬的首領。 */
    get source() { return frame.monster; },
    target: () => frame.host.target(),
    hasPendingFan: () => frame.tree.queue.some((item) =>
      item.handle === frame.task.handle && item.type === 'kobold' && item.job.kind === 'fanStart'),
    random: () => {
      const random = frame.tree.randomByHandle.get(frame.task.handle);
      releaseCastRandom(frame.tree, frame.task.handle);
      return random;
    },
    face: (point) => facePoint(frame.monster, point),
    pose: () => { frame.brain.animStart = frame.task.at; },
    travel: (point) => Object.assign(frame.monster, sweepDash(frame.host.bounds, frame.monster, clampToMap(frame.host.bounds, point))),
    dash: (from, to, durationMs) => {
      const at = frame.task.at;
      // 快速選招只登記工作。可被搶占的行為樹還需要記錄位移的施放來源。
      if (!frame.tree.compiled || frame.tree.running) frame.tree.motionHandle = frame.task.handle;
      frame.brain.motion = { from, to, start: at, end: at + durationMs, kind: 'dash' };
    },
    blades: (value) => showBlades(frame.brain, frame.task.handle, value),
    moveWarning: (id, point) => moveTreeWarning(frame.brain, frame.tree, id, point),
    warn: (warning) => warnTreeAtom(battle, frame.brain, frame.tree, frame.host,
      { ...warning, type: 'warn', at: frame.task.at, handle: frame.task.handle, skillKey: frame.task.skillKey }),
    enqueue: (at, job: KoboldJob) => enqueueBossAtom(frame.tree.queue,
      { type: 'kobold', at, handle: frame.task.handle, skillKey: frame.task.skillKey, job }),
    effect: (point, radius, impact) => emitBossImpact(frame.host, point, radius, impact),
    areaEffect: (area, style) => frame.host.emit({ type: 'boss_area_fx', area, style, terrainOverlay: true }),
    hit: (area, damage) => { hitTreeArea(frame.monster, frame.host, area, damage, frame.task.skillKey); },
    startFormation: (memberId, to) => {
      const member = memberId === frame.monster.id ? frame.monster : findEncounterUnit(frame.host.geffen, memberId);
      if (!member || member.dead) return false;
      const memberBrain = battle.brains.get(member);
      if (!memberBrain) return false;
      const at = frame.task.at;
      memberBrain.animStart = at;
      memberBrain.motion = { from: { x: member.x, y: member.y }, to, start: at, end: at + 320,
        kind: 'dash', source: frame.monster };
      return true;
    },
  };
  const frame = { monster, brain, tree, host, task, runtime };
  return frame;
}
