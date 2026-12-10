// @ts-expect-error Angular 規格型別只載入 Vitest，測試使用 Node 的 SHA-256。
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import { bossTreeDefinition } from '@entities/monster';
import { decodeRunSnapshot, encodeRunSnapshot } from '@entities/run-session';
import { createBattleSimulator } from '../simulation/battle-simulator';
import type { BattleEvent, BattleInitConfig, BattleSimulator } from '../battle-state';
import { createRuntimeMonster } from '../spawning/wave-spawner';
import { BossAttackController } from './controller';
import { bossDirectorSnapshotSchema, bossTreeSnapshotSchema } from './boss-tree-snapshot';

const bounds = { width: 3000, height: 3000, spawnX: 1500, spawnY: 1500 };

/** 建立同一首領的控制器 A/B 場景，保留模擬步中的事件及預警。 */
function fight(seed: number, tree: boolean, allowSummons = true, cadence = 1) {
  const monster = createRuntimeMonster({ defId: 'strouf', id: 11, x: 1500, y: 1500, elapsedSec: 0,
    difficulty: DEFAULT_DIFFICULTY, stageTier: 1, gemExpMult: 1, elite: false })!;
  const controller = new BossAttackController();
  controller.reset(seed, tree);
  let player = { x: 1520, y: 1500 };
  let valid = true;
  let nowMs = 0;
  let hp = 100_000;
  let events: unknown[] = [];
  const host = {
    get nowMs() { return nowMs; },
    bounds,
    gcdMultiplier: 1,
    cadence,
    allowSummons,
    endless: false,
    target: () => valid ? player : undefined,
    hurt: (damage: number) => { hp -= damage; events.push(['hurt', damage, hp]); },
    emit: (event: BattleEvent) => { events.push(event); },
    spawn: (id: string, x: number, y: number) => { events.push(['spawn', id, x, y]); return true; },
    spawnBellGuardian: () => undefined,
  };
  return {
    monster,
    controller,
    tick(ms: number, distance = 20, target = true) {
      player = { x: 1500 + distance, y: 1500 + Math.sin(ms / 2700) * 28 };
      nowMs = ms;
      valid = target;
      events = [];
      const hold = controller.update(monster, host);
      return [ms, hold, monster.facingX, monster.facingY, events, controller.view(monster, ms)?.bossTelegraphs ?? []] as const;
    },
    /** 模擬正式存檔保留的首領生命值及朝向。 */
    copyLife(source: { hp(): number; monster: typeof monster }) {
      hp = source.hp();
      Object.assign(monster, source.monster);
    },
    hp: () => hp,
  };
}

/** 使用固定欄位順序及原事件順序雜湊。 */
function digest(rows: readonly unknown[]): string {
  return createHash('sha256').update(rows.map((row) => JSON.stringify(row)).join('\n') + '\n').digest('hex');
}

it('海神 12 組同種子事件 SHA-256 與舊控制器一致', () => {
  const suite = [];
  for (let seed = 1; seed <= 12; seed++) {
    const old = fight(seed, false, seed % 2 === 0, seed % 3 === 0 ? 1.2 : 1);
    const migrated = fight(seed, true, seed % 2 === 0, seed % 3 === 0 ? 1.2 : 1);
    const before: ReturnType<ReturnType<typeof fight>['tick']>[] = [];
    const after: ReturnType<ReturnType<typeof fight>['tick']>[] = [];
    const seen = new Set<string>();
    for (let now = 0; now <= 48_000; now += 25) {
      const distance = now % 7000 < 3800 ? 80 : now % 7000 < 6100 ? 540 : 710;
      if (now === 10_000) old.monster.statuses.stunMs = migrated.monster.statuses.stunMs = 50;
      if (now === 10_050) old.monster.statuses.stunMs = migrated.monster.statuses.stunMs = 0;
      before.push(old.tick(now, distance, now % 3300 < 2900));
      const frame = migrated.tick(now, distance, now % 3300 < 2900);
      after.push(frame);
      for (const event of frame[4] as BattleEvent[]) if (event.type === 'boss_cast') seen.add(event.nameKey);
    }
    const expected = digest(before);
    const actual = digest(after);
    if (expected !== actual) {
      const i = before.findIndex((frame, index) => JSON.stringify(frame) !== JSON.stringify(after[index]));
      expect(after[i], `seed=${seed} tick=${i}`).toEqual(before[i]);
    }
    expect(actual, `seed=${seed}`).toBe(expected);
    expect(seen.size).toBeGreaterThan(1);
    suite.push([seed, actual]);
  }
  console.info('wave393 海神 SHA-256', digest(suite));
});

it('切斷落雷施放，已顯示預警和未投放落雷同時停止', () => {
  let checked = false;
  for (let seed = 1; seed <= 16 && !checked; seed++) {
    const old = fight(seed, false, false);
    const migrated = fight(seed, true, false);
    for (let now = 0; now <= 12_000; now += 25) {
      const before = old.tick(now, 500);
      const after = migrated.tick(now, 500);
      expect(after).toEqual(before);
      const state = migrated.controller.captureTree(migrated.monster);
      if (!state?.queue.some((task) => task.type === 'aim') || !state.queue.some((task) => task.type === 'impact')) continue;
      const hp = migrated.hp();
      for (const run of [old, migrated]) {
        run.monster.dead = true;
        run.controller.cancel(run.monster);
      }
      for (let later = now + 25; later < now + 3000; later += 25) {
        const frame = migrated.tick(later, 500);
        expect(frame).toEqual(old.tick(later, 500));
        expect(frame[4]).toEqual([]);
        expect(frame[5]).toEqual([]);
      }
      expect(migrated.hp()).toBe(hp);
      checked = true;
      break;
    }
  }
  expect(checked).toBe(true);
});

