// @ts-expect-error Angular 規格型別只載入 Vitest，測試使用 Node 的 SHA-256。
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@entities/character';
import { decodeRunSnapshot, encodeRunSnapshot } from '@entities/run-session';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import { createBattleSimulator } from '../simulation/battle-simulator';
import type { BattleEvent, BattleInitConfig } from '../battle-state';
import { createRuntimeMonster, type RuntimeMonster } from '../spawning/wave-spawner';
import { BossAttackController } from './controller';
import { bossDirectorSnapshotSchema } from './boss-tree-snapshot';

const bounds = { width: 3000, height: 3000, spawnX: 1500, spawnY: 1500 };

type BossId = 'wanderer' | 'moonlight';
type Rules = boolean | 1 | 2;

/** 建立同種子的首領試煉，並讓測試控制守衛、時鐘及血量。 */
function trial(id: BossId, seed: number, rules: Rules, tower = false, block = false) {
  const boss = createRuntimeMonster({
    defId: id, id: 21, x: 1500, y: 1500, elapsedSec: 0, difficulty: DEFAULT_DIFFICULTY,
    stageTier: 1, gemExpMult: 1, elite: false,
  })!;
  const controller = new BossAttackController();
  controller.reset(seed, rules);
  let guardian: RuntimeMonster | undefined;
  let hp = 100_000;
  let step = 0;
  let player = { x: 1500, y: 1500 };
  let targetable = true;
  let events: (BattleEvent | unknown[])[] = [];
  const host = {
    get nowMs() { return step; },
    bounds: block ? { ...bounds, isWalkable: (x: number, y: number) =>
      x >= 0 && x < 3000 && y >= 0 && y < 3000 && !(x >= 1692 && x < 1780 && y >= 1430 && y < 1640) } : bounds,
    gcdMultiplier: tower ? 0.7 : 1,
    cadence: seed % 2 ? 1.25 : 1,
    allowSummons: !tower, allowFieldOnlyAttacks: !tower, endless: tower,
    target: () => targetable ? player : undefined,
    hurt: (damage: number, trueDamage?: boolean) => { hp -= damage; events.push(['hurt', damage, trueDamage, hp]); },
    emit: (event: BattleEvent) => { events.push(event); },
    spawn: (defId: string, x: number, y: number) => { events.push(['spawn', defId, x, y]); return true; },
    spawnBellGuardian: ({ x, y }: { x: number; y: number }) => {
      guardian = createRuntimeMonster({
        defId: 'cat_o_nine_tail', id: 22, x, y, elapsedSec: step / 1000,
        difficulty: DEFAULT_DIFFICULTY, stageTier: 1, gemExpMult: 1, elite: false,
      })!;
      events.push(['guardian', x, y]);
      return guardian;
    },
  };
  return {
    boss, controller,
    hp: () => hp,
    guardian: () => guardian,
    /** 推進一個固定模擬步並保留原有輸出順序。 */
    tick(ms: number, distance = 140, live = true): readonly [number, unknown[], readonly unknown[], unknown] {
      step = ms;
      player = { x: 1500 + distance, y: 1500 + Math.sin(ms / 4300) * 80 };
      targetable = live;
      events = [];
      const hold = controller.update(boss, host);
      return [ms, events, [hold, boss.x, boss.y, boss.facingX, boss.facingY, boss.bossPhase, hp],
        controller.view(boss, ms)];
    },
    /** 把已存的實體及首領狀態還原到新控制器。 */
    restore(
      ms: number, prior: { boss: RuntimeMonster; hp(): number; guardian(): RuntimeMonster | undefined; controller: BossAttackController },
    ) {
      Object.assign(boss, prior.boss);
      const before = prior.guardian();
      guardian = before ? { ...before } : undefined;
      hp = prior.hp();
      const { director, tree, bell } = JSON.parse(JSON.stringify({
        director: prior.controller.captureTreeDirector(ms), tree: prior.controller.captureTree(prior.boss),
        bell: prior.controller.snapshotBell(prior.boss, (candidate) => candidate === before ? 0 : -1),
      }));
      controller.restoreTreeDirector(bossDirectorSnapshotSchema.parse(director));
      controller.restoreTree(boss, tree, ms);
      controller.resumeBell(boss, bell, ms, [guardian], tower);
    },
  };
}

