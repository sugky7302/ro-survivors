import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { JobId } from '../jobs/job.constants';
import type { BattleEvent } from '../events/battle-event';
import { DefaultBattleSimulator } from '../runtime/battle-simulator';
import { fireDeityLine } from './skill-deity-effects';
import type { SkillExecutionHost, SkillTargetRef } from './skill-execution-host';
import { createRuntimeSkillSlot, executeActiveSkill } from './skill-executor';

const STEP_MS = 1000 / 60;
const ORIGIN = 1200;

/** 保留兩種宿主都能產生的施放與呈現事件。 */
type SkillEventTrace =
  | Pick<Extract<BattleEvent, { type: 'damage' }>, 'type' | 'x' | 'y' | 'skillId' |
      'numberSeries' | 'numberTargetId' | 'numberFinishedAtMs'>
  | Extract<BattleEvent, { type: 'fx' | 'boss_area_fx' | 'skill_cast' | 'damage_number_echo' }>;

/** 取出兩個 Host 可觀察的施放事件。傷害值與受擊音效由正式傷害管道決定。 */
function readSkillEvents(events: readonly BattleEvent[]): SkillEventTrace[] {
  return events.flatMap<SkillEventTrace>((event) => {
    switch (event.type) {
      case 'damage': {
        const { type, x, y, skillId, numberSeries, numberTargetId, numberFinishedAtMs } = event;
        return [{ type, x, y, skillId, numberSeries, numberTargetId, numberFinishedAtMs }];
      }
      case 'fx':
      case 'boss_area_fx':
      case 'skill_cast':
      case 'damage_number_echo':
        return [event];
      default:
        return [];
    }
  });
}

/** 建立不依賴模擬器的固定目標 Host。傷害命令只記錄命中與群組。 */
function createRecordingHost(
  {
    playerX, playerY, playerHp, playerMaxHp, aimX, aimY, facingX, facingY, stats, derived, buffs,
    easyMode, deadTargetMultiHitRules,
  }: Pick<SkillExecutionHost, 'playerX' | 'playerY' | 'playerHp' | 'playerMaxHp' | 'aimX' | 'aimY' |
    'facingX' | 'facingY' | 'stats' | 'derived' | 'buffs' | 'easyMode' | 'deadTargetMultiHitRules'>,
  target: SkillTargetRef,
  killOnHit: boolean,
) {
  const timeline: BattleEvent[] = [];
  let scheduled: { due: number; action: () => void }[] = [];
  let now = 0;
  let dead = false;
  const liveTargets = () => dead ? [] : [target];
  const host: SkillExecutionHost = {
    playerX, playerY, playerHp, playerMaxHp, aimX, aimY, facingX, facingY, stats, derived, buffs,
    easyMode, deadTargetMultiHitRules,
    elapsedMs: now,
    rng: () => 0.5,
    findNearestEnemy: () => dead ? null : target,
    findEnemyById: (id) => id === target.id && !dead ? target : null,
    trackEnemy: (id) => id === target.id ? () => ({ ...target, dead }) : undefined,
    findNearestEnemies: liveTargets,
    findRandomEnemies: liveTargets,
    findEnemiesInRadius: liveTargets,
    dealDirectDamage: ({ skillId, rawDamage, numberSeries }) => {
      dead = killOnHit;
      timeline.push({
        type: 'damage', x: target.x, y: target.y, skillId, amount: rawDamage, crit: false, isPlayerTarget: false,
        numberSeries, numberTargetId: target.id, numberFinishedAtMs: dead ? now : undefined,
      });
    },
    echoDamageNumber: (series, targetId) => timeline.push({ type: 'damage_number_echo', series, targetId }),
    emitSkillCast: (skillId, dirX, dirY, isCast) => timeline.push({
      type: 'skill_cast', skillId, x: playerX, y: playerY, dirX, dirY,
      castAction: isCast ? 'cast' : 'attack',
    }),
    emitFx: (x, y, radius, fx, durationMs, aim) => timeline.push({
      type: 'fx', x, y, radius, fx, durationMs, ...(aim && { targetX: aim.x, targetY: aim.y }),
    }),
    emitAreaFx: (area, style) => timeline.push({ type: 'boss_area_fx', area, style }),
    emitSfx: (sound, volume, limit) => timeline.push({ type: 'sfx', sound, volume, limit }),
    scheduleAction: (delay, action) => scheduled.push({ due: now + delay, action }),
    spawnProjectile: rejectUnexpectedCommand,
    spawnZone: rejectUnexpectedCommand,
    applyBuff: rejectUnexpectedCommand,
    healPlayer: rejectUnexpectedCommand,
    grantShield: rejectUnexpectedCommand,
  };
  return {
    host,
    drainEvents: () => timeline.splice(0),
    step: (dt: number) => {
      now += dt;
      const due = scheduled.filter((entry) => entry.due <= now + 1e-6);
      scheduled = scheduled.filter((entry) => entry.due > now + 1e-6);
      for (const entry of due) entry.action();
    },
  };
}