it('JSON 往返後接續落雷，同步還原預警、冷卻、亂數與日後的事件', () => {
  const original = fight(1, true);
  let at = 0;
  for (; at < 18_000; at += 25) {
    original.tick(at, 500);
    const state = original.controller.captureTree(original.monster);
    if (state?.queue.some((task) => task.type === 'aim') && state.queue.some((task) => task.type === 'impact')) break;
  }
  expect(at).toBeLessThan(18_000);
  const saved = JSON.parse(JSON.stringify({
    director: original.controller.captureTreeDirector(at), strouf: original.controller.captureTree(original.monster),
  }));
  const resumed = fight(999, true);
  resumed.copyLife(original);
  resumed.controller.restoreTreeDirector(bossDirectorSnapshotSchema.parse(saved.director));
  resumed.controller.restoreTree(resumed.monster, saved.strouf, at);
  expect(resumed.controller.view(resumed.monster, at)).toEqual(original.controller.view(original.monster, at));
  const before: ReturnType<ReturnType<typeof fight>['tick']>[] = [];
  const after: ReturnType<ReturnType<typeof fight>['tick']>[] = [];
  for (let now = at + 25; now <= at + 24_000; now += 25) {
    before.push(original.tick(now, now % 3000 < 1200 ? 500 : 40));
    after.push(resumed.tick(now, now % 3000 < 1200 ? 500 : 40));
  }
  const i = before.findIndex((frame, index) => JSON.stringify(frame) !== JSON.stringify(after[index]));
  expect(i === -1 ? undefined : after[i], `tick=${i}, ${JSON.stringify(before[i])}`).toEqual(i === -1 ? undefined : before[i]);
  expect(digest(after)).toBe(digest(before));
  console.info('wave393 續玩 SHA-256', digest(after));
});

it('JSON 仍登記海神，未登記的首領沿用既有控制器', () => {
  expect(bossTreeDefinition('strouf')?.attacks.map((a) => a.id)).toEqual(['tail', 'lightning', 'surf', 'school']);
  expect(bossTreeDefinition('ghostring')).toBeUndefined();
  const old = fight(1, false);
  old.tick(3000);
  expect(old.controller.captureTree(old.monster)).toBeUndefined();
});

/** 設定無自然出怪的測試場景，讓正式續玩入口能在落雷期間截取狀態。 */
function seaGodRun(): { sim: BattleSimulator; config: BattleInitConfig } {
  const character = createCharacter({
    name: '海神驗收', job: 'mage', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
  }, { id: 'wave-393', createdAt: 1, characters: [] });
  const config: BattleInitConfig = {
    character, stash: normalizeAccountStash(), stageId: 'prontera', difficulty: DEFAULT_DIFFICULTY,
    mapBounds: bounds, isStory: true, seed: 1,
  };
  const sim = createBattleSimulator();
  sim.init(config);
  expect(sim.spawnTestMonster({ defId: 'strouf', tier: 'mvp', x: 2060, y: 1500, hp: 100_000 })).not.toBeNull();
  return { sim, config };
}

it('正式 RunSnapshotV1 往返保留海神預警與命中。舊快照和塔樓使用舊控制器', () => {
  const { sim, config } = seaGodRun();
  const step = 1000 / 60;
  const idle = { moveX: 0, moveY: 0 };
  let saved = sim.toSnapshot(0);
  for (let i = 0; i < 800; i++) {
    sim.step(step, idle);
    sim.drainEvents();
    saved = sim.toSnapshot(0);
    const tree = bossTreeSnapshotSchema.safeParse(saved.bosses.find((boss) => boss['id'] === 'strouf')?.['bossTree']);
    if (tree.success && tree.data.queue.some(({ type }) => type === 'impact')) break;
  }
  const tree = bossTreeSnapshotSchema.parse(saved.bosses.find((boss) => boss['id'] === 'strouf')?.['bossTree']);
  expect(tree.queue.map(({ type }) => type)).toContain('impact');
  expect(saved.bossTreeRules).toBe(14);

  const decoded = decodeRunSnapshot(encodeRunSnapshot(saved))!;
  const resumed = createBattleSimulator();
  resumed.fromSnapshot(decoded, config);
  resumed.drainEvents();
  const originalEvents = [];
  const resumedEvents = [];
  for (let i = 0; i < 88; i++) {
    sim.step(step, idle);
    resumed.step(step, idle);
    originalEvents.push(sim.drainEvents());
    resumedEvents.push(resumed.drainEvents());
  }
  expect(resumedEvents).toEqual(originalEvents);
  expect(digest(resumedEvents)).toBe(digest(originalEvents));

  const legacy = createBattleSimulator();
  legacy.fromSnapshot({ ...decoded, bossTreeRules: undefined, bossTreeState: undefined }, config);
  expect(legacy.toSnapshot(0).bossTreeRules).toBeUndefined();
  expect(legacy.toSnapshot(0).bosses.some((boss) => boss['bossTree'] !== undefined)).toBe(false);
  legacy.init({ ...config, stageId: 'endless' });
  expect(legacy.toSnapshot(0).bossTreeRules).toBeUndefined();
});