/** 對逐步輸出做欄位定序，保留陣列中的原始事件次序。 */
function ordered(_key: string, object: unknown): unknown {
  if (!object || typeof object !== 'object' || Array.isArray(object)) return object;
  return Object.fromEntries(Object.entries(object).sort(([a], [b]) => a < b ? -1 : a > b ? 1 : 0));
}

/** 輸出 SHA-256。遇到差異時以同一套序列化找出首個模擬步。 */
function digest(rows: readonly unknown[]): string {
  return createHash('sha256').update(rows.map((row) => JSON.stringify(row, ordered)).join('\n') + '\n').digest('hex');
}

/** 斷言整段雜湊，失敗時列出第一個不同的戰鬥步。 */
function compare(before: readonly unknown[], after: readonly unknown[], label: string): string {
  const expected = digest(before);
  const actual = digest(after);
  if (actual !== expected) {
    const i = before.findIndex((row, j) => JSON.stringify(row, ordered) !== JSON.stringify(after[j], ordered));
    expect(after[i], `${label} step=${i} earlier=${JSON.stringify(before[i - 1])}`).toEqual(before[i]);
  }
  expect(actual, label).toBe(expected);
  return actual;
}

describe('第 395 批首領相容與續玩', () => {
  for (const id of ['wanderer', 'moonlight'] as const) {
    it(`${id} 的 12 組種子、切階及事件 SHA-256 與舊控制器一致`, () => {
      const suite = [];
      const casts = new Set<string>();
      const bellEvents = new Set<string>();
      for (let seed = 1; seed <= 12; seed++) {
        const old = trial(id, seed, false, false, seed === 12);
        const migrated = trial(id, seed, 2, false, seed === 12);
        const before = [];
        const after = [];
        const slice = seed % 2 ? 40 : 1000 / 60;
        for (let tick = 0; tick <= Math.floor(97_000 / slice); tick++) {
          const ms = tick * slice;
          for (const run of [old, migrated]) {
            const ratio = id === 'wanderer' ? (ms < 12_000 ? 1 : 0.5) : (ms < 17_000 ? 1 : ms < 33_000 ? 0.66 : 0.33);
            run.boss.hp = run.boss.maxHp * ratio;
            const guardian = run.guardian();
            if (seed % 2 && guardian && ms > 35_000) guardian.dead = true;
            run.boss.statuses.stunMs = ms > 11_900 && ms < 12_500 ? 50 : 0;
          }
          const range = ms % 16_000 < 4000 ? 90 : ms % 16_000 < 11_000 ? 500 : 750;
          before.push(old.tick(ms, range, ms % 4300 < 4100));
          const record = migrated.tick(ms, range, ms % 4300 < 4100);
          after.push(record);
          for (const value of record[1] as (BattleEvent | unknown[])[]) {
            if (Array.isArray(value)) continue;
            if (value.type === 'boss_cast') casts.add(value.nameKey);
            if (value.type === 'announce') bellEvents.add(value.key);
          }
        }
        suite.push([seed, compare(before, after, id + '/' + seed)]);
      }
      expect(casts).toContain(id === 'wanderer' ? 'battle.announcement.wanderingSpirit' : 'battle.announcement.sealedBell');
      expect(casts.size).toBe(id === 'wanderer' ? 5 : 8);
      if (id === 'moonlight') {
        expect(bellEvents).toContain('battle.announcement.getUnderTheBell');
        expect(bellEvents).toContain('battle.announcement.theBellIsOpenGetUnderIt');
        expect(bellEvents).toContain('battle.announcement.tooLateTheBellStaysSealed');
      }
      console.info(`wave395 ${id} SHA-256 ${digest(suite)}`);
    }, 30_000);
  }

  it('邪骸浪人 50% 切階時保存兩波預警，接續後保留階段、冷卻和亂數', () => {
    const live = trial('wanderer', 395, 2);
    const savedAt = 12_775;
    for (let ms = 0; ms <= savedAt; ms += 25) {
      if (ms >= 12_000) live.boss.hp = live.boss.maxHp / 2;
      live.tick(ms, 200);
    }
    const saved = live.controller.captureTree(live.boss)!;
    expect(live.boss.bossPhase).toBe(1);
    expect(saved.queue.map(({ type }) => type)).toEqual(expect.arrayContaining(['warn', 'impact']));
    const resumed = trial('wanderer', 1235, 2);
    resumed.restore(savedAt, live);
    const before = [];
    const after = [];
    for (let ms = savedAt + 25; ms <= savedAt + 18_000; ms += 25) {
      before.push(live.tick(ms, 200));
      after.push(resumed.tick(ms, 200));
    }
    console.info(`wave395 wanderer resume SHA-256 ${compare(before, after, 'wanderer resume')}`);
  });

  for (const checkpoint of [20_800, 21_200, 22_500, 43_850]) {
    it(`月夜貓在 ${checkpoint} ms 中斷，封印守衛及鐘響事件仍一致`, () => {
      const live = trial('moonlight', 3, 2);
      for (let ms = 0; ms <= checkpoint; ms += 25) {
        if (ms === 500) live.boss.hp = live.boss.maxHp * 0.66;
        if (ms === 20_500) live.boss.hp = live.boss.maxHp * 0.33;
        const guardian = live.guardian();
        if (ms > 22_000 && guardian) guardian.dead = true;
        live.tick(ms);
      }
      expect(live.controller.view(live.boss, checkpoint)?.moonBell).toBeDefined();
      expect(live.boss.bossPhase).toBe(2);
      const resumed = trial('moonlight', 127, 2);
      resumed.restore(checkpoint, live);
      const before = [];
      const after = [];
      for (let ms = checkpoint + 25; ms <= 50_000; ms += 25) {
        for (const run of [live, resumed]) {
          const guardian = run.guardian();
          if (ms > 22_000 && guardian) guardian.dead = true;
        }
        before.push(live.tick(ms));
        after.push(resumed.tick(ms));
      }
      console.info(`wave395 moonlight resume ${checkpoint} SHA-256 ${compare(before, after, 'moonlight bell')}`);
    });
  }

  it('保護舊版與第 393 批快照版本。塔樓仍走舊劇本', () => {
    for (const id of ['wanderer', 'moonlight'] as const) {
      const old = trial(id, 395, false, true);
      const tower = trial(id, 395, 2, true);
      const v1 = trial(id, 395, 1);
      old.boss.hp = tower.boss.hp = old.boss.maxHp / 2;
      for (let ms = 0; ms <= 14_000; ms += 100) expect(tower.tick(ms)).toEqual(old.tick(ms));
      v1.tick(3000);
      expect(v1.controller.captureTree(v1.boss)).toBeUndefined();
      expect(tower.controller.captureTree(tower.boss)).toBeUndefined();
    }
  });
});

