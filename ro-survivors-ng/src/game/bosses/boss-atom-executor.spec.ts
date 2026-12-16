import { describe, expect, it, vi } from 'vitest';

import { bossTreeDefinition } from '../monsters/boss-trees.catalog';
import schema from '../monsters/boss-trees.schema';
import { startBossAtom, startBossProgram } from './boss-atom-executor';
import type { BossAtomHost, BossAtomTask } from './boss-atom-queue';

/** 僅開放測試招式需要的能力。若額外觸發場地機制，立即讓測試失敗。 */
function createHost(fieldStageId?: string) {
  /** 攔截不屬於本次登記的副作用。 */
  function unexpected(): never {
    throw new Error('招式觸發未預期的宿主操作');
  }

  return {
    fieldStageId, now: 100, handle: 7, baseRadius: 20,
    source: { x: 10, y: 20 }, target: { x: 30, y: 20 }, lockedTarget: { x: 60, y: 50 },
    rng: vi.fn(() => 0.25), pose: vi.fn(), face: vi.fn(), summon: vi.fn(),
    enqueue: vi.fn<(task: BossAtomTask) => void>(),
    frenzy: unexpected, healAlly: unexpected, guard: unexpected, woodBurst: unexpected, holdPeer: unexpected, projectile: unexpected,
    goblinJump: unexpected, formKobolds: unexpected, poseKobolds: unexpected,
    koboldCounter: unexpected, koboldLeader: unexpected, warnNow: unexpected,
    move: unexpected, persist: unexpected, announce: unexpected, effect: unexpected,
    nextTrace: unexpected, trace: unexpected, walkable: unexpected, safe: unexpected,
    woundStages: unexpected, spawnEgg: unexpected, groundDistance: unexpected,
    lockFor: unexpected, spawnEncounterObject: unexpected, rememberRandom: unexpected,
  } satisfies BossAtomHost;
}

const tide = { type: 'DeepTide', id: 'sweep', attack: 'sweep' } as const;
const pose = { type: 'Pose', id: 'pose' } as const;