/** 從正式局取得同一份角色數值與固定目標，等待測試施放。 */
function startBattle(killOnHit: boolean) {
  const sim = new DefaultBattleSimulator();
  sim.init({
    character: createCharacter({
      name: 'Host', job: JobId.Archer, slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
    }, { id: 'skill-host', createdAt: 1, characters: [] }),
    stash: normalizeAccountStash({}), stageId: 'prontera', difficulty: DEFAULT_DIFFICULTY, isStory: true,
    mapBounds: { width: 2400, height: 2400, spawnX: ORIGIN, spawnY: ORIGIN },
    rng: () => 0.5,
  });
  sim['skills'].length = 0;
  const targetId = sim.spawnTestMonster({
    defId: 'poring', x: ORIGIN + 60, y: ORIGIN, hp: killOnHit ? 1 : 100_000, statuses: { stunMs: 20_000 },
  })!;
  sim.drainEvents();
  const host = sim.buildSkillHost(sim.getBuffSnapshot());
  return { sim, host, target: host.findEnemyById!(targetId)! };
}

/** 此固定場景不允許執行測試替身未提供的命令。 */
function rejectUnexpectedCommand(): never {
  throw new Error('此技能不應執行未接線的命令');
}

describe('技能 Host 與正式局的事件對照', () => {
  it.each([false, true])('二連矢保留出手、逐發及傷害群組的時序（首擊擊殺 %s）', (killOnHit) => {
    const { sim, host, target } = startBattle(killOnHit);
    const recording = createRecordingHost(host, target, killOnHit);
    const cast = (source: SkillExecutionHost) => executeActiveSkill(
      createRuntimeSkillSlot('double_strafe', false), source,
    );
    expect(cast(host)).toBe(true);
    expect(cast(recording.host)).toBe(true);
    const events: SkillEventTrace[] = [];
    for (let frame = 0; frame <= 18; frame++) {
      const actual = readSkillEvents(sim.drainEvents());
      expect(readSkillEvents(recording.drainEvents())).toEqual(actual);
      events.push(...actual);
      sim.step(STEP_MS, { moveX: 0, moveY: 0 });
      recording.step(STEP_MS);
    }

    const damage = events.filter((event) => event.type === 'damage');
    const echoes = events.filter((event) => event.type === 'damage_number_echo');
    expect(damage).toHaveLength(killOnHit ? 1 : 2);
    expect(echoes).toHaveLength(killOnHit ? 1 : 0);
    expect(damage[0]?.numberSeries).toEqual({ endsAtMs: 180, echoesOnDeadTarget: true });
    expect(killOnHit ? echoes[0]?.series : damage[1]?.numberSeries).toBe(damage[0]?.numberSeries);
  });

  it('把後退迴避的地面形狀與效果轉為同一筆渲染事件', () => {
    const { sim, host, target } = startBattle(false);
    const recording = createRecordingHost(host, target, false);
    for (const source of [host, recording.host]) {
      fireDeityLine(source, {
        x: ORIGIN, y: ORIGIN, rawDamage: 10, skillId: 'back_slide', element: 'neutral',
      }, { x: 1, y: 0 }, 120, 'Retreat');
    }
    const events = readSkillEvents(sim.drainEvents());
    expect(readSkillEvents(recording.drainEvents())).toEqual(events);
    expect(events.at(-1)).toEqual({
      type: 'boss_area_fx', style: 'arrows',
      area: { kind: 'line', x: ORIGIN, y: ORIGIN, angle: 0, radius: 120, width: 34 },
    });
  });
});