it('月夜貓的待落狐火、持續火區及待瞬移亂數都能經 JSON 恢復', () => {
  const covered = new Set<string>();
  for (let seed = 1; seed <= 8 && covered.size < 2; seed++) {
    const live = trial('moonlight', seed, 2);
    for (let ms = 0; ms <= 20_000; ms += 25) {
      live.tick(ms, 300);
      const snapshot = live.controller.captureTree(live.boss)!;
      const state = snapshot.zones?.length && snapshot.queue.some(({ type }) => type === 'emberAim')
        ? 'ember' : snapshot.randomByHandle?.length ? 'blink' : undefined;
      if (!state || covered.has(state)) continue;
      const resumed = trial('moonlight', seed + 200, 2);
      resumed.restore(ms, live);
      const before = [];
      const after = [];
      for (let next = ms + 25; next <= ms + 6000; next += 25) {
        before.push(live.tick(next, 380));
        after.push(resumed.tick(next, 380));
      }
      console.info(`wave395 ${state} resume SHA-256 ${compare(before, after, state)}`);
      covered.add(state);
      break;
    }
  }
  expect(covered).toEqual(new Set(['blink', 'ember']));
});

it('正式 RunSnapshotV1 保存封印鐘等待的守衛，版本 1 局仍使用原控制器', () => {
  const character = createCharacter({
    name: '封印鐘驗收', job: 'mage', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
  }, { id: 'wave-395', createdAt: 1, characters: [] });
  const config: BattleInitConfig = {
    character, stash: normalizeAccountStash(), stageId: 'prontera', difficulty: DEFAULT_DIFFICULTY,
    mapBounds: bounds, isStory: true, seed: 395,
  };
  const sim = createBattleSimulator();
  sim.init(config);
  expect(sim.spawnTestMonster({ defId: 'moonlight', tier: 'mvp', x: 2100, y: 1500, hp: 100_000 })).not.toBeNull();
  const initial = sim.toSnapshot(0);
  const bosses = initial.bosses.map((boss) => ({ ...boss, hp: 33_000 }));
  sim.fromSnapshot({ ...initial, bosses }, config);
  const step = 1000 / 60;
  const input = { moveX: 0, moveY: 0 };
  let sealed = false;
  for (let frame = 0; frame < 700; frame++) {
    const state = sim.step(step, input);
    const bell = state.monsters.find(({ defId }) => defId === 'moonlight')?.moonBell;
    if (bell && !bell.sealed && !bell.tolled) sim.moveStoryPlayer(bell.x, bell.y);
    sim.drainEvents();
    if (bell?.sealed) {
      sealed = true;
      break;
    }
  }
  expect(sealed).toBe(true);
  const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(0)))!;
  expect(saved.bossTreeRules).toBe(13);
  expect(saved.bosses[0]?.['moonBell']).toMatchObject({ sealed: true });
  expect(saved.bosses[0]?.['bossTree']).toBeDefined();
  const resumed = createBattleSimulator();
  resumed.fromSnapshot(saved, config);
  resumed.drainEvents();
  const before = [];
  const after = [];
  for (let i = 0; i < 85; i++) {
    sim.step(step, input);
    resumed.step(step, input);
    before.push(sim.drainEvents());
    after.push(resumed.drainEvents());
  }
  expect(before.flat().some((event) => event.type === 'boss_announce' && event.defId === 'cat_o_nine_tail')).toBe(true);
  compare(before, after, '正式封印鐘續玩');

  const firstVersion = createBattleSimulator();
  firstVersion.fromSnapshot({ ...initial, bosses, bossTreeRules: 1 }, config);
  firstVersion.step(step, input);
  const old = firstVersion.toSnapshot(0);
  expect(old.bossTreeRules).toBe(1);
  expect(old.bosses[0]?.['bossTree']).toBeUndefined();
});

