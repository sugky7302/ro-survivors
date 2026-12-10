// @ts-expect-error Angular 規格型別只載入 Vitest。Node.js 提供 SHA-256。
import { createHash } from 'node:crypto';
import { expect, it } from 'vitest';

import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import type { BattleEvent } from '../battle-state';
import { createRuntimeMonster, type RuntimeMonster } from '../spawning/wave-spawner';
import { bossDirectorSnapshotSchema, type BossTreeSnapshot } from './boss-tree-snapshot';
import type { Point } from './cast';
import { BossAttackController } from './controller';

const rules = 11;
const entries = {
  dragon_fly: { attacks: 4, saves: ['dash'] },
  gef_dragon_fly: { attacks: 6, saves: ['dash', 'diveTrack', 'diveLock', 'push'] },
  gef_argiope: { attacks: 5, saves: ['venom', 'sac', 'poison', 'web', 'rain'] },
  t3_caster: { attacks: 3, saves: ['shamanDraw', 'trueDamage'] },
} as const;

/** 本批遷移的首領與第三階施法者。 */
type BossId = keyof typeof entries;
/** 可由同一組驗收資料比較的歷史版本。 */
type Rule = false | 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 11;

/** 建立有牆或無牆的戰場。測試保留可攻擊的蛋囊、推移及減速輸出。 */
function run(id: BossId, seed: number, version: Rule, walls = false, tower = false, tier3 = true, fieldOnly = true) {
  const boss = createRuntimeMonster({
    id: 1, defId: id, x: 1600, y: 1600, elapsedSec: 0, difficulty: DEFAULT_DIFFICULTY,
    stageTier: 3, gemExpMult: 1, elite: id === 't3_caster', isT3Unit: id === 't3_caster',
  })!;
  const controller = new BossAttackController();
  controller.reset(seed, version);
  let nowMs = 0;
  let target: Point | undefined;
  let output: (BattleEvent | unknown[])[] = [];
  let entities: RuntimeMonster[] = [boss];
  let nextId = 2;
  let removedEgg = false;
  let slowUntil = 0;
  const host = {
    get nowMs() { return nowMs; },
    bounds: { width: 3800, height: 3800, spawnX: 1600, spawnY: 1600,
      isWalkable: walls ? (x: number, y: number) => x < 1760 || x > 1840 || Math.abs(y - 1600) > 130 : undefined },
    cadence: 1, gcdMultiplier: 1, allowSummons: !tower, endless: tower, allowFieldOnlyAttacks: fieldOnly && !tower,
    target: () => target,
    emit: (event: BattleEvent) => { output.push(event); },
    hurt: (amount: number, pure?: boolean, _source?: RuntimeMonster, skill?: string) => {
      output.push(['hurt', amount, pure, skill]);
    },
    pullPlayer: (point: Point) => { target = point; output.push(['pull', point]); },
    spawn: (defId: string, x: number, y: number) => { output.push(['summon', defId, x, y]); return true; },
    spawnBellGuardian: () => undefined,
    geffen: {
      tier3, maxPlayerHp: 74_321,
      get enemies() { return entities; },
      enemyById: (entityId: number) => entities.find(({ id }) => id === entityId),
      spawnMinion: (defId: string, point: Point) => {
        const minion = createRuntimeMonster({ ...point, defId, id: nextId++, elapsedSec: nowMs / 1000,
          difficulty: DEFAULT_DIFFICULTY, stageTier: 3, gemExpMult: 1, elite: false });
        if (minion) entities.push(minion);
        output.push(['spawn', defId, point]);
        return minion ?? undefined;
      },
      despawnMinion: (unit: { dead: boolean }) => { unit.dead = true; output.push(['despawn']); },
      forcePlayer: (point: Point) => { target = point; },
      slowPlayer: (_factor: number, durationMs = 400) => { slowUntil = nowMs + durationMs; },
    },
  };

  return {
    boss, controller,
    /** 固定步長更新目標、血量、招式與場地輸出。 */
    step(at: number) {
      nowMs = at;
      const offset = at % 8300;
      const distance = offset < 5000 ? 85 : offset < 7300 ? 425 : 680;
      target = { x: 1600 + distance, y: 1600 + Math.sin(at / 712) * 67 };
      boss.hp = boss.maxHp * (at < 14000 ? 0.99 : at < 27000 ? 0.70 : at < 39000 ? 0.42 : 0.19);
      output = [];
      if (!removedEgg && seed % 2 === 0 && at > 12_000) {
        const egg = entities.find(({ defId, dead }) => defId === 'argiope_egg' && !dead);
        if (egg) { egg.dead = true; removedEgg = true; }
      }
      const hold = controller.update(boss, host);
      return [output, [hold, boss.x, boss.y, boss.facingX, boss.facingY], controller.view(boss, at),
        entities.slice(1).map((m) => [m.id, m.defId, m.x, m.y, m.hp, m.dead]), Math.max(0, slowUntil - at)] as const;
    },
    /** 複製實體 ID 和已保存的首領排程。 */
    resume(at: number, original: { boss: RuntimeMonster; controller: BossAttackController;
      units(): { entities: RuntimeMonster[]; nextId: number; removedEgg: boolean; slowUntil: number } }) {
      Object.assign(boss, original.boss);
      const state = original.units();
      entities = [boss, ...state.entities.map((enemy) => ({ ...enemy }))];
      nextId = state.nextId;
      removedEgg = state.removedEgg;
      slowUntil = state.slowUntil;
      const save = JSON.parse(JSON.stringify({
        director: original.controller.captureTreeDirector(at), boss: original.controller.captureTree(original.boss),
      }));
      controller.restoreTreeDirector(bossDirectorSnapshotSchema.parse(save.director));
      controller.restoreTree(boss, save.boss, at);
    },
    /** 取得關卡存檔會一併保存的怪物識別碼。 */
    units() { return { entities: entities.slice(1), nextId, removedEgg, slowUntil }; },
  };
}

