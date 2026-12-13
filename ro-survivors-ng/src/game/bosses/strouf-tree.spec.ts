// @ts-expect-error 核心規格型別未載入 Node.js，測試使用 Node 的 SHA-256。
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';

import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { bossTreeDefinition } from '../monsters/boss-trees.catalog';
import { decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session/snapshot-codec';
import { createBattleSimulator } from '../runtime/battle-simulator';
import type { BattleEvent } from '../events/battle-event';
import type { BattleInitConfig } from '../runtime/battle-init';
import type { BattleSimulator } from '../runtime/simulator';
import { createRuntimeMonster } from '../spawning/wave-spawner';
import { BossAttackController } from './controller';
import { bossDirectorSnapshotSchema, bossTreeSnapshotSchema } from './boss-tree-snapshot';

const bounds = { width: 3000, height: 3000, spawnX: 1500, spawnY: 1500 };

/** 建立同一首領的控制器 A/B 場景，保留模擬步中的事件及預警。 */
function fight(seed: number, allowSummons = true, cadence = 1) {
  const monster = createRuntimeMonster({ defId: 'strouf', id: 11, x: 1500, y: 1500, elapsedSec: 0,
    difficulty: DEFAULT_DIFFICULTY, stageTier: 1, gemExpMult: 1, elite: false })!;
  const controller = new BossAttackController();
  controller.reset(seed);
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

it('切斷落雷施放，已顯示預警和未投放落雷同時停止', () => {
  let checked = false;
  for (let seed = 1; seed <= 16 && !checked; seed++) {
    const migrated = fight(seed, false);
    for (let now = 0; now <= 12_000; now += 25) {
      migrated.tick(now, 500);
      const state = migrated.controller.captureTree(migrated.monster);
      if (!state?.queue.some((task) => task.type === 'aim') || !state.queue.some((task) => task.type === 'impact')) continue;
      const hp = migrated.hp();
      migrated.monster.dead = true;
      migrated.controller.cancel(migrated.monster);
      for (let later = now + 25; later < now + 3000; later += 25) {
        const frame = migrated.tick(later, 500);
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
  const original = fight(1);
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
  const resumed = fight(999);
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
});

it('海神有行為樹，未登記的怪物維持一般行為', () => {
  expect(bossTreeDefinition('strouf')?.attacks.map((a) => a.id)).toEqual(['tail', 'lightning', 'surf', 'school']);
  expect(bossTreeDefinition('t3_totem')).toBeUndefined();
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

it('正式 RunSnapshotV1 往返保留海神預警與命中', () => {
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
  expect(saved.bossTreeRules).toBe(16);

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
});