it('在首領倒下時移除切階預警與待生成的封印守衛', () => {
  for (const id of ['wanderer', 'moonlight'] as const) {
    const old = trial(id, 395, false);
    const migrated = trial(id, 395, 2);
    const killAt = id === 'moonlight' ? 9000 : 0;
    for (const run of [old, migrated]) {
      run.boss.hp = run.boss.maxHp * 0.3;
      for (let ms = 0; ms <= killAt; ms += 100) run.tick(ms);
    }
    if (id === 'moonlight') {
      expect(migrated.controller.snapshotBell(migrated.boss, () => -1)).toMatchObject({
        sealed: true, guardianX: expect.any(Number),
      });
    } else {
      expect(migrated.controller.view(migrated.boss, killAt)?.bossTelegraphs?.length).toBeGreaterThan(0);
    }
    for (const run of [old, migrated]) {
      run.boss.dead = true;
      run.controller.cancel(run.boss);
    }
    for (let ms = killAt + 100; ms <= killAt + 25_000; ms += 100) {
      const frame = migrated.tick(ms);
      expect(frame).toEqual(old.tick(ms));
      expect(frame[1]).toEqual([]);
    }
    expect(migrated.controller.captureTree(migrated.boss)).toBeUndefined();
    expect(migrated.guardian()).toBeUndefined();
  }
});