/** 比較事件欄位值及先後順序。 */
function serialize(value: unknown): string {
  return JSON.stringify(value, (_key, entry: unknown) =>
    entry && typeof entry === 'object' && !Array.isArray(entry) ? Object.fromEntries(Object.entries(entry).sort()) : entry);
}

/** 保留每個取樣時刻的精確比對及完整摘要。 */
function compare(old: ReturnType<typeof run>, next: ReturnType<typeof run>, start: number, finish: number, dt: number): string {
  const base = createHash('sha256');
  const actual = createHash('sha256');
  for (let i = start; i <= finish; i++) {
    const expected = serialize(old.step(i * dt));
    const received = serialize(next.step(i * dt));
    if (received !== expected) expect(JSON.parse(received), `t=${i * dt}`).toEqual(JSON.parse(expected));
    base.update(expected).update('\n');
    actual.update(received).update('\n');
  }
  const hash = base.digest('hex');
  expect(actual.digest('hex')).toBe(hash);
  return hash;
}

/** 確認存檔包含本次要驗證的進行中招式。 */
function checkpoint(state: BossTreeSnapshot, point: string, at: number): boolean {
  switch (point) {
    case 'dash': return state.motion?.kind === 'dash' && at > state.motion.start;
    case 'diveTrack':
    case 'diveLock':
      return state.queue.some((work) => work.type === 'field' && work.job.kind === 'diveTick' &&
        (point === 'diveTrack' ? work.job.elapsed < 1900 : work.job.elapsed >= 1900));
    case 'push': return state.queue.some((work) => work.type === 'field' && work.job.kind === 'push');
    case 'venom': return state.venom !== undefined && state.venom.until > at;
    case 'sac': return state.queue.some((work) => work.type === 'impact' && work.fieldCue?.kind === 'sac');
    case 'poison':
    case 'web': return state.zones?.some((zone) => zone.style === point) ?? false;
    case 'rain': return state.queue.some((work) => work.type === 'impact' && work.trueDamage === 0.3);
    case 'shamanDraw': return state.queue.some((work) => work.type === 'field' && work.job.kind === 'shamanDraw');
    case 'trueDamage': return state.trueDamageReadyAt !== undefined && state.trueDamageReadyAt > at;
    default: return false;
  }
}