describe('首領招式登記', () => {
  it('立即動作成功後繼續走訪，召喚沿用原本的亂數流', () => {
    const host = createHost();
    expect(startBossProgram({
      type: 'Sequence', id: 'start', children: [pose, { type: 'Summon', id: 'call', minionId: 'kraken_leg' }],
    }, host)).toBe(true);
    expect(host.pose).toHaveBeenCalledExactlyOnceWith(host.now);
    expect(host.summon).toHaveBeenCalledExactlyOnceWith(host.rng, 'kraken_leg', undefined);
    expect(host.enqueue).not.toHaveBeenCalled();
  });

  it('只改資料就能在其他場地組合列陣、旋轉直線及漩渦', () => {
    const host = createHost('prontera');
    expect(startBossProgram({ type: 'Sequence', id: 'test', children: [
      { id: 'rows', type: 'RadialRows', columns: 1, rows: 2, angleStep: 0, spacing: 10, radius: 5,
        intervalMs: 30, windupMs: 60, multiplier: 1, style: 'dust', requireWalkable: false, oncePerHandle: false },
      { id: 'lines', type: 'RotatingLines', count: 3, length: 100, width: 20, gapMs: 40, windupMs: 70,
        multiplier: 2, style: 'waterRing', lineEffect: { count: 2, radius: 10, fx: 'dust' } },
      { id: 'pull', type: 'Vortex', radius: 120, speed: 5, durationMs: 500, innerRadius: 15, style: 'rose_vortex' },
    ] }, host)).toBe(true);
    expect(host.rng).toHaveBeenCalledTimes(1);
    const work = host.enqueue.mock.calls.map(([task]) => task);
    expect(work).toMatchObject([
      { at: 100, area: { x: 20, y: 20 }, requireWalkable: false },
      { at: 130, area: { x: 30, y: 20 } },
      { at: 100, area: { angle: Math.PI / 4 }, lineEffect: { count: 2, radius: 10, fx: 'dust' } },
      { at: 140, area: { angle: Math.PI / 4 + Math.PI / 3 } },
      { at: 180, area: { angle: Math.PI / 4 + 2 * Math.PI / 3 } },
      { at: 100, type: 'vortex', center: { x: 10, y: 20 }, durationMs: 500, innerRadius: 15 },
    ]);
    expect(work[0]).not.toHaveProperty('oncePerHandle');
  });

  it('只改 JSON 就能在其他首領依受傷階段擴展落點，兩波格線共用一次偏移', () => {
    const tree = bossTreeDefinition('kraken')!;
    const root = { type: 'Sequence', id: 'combo', children: [
      { id: 'volley', type: 'CircleVolley', layout: { kind: 'row', spacing: 30 }, count: 2, perWound: 1,
        radius: 10, windupMs: 100, windupStepMs: 20, multiplier: 0,
        zone: { style: 'web', radius: 15, durationMs: 400, slow: 0.5 } },
      { id: 'grid', type: 'ParallelLines', angles: [0, Math.PI / 2], sharedShift: true, lanes: 1,
        spacing: 40, length: 100, width: 10, intervalMs: 80, laneGapMs: 0, windupMs: 100,
        style: 'quiet', multiplier: 0, trueDamage: 0.2 },
    ] };
    const attacks = [{ ...tree.attacks[0], root }, ...tree.attacks.slice(1)];
    const data = schema.parse({ $schema: './boss-trees.schema.json', $source: '跨場地', schemaVersion: 1,
      trees: [{ ...tree, attacks }] });
    const action = data.trees[0]!.attacks[0]!.root;
    if (action.type !== 'Sequence') throw new Error('測試資料未載入循序動作。');
    const host = { ...createHost('prontera'), woundStages: () => 1 };
    expect(startBossProgram(action, host)).toBe(true);
    expect(host.rng).toHaveBeenCalledTimes(1);
    expect(host.enqueue.mock.calls.map(([task]) => task)).toMatchObject([
      { area: { y: -10 }, windupMs: 100, zone: { slow: 0.5 } },
      { area: { y: 20 }, windupMs: 120 }, { area: { y: 50 }, windupMs: 140 },
      { at: 100, area: { y: 30 }, trueDamage: 0.2 }, { at: 180, area: { x: expect.closeTo(20) } },
    ]);
  });

  it('孵化物件生成失敗時不建立預警，也不保留後續亂數', () => {
    const host = { ...createHost(), woundStages: () => 2, rememberRandom: vi.fn(), spawnEgg: vi.fn(() => undefined) };
    startBossAtom({ type: 'Incubate', id: 'test', count: 1, perWound: 2, eggId: 'argiope_egg',
      distance: 100, hpRatio: 0.1, radius: 75, multiplier: 1, windupMs: 3000,
      hatch: { minionId: 'argiope_spawn', count: 3, distance: 10, stepMs: 50,
        sound: { sound: 'ef_poisonattack', volume: 0.3, limit: 1 } } }, host);
    expect(host.spawnEgg).toHaveBeenCalledTimes(5);
    expect(host.enqueue).not.toHaveBeenCalled();
    expect(host.rememberRandom).not.toHaveBeenCalled();
  });

  it('拒絕舊原野腳本、無效落地與孵化參照，以及受傷後超量的重複波次', () => {
    const tree = bossTreeDefinition('gef_argiope')!;
    const data = { $schema: './boss-trees.schema.json', $source: '原野', schemaVersion: 1, trees: [tree] };
    expect(schema.safeParse(data).success).toBe(true);
    const volley = { id: 'row', type: 'CircleVolley', count: 1, perWound: 3,
      layout: { kind: 'row', spacing: 10 }, radius: 20, windupMs: 200, windupStepMs: 0, multiplier: 1,
      zone: { style: 'poison', radius: 20, durationMs: 5000, damage: { intervalMs: 500, delayMs: 0, multiplier: 1 } } };
    const invalid = [
      { type: 'FieldEncounter', script: 'bite' },
      { type: 'Repeat', count: 40, child: volley },
      { type: 'Incubate', eggId: 'argiope_egg', hpRatio: 0.01, count: 1, perWound: 1, distance: 40,
        radius: 20, windupMs: 800, multiplier: 1, hatch: { minionId: 'missing_minion', count: 2, distance: 15,
          stepMs: 20, sound: { sound: 'waves', volume: 0.5, limit: 1 } } },
      { type: 'TrackingDive', windupMs: 500, multiplier: 2, radius: 80, shake: { durationMs: 50, magnitude: 3 },
        flight: { stepMs: 20, trackMs: 450, responseMs: 200, climbMs: 60, descentMs: 100,
          landBeforeMs: 60, height: 180, fade: 0.8 } },
    ];
    for (const root of invalid) {
      const attacks = [{ ...tree.attacks[0], root: { id: 'invalid', ...root } }, ...tree.attacks.slice(1)];
      expect(schema.safeParse({ ...data, trees: [{ ...tree, attacks }] }).success).toBe(false);
    }
  });

  it('其他首領以 JSON 組合環形衝刺和棋盤，格距與命中寬度可分開調整', () => {
    const tree = bossTreeDefinition('kraken')!;
    const root = { id: 'route', type: 'Sequence', children: [
      { id: 'orbit', type: 'OrbitDash', count: 3, radius: 50, width: 20, approachMs: 300,
        stepMs: 80, multiplier: 1.5, effects: ['str_freeze'], effectRadius: 12 },
      { id: 'board', type: 'Checkerboard', columns: 3, rows: 2, waves: 2, intervalMs: 450, windupMs: 300,
        spacing: 50, size: 40, multiplier: 1, rowMajor: true, style: 'quiet',
        cornerSound: { sound: 'water_spray', volume: 0.4, limit: 2 } },
    ] };
    const attacks = [{ ...tree.attacks[0], root }, ...tree.attacks.slice(1)];
    const data = schema.parse({ $schema: './boss-trees.schema.json', $source: '共用位移', schemaVersion: 1,
      trees: [{ ...tree, attacks }] });
    const action = data.trees[0]!.attacks[0]!.root;
    if (action.type !== 'Sequence') throw new Error('測試資料未載入循序動作。');
    const host = { ...createHost('prontera'), move: vi.fn() };
    expect(startBossProgram(action, host)).toBe(true);
    expect(host.rng).toHaveBeenCalledTimes(4);
    expect(host.move).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ x: -20 }), 0, 300, 'dash');
    const tasks = host.enqueue.mock.calls.map(([task]) => task);
    expect(tasks.slice(0, 6)).toMatchObject([
      { type: 'warn', at: 100, windupMs: 380, endpointEffect: { fx: 'str_freeze', radius: 12 } },
      { type: 'dashStep', at: 400, durationMs: 80 },
      { type: 'warn', at: 200, windupMs: 360 }, { type: 'dashStep', at: 480 },
      { type: 'warn', at: 300, windupMs: 340 }, { type: 'dashStep', at: 560 },
    ]);
    expect(tasks.slice(6)).toMatchObject([
      { at: 100, area: { x: -40, y: -5, width: 40 }, impactSound: { sound: 'water_spray' } },
      { at: 100, area: { x: 60, y: -5 } }, { at: 100, area: { x: 10, y: 45 } },
      { at: 550, area: { x: 10, y: -5 }, impactSound: undefined },
      { at: 550, area: { x: -40, y: 45 } }, { at: 550, area: { x: 60, y: 45 } },
    ]);
  });

  it('拒絕舊工廠腳本、落地時間不符、無效擊退步長與互斥的傷害設定', () => {
    const tree = bossTreeDefinition('hatii')!;
    expect(JSON.stringify(tree)).not.toContain('WorkshopEncounter');
    for (const root of [
      { type: 'WorkshopEncounter', script: 'coldBolt' },
      { type: 'Leap', delayMs: 100, durationMs: 50, radius: 10, windupMs: 140, multiplier: 1, style: 'dust' },
      { type: 'Cone', radius: 10, halfAngle: 1, multiplier: 1, windupMs: 10,
        onHit: { kind: 'push', distance: 80, stepMs: 30, durationMs: 200 } },
      { type: 'RingWaves', radii: [60], multiplier: 0, trueDamage: 0.3, intervalMs: 0, windupMs: 50,
        onHit: { kind: 'freeze', chance: 0.5 } },
    ]) {
      const attacks = [{ ...tree.attacks[0], root: { id: 'invalid', ...root } }, ...tree.attacks.slice(1)];
      expect(schema.safeParse({ $schema: './boss-trees.schema.json', $source: '無效招式', schemaVersion: 1,
        trees: [{ ...tree, attacks }] }).success).toBe(false);
    }
  });

  it('拒絕舊海怪腳本、缺少端點的直線特效與超量週期傷害', () => {
    const tree = bossTreeDefinition('kraken')!;
    const data = { $schema: './boss-trees.schema.json', $source: '海怪', schemaVersion: 1, trees: [tree] };
    expect(schema.safeParse(data).success).toBe(true);
    expect(JSON.stringify(tree)).not.toContain('LakeEncounter');
    const invalid = [
      { type: 'LakeEncounter', script: 'tentacleRows' },
      { type: 'RotatingLines', count: 2, length: 100, width: 20, gapMs: 10, windupMs: 70, multiplier: 1,
        style: 'dust', lineEffect: { count: 1, radius: 10, fx: 'dust' } },
      { type: 'FallingCircles', count: 1, radius: 10, intervalMs: 50, spread: 0, windupMs: 10, multiplier: 1,
        damageZone: { style: 'ink', durationMs: 6500, intervalMs: 100, multiplier: 1 } },
    ];
    for (const root of invalid) {
      const attack = { ...tree.attacks[0], root: { id: 'invalid', ...root } };
      const trees = [{ ...tree, attacks: [attack, ...tree.attacks.slice(1)] }];
      expect(schema.safeParse({ ...data, trees }).success).toBe(false);
    }
  });

  it('其他首領只需替換 JSON，就能在同一棵樹組合扇形、平行線及交錯圓環', () => {
    const tree = bossTreeDefinition('kraken')!;
    const root = { id: 'waves', type: 'Sequence', children: [
      { id: 'fan', type: 'ConeSweep', offsets: [-0.5, 0.5], randomReverse: true, faceTarget: true,
        radius: 20, halfAngle: 0.3, intervalMs: 40, windupMs: 100, windupStepMs: 25, multiplier: 1, style: 'tail' },
      { id: 'lines', type: 'ParallelLines', angles: [0], lanes: 2, spacing: 40, length: 60, width: 10,
        intervalMs: 80, laneGapMs: 30, windupMs: 90, multiplier: 1, style: 'quiet' },
      { id: 'rings', type: 'CircleRings', rings: [{ distance: 10, count: 1 }, { distance: 20, count: 2 }],
        stagger: true, radius: 5, intervalMs: 200, windupMs: 100, multiplier: 1, style: 'dust' },
    ] };
    const attacks = [{ ...tree.attacks[0], root }, ...tree.attacks.slice(1)];
    const data = schema.parse(JSON.parse(JSON.stringify({
      $schema: './boss-trees.schema.json', $source: '共用波次', schemaVersion: 1, trees: [{ ...tree, attacks }],
    })));
    const action = data.trees[0]!.attacks[0]!.root;
    if (action.type !== 'Sequence') throw new Error('測試資料未載入循序動作。');
    const host = createHost('prontera');
    host.rng.mockReturnValueOnce(0.5);
    expect(startBossProgram(action, host)).toBe(true);
    expect(host.face).toHaveBeenCalledExactlyOnceWith(host.target);
    expect(host.rng).toHaveBeenCalledTimes(3);
    expect(host.enqueue.mock.calls.map(([task]) => task)).toMatchObject([
      { at: 100, area: { angle: 0.5 }, windupMs: 100 },
      { at: 140, area: { angle: -0.5 }, windupMs: 125 },
      { at: 100, center: { x: 30, y: 10 }, centerEffect: null, pose: true },
      { at: 130, center: { x: 30, y: 50 }, pose: false },
      { at: 100, area: { y: 30 }, impactSound: null },
      { at: 300, area: { x: -10 }, pose: true },
      { at: 300, area: { x: 30 }, pose: false },
    ]);
  });

  it('拒絕湖面舊腳本、無效半徑與重複展開後超過快照容量的波次', () => {
    const tree = bossTreeDefinition('bacsojin')!;
    const data = { $schema: './boss-trees.schema.json', $source: '湖面', schemaVersion: 1, trees: [tree] };
    expect(schema.safeParse(data).success).toBe(true);
    expect(JSON.stringify(tree)).not.toContain('LakeEncounter');
    const rings = { type: 'RingWaves', inward: true, radii: [50, 90], intervalMs: 50, windupMs: 100, multiplier: 1 };
    const repeat = { type: 'Repeat', count: 128, child: { id: 'copies', type: 'Repeat', count: 32,
      child: { id: 'rings', ...rings } } };
    for (const root of [{ type: 'LakeEncounter', script: 'jadeFan' }, { ...rings, innerRadius: 50 },
      { ...rings, radii: [90, 50] }, repeat]) {
      const attacks = [{ ...tree.attacks[0], root: { id: 'invalid', ...root } }, ...tree.attacks.slice(1)];
      expect(schema.safeParse({ ...data, trees: [{ ...tree, attacks }] }).success).toBe(false);
    }
  });

  it('只替換 JSON 就能在普通關卡組合棋盤、連線與帶缺口的扇形', () => {
    const tree = bossTreeDefinition('kraken')!;
    const root = { type: 'Sequence', id: 'combo', children: [
      { id: 'tiles', type: 'Checkerboard', columns: 2, rows: 2, size: 20, waves: 2, intervalMs: 300,
        windupMs: 200, goldDropMs: 75, multiplier: 1, style: 'quiet' },
      { id: 'path', type: 'LinkedCircles', count: 2, distance: 50, width: 12, radius: 8,
        intervalMs: 100, windupMs: 400, multiplier: 2, style: 'waterRing' },
      { id: 'gap', type: 'SplitCone', arc: 2, gap: 0.4, margin: 0.2, radius: 80, windupMs: 200,
        multiplier: 1, style: 'dust', effect: { fx: 'blackBubble', count: 4, reach: 0.5, scale: 0.25 } },
    ] };
    const attacks = [{ ...tree.attacks[0], root }, ...tree.attacks.slice(1)];
    const data = schema.parse(JSON.parse(JSON.stringify({
      $schema: './boss-trees.schema.json', $source: '範圍組合', schemaVersion: 1, trees: [{ ...tree, attacks }],
    })));
    const action = data.trees[0]!.attacks[0]!.root;
    if (action.type !== 'Sequence') throw new Error('未載入循序動作。');
    const host = createHost('prontera');
    expect(startBossProgram(action, host)).toBe(true);
    const work = host.enqueue.mock.calls.map(([task]) => task);
    expect(host.rng).toHaveBeenCalledTimes(2);
    expect(work.slice(0, 8).map(({ at }) => at)).toEqual([175, 100, 175, 100, 475, 400, 475, 400]);
    expect(work.slice(8, 11)).toMatchObject([
      { at: 100, area: { kind: 'circle', x: 30, y: 20 } },
      { at: 200, area: { kind: 'circle', y: 70 } },
      { at: 200, area: { kind: 'line', angle: Math.PI / 2, width: 12 } },
    ]);
    const [left, right] = work.slice(11);
    if (left?.type !== 'warn' || right?.type !== 'warn' || left.area.kind !== 'cone' || right.area.kind !== 'cone') {
      throw new Error('缺少扇形預警。');
    }
    expect(right.area.angle - right.area.halfAngle - left.area.angle - left.area.halfAngle).toBeCloseTo(0.4);
    expect(left.pointEffect?.points).toHaveLength(4);
    expect(right.pointEffect?.radius).toBe(20);
  });

  it('拒絕金字塔舊腳本、超量棋盤、重疊的缺口和衝突的傷害設定', () => {
    const tree = bossTreeDefinition('golden_thief_bug')!;
    const damage = { windupMs: 200, style: 'gold', multiplier: 1 };
    const board = { type: 'Checkerboard', ...damage, columns: 16, rows: 16, waves: 16, size: 20,
      intervalMs: 300, goldDropMs: 100 };
    for (const root of [
      { type: 'PyramidEncounter', script: 'goldShell' },
      { type: 'Repeat', count: 2, child: { id: 'board', ...board } },
      { ...board, goldDropMs: 201 },
      { type: 'SplitCone', ...damage, radius: 5, arc: 1, gap: 0.8, margin: 0.2 },
      { type: 'LinkedCircles', ...damage, count: 2, distance: 5, intervalMs: 10, width: 2, radius: 5, trueDamage: 0.2 },
    ]) {
      const attacks = [{ ...tree.attacks[0], root: { id: 'invalid', ...root } }, ...tree.attacks.slice(1)];
      expect(schema.safeParse({ $schema: './boss-trees.schema.json', $source: '錯誤資料', schemaVersion: 1,
        trees: [{ ...tree, attacks }] }).success).toBe(false);
    }
  });

  it('場地未提供深潮招式時，循序節點中止，並行節點仍登記其餘招式', () => {
    const host = createHost('prontera');
    const children = [tide, pose];
    expect(startBossProgram({ type: 'Sequence', id: 'seq', children }, host)).toBe(false);
    expect(host.pose).not.toHaveBeenCalled();
    expect(startBossProgram({ type: 'Parallel', id: 'all', children }, host)).toBe(false);
    expect(host.pose).toHaveBeenCalledExactlyOnceWith(host.now);
    expect(host.enqueue).not.toHaveBeenCalled();
  });

  it('只在支援深潮的場地登記一次專屬預警', () => {
    expect(startBossAtom(tide, createHost())).toBe(false);
    const host = createHost('deep_tide_rift');
    expect(startBossAtom(tide, host)).toBe(true);
    expect(host.enqueue).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
      type: 'warn', at: host.now, handle: host.handle, fx: 'tideSweep',
    }));
  });

  it('跨組招式在相同時刻維持原順序，首波落點只抽取角度', () => {
    const host = createHost();
    expect(startBossProgram({
      type: 'Sequence', id: 'combo', children: [
        { type: 'DrawSword', id: 'sword' },
        { type: 'Jump', id: 'jump', radius: 50, windupMs: 200, multiplier: 1, style: 'water' },
        { type: 'FallingCircles', id: 'rain', count: 2, radius: 50, windupMs: 300,
          intervalMs: 150, spread: 40, multiplier: 1, style: 'poisonFog' },
      ],
    }, host)).toBe(true);
    expect(host.enqueue.mock.calls.map(([task]) => task)).toMatchObject([
      { type: 'warn', at: 100, fx: 'sword' },
      { type: 'warn', at: 100, fx: 'safe' },
      { type: 'jumpWindup', at: 100, fx: 'waterJump' },
      { type: 'aim', at: 100, fx: 'poisonFogLead', dx: 0, dy: 0 },
      { type: 'aim', at: 250, fx: 'poisonFog', dy: 10 },
    ]);
    expect(host.rng).toHaveBeenCalledTimes(3);
  });
});