for (const id of Object.keys(entries) as BossId[]) {
  it(`${id} 八組同種子事件、位移、預警與傷害一致`, () => {
    const casts = new Set<string>();
    const aggregate = createHash('sha256');
    for (let seed = 1; seed <= 8; seed++) {
      const legacy = run(id, seed, false, seed % 2 === 0);
      const current = run(id, seed, rules, seed % 2 === 0);
      const step = current.step;
      current.step = (at) => {
        const frame = step(at);
        for (const event of frame[0]) if (!Array.isArray(event) && event.type === 'boss_cast') casts.add(event.nameKey);
        return frame;
      };
      const dt = seed % 2 ? 25 : 1000 / 60;
      aggregate.update(compare(legacy, current, 0, Math.floor(62_000 / dt), dt));
    }
    expect(casts.size).toBe(entries[id].attacks);
    console.info(`wave396e ${id} SHA-256 ${aggregate.digest('hex')}`);
  }, 30_000);

  it(`${id} 讀檔接回進行中的招式，死亡後取消未完成的傷害`, () => {
    const pending = new Set<string>(entries[id].saves);
    for (let seed = 1; seed <= 15 && pending.size; seed++) {
      const source = run(id, seed, rules, seed % 2 === 0);
      for (let i = 0; i <= 2300 && pending.size; i++) {
        const at = i * 25;
        source.step(at);
        const state = source.controller.captureTree(source.boss);
        if (!state) continue;
        const point = [...pending].find((entry) => checkpoint(state, entry, at));
        if (!point) continue;
        pending.delete(point);
        const copy = run(id, seed, rules, seed % 2 === 0);
        copy.resume(at, source);
        expect(copy.controller.view(copy.boss, at)).toEqual(source.controller.view(source.boss, at));
        const canceled = run(id, seed, rules, seed % 2 === 0);
        canceled.resume(at, source);
        canceled.boss.dead = true;
        expect(canceled.step(at + 25)[0]).toEqual([]);
        expect(canceled.controller.captureTree(canceled.boss)).toBeUndefined();
        console.info(`wave396e ${id} ${point} resume SHA-256 ${compare(source, copy, i + 1, i + 400, 25)}`);
        i += 400;
      }
    }
    expect([...pending]).toEqual([]);
  }, 30_000);
}

it('版本 11 啟用四個登記。一般吉芬與塔樓各自保留招式過濾', () => {
  for (const id of Object.keys(entries) as BossId[]) {
    for (const version of [false, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, rules] as const) {
      const battle = run(id, 396, version);
      battle.step(3000);
      expect(Boolean(battle.controller.captureTree(battle.boss))).toBe(version === rules);
    }
    const tower = run(id, 396, rules, false, true);
    tower.step(3000);
    expect(tower.controller.captureTree(tower.boss)).toBeUndefined();
  }
  const standard = run('gef_argiope', 396, rules, false, false, false);
  standard.step(3000);
  expect(standard.controller.captureTree(standard.boss)?.readyAt).toHaveLength(4);
  const fieldOnly = run('gef_argiope', 396, rules, false, false, true, false);
  fieldOnly.step(3000);
  expect(fieldOnly.controller.captureTree(fieldOnly.boss)?.readyAt).toHaveLength(4);
});

it.each([
  { tier3: false, fieldOnly: true, tower: false, excluded: ['Lluvia de arañitas'] },
  { tier3: true, fieldOnly: false, tower: false, excluded: ['Saco de huevos'] },
  { tier3: false, fieldOnly: false, tower: true, excluded: ['Saco de huevos', 'Lluvia de arañitas'] },
])('巨蜈蚣按模式過濾招式。第三階 $tier3，原野 $fieldOnly，塔樓 $tower', ({ tier3, fieldOnly, tower, excluded }) => {
  const casts = new Set<string>();
  for (let seed = 1; seed <= 3; seed++) {
    const old = run('gef_argiope', seed, false, false, tower, tier3, fieldOnly);
    const current = run('gef_argiope', seed, rules, false, tower, tier3, fieldOnly);
    const step = current.step;
    current.step = (at) => {
      const frame = step(at);
      for (const event of frame[0]) if (!Array.isArray(event) && event.type === 'boss_cast') casts.add(event.nameKey);
      return frame;
    };
    compare(old, current, 0, 2000, 25);
  }
  expect(casts.size).toBe(entries.gef_argiope.attacks - excluded.length);
  for (const name of excluded) expect(casts.has(name)).toBe(false);
}, 30_000);
