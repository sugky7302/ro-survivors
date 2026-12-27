import { signal } from '@angular/core';
import { expect, it, vi } from 'vitest';

import { normalizeAccountStash } from '@game/inventory';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@game/characters';
import { DEFAULT_DIFFICULTY, startExpedition, TowerPlayback } from '@game/stages';
import { BOSS_TREE_RULES } from '@game';
import type { LocalTowerReplay } from '@game/stages';
import { SessionEvents, type TickState } from '@web/adapters/game-session';
import { CumulativeHitPitch } from '@web/adapters/audio/battle';
import { BattleInterpolation } from '@renderer';
import { type BattleEvent, type BattleState } from '@game';
import { BattleArenaSession } from './battle-arena-session';
import { MeleeContactTimeline } from './lib/melee-contact-timeline';
import { BattleLootPresentation } from './lib/battle-loot-presentation';

const character = createCharacter({
  name: 'Trace', job: 'mage', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
}, { id: 'trace', createdAt: 1, characters: [] });
const tick: TickState = {
  alpha: 0.5, elapsedMs: 50, deltaMs: 16, renderDeltaMs: 16, fixedSteps: 0, running: true,
};

/** 固定角色、種子與操作。場景和喇叭只記錄收到的事件，保留正式場次的插值和交付順序。 */
function mount(replay?: LocalTowerReplay, portraitDrawn: (id: number) => boolean = () => true) {
  const config = {
    character, stash: normalizeAccountStash(), difficulty: DEFAULT_DIFFICULTY,
    stageId: replay ? 'endless' : 'prontera', testInitialSkills: ['firebolt'],
  };
  const { simulator, state, base } = startExpedition(config, {
    seed: 43, replay, debugEvents: false, walkGrid: null, isWalkable: () => true,
  });
  const scene = { render: vi.fn((_state: BattleState, _events: readonly BattleEvent[], _story?: unknown,
    timing?: { onDeathPoses?: (read: (id: number) => boolean) => void }) => {
    timing?.onDeathPoses?.(portraitDrawn);
  }) };
  const driver = new AbortController();
  const hooks = {
    onPresentationEvents: vi.fn(), onBattleEvents: vi.fn(), onState: vi.fn(), onPaint: vi.fn(),
    readOverlays: () => ({ compactDrops: true }),
  };
  const battleSfx = { playSfx: vi.fn(async () => {}), resetSfx: vi.fn(), muted: false };
  const session = Object.assign(Object.create(BattleArenaSession.prototype) as {
    /** 讓測試獨立控制模擬步數。 */
    advanceFixedStep(): void;
    /** 交付累積事件以驗證呈現批次。 */
    render(tick: TickState): void;
    /** 移動重播位置以驗證沿途事件不重播。 */
    seekReplay(target: number): void;
    replaySpeed: { set(value: 1 | 2): void };
    state: BattleState;
    scene: typeof scene | null;
  }, {
    simulator, state, driver, hooks, events: new SessionEvents(), melee: new MeleeContactTimeline(), battleSfx,
    loot: new BattleLootPresentation(), pendingIceContacts: [], pendingAssassinContacts: [],
    options: { config }, activeReplay: () => replay ?? null,
    playback: replay && new TowerPlayback(replay, simulator, base, state),
    replayPlaying: signal(true), replaySpeed: signal(1), replayTick: signal(0),
    preferences: () => ({ cumulativeHitPitch: true }),
    input: {
      readIntent: () => ({
        move: { x: 1, y: 0 }, camera: { zoomLog: 0, zoomAxis: 0, rotateDelta: 0, rotateAxis: 0 },
      }),
      applyPointer: () => {},
    },
    interpolation: new BattleInterpolation(), cumulativeHitPitch: new CumulativeHitPitch(),
  });
  session.scene = scene;
  return { simulator, session, hooks, scene, driver, battleSfx };
}

it('多步暴擊在下一次繪製只播放一次。畫面插值不改動通知與 HUD 的最新戰況', () => {
  const { session, simulator, hooks, scene, battleSfx, driver } = mount();
  const critical = { type: 'damage', skillId: 'firebolt', amount: 20, x: 5, y: 3, isPlayerTarget: false, crit: true } as const;
  session.advanceFixedStep();
  session.advanceFixedStep();
  vi.spyOn(simulator, 'drainEvents').mockReturnValueOnce([critical, critical]).mockReturnValue([]);
  session.render({ ...tick, fixedSteps: 2 });
  const events = scene.render.mock.calls[0]![1];
  expect(events).toEqual([critical, critical]);
  expect(hooks.onPresentationEvents.mock.calls[0]![1]).toBe(events);
  expect(hooks.onBattleEvents.mock.calls[0]![0]).toBe(events);
  expect(hooks.onPaint.mock.calls[0]![0]).toBe(session.state);
  expect(scene.render.mock.calls[0]![0].player.x).not.toBe(session.state.player.x);
  session.render(tick);
  expect(scene.render.mock.calls[1]![1]).toEqual([]);
  expect(battleSfx.playSfx).toHaveBeenCalledOnce();
  driver.abort();
  session.render(tick);
  expect(scene.render).toHaveBeenCalledTimes(2);
  expect(hooks.onPaint).toHaveBeenCalledTimes(2);
});

it('靜音或停用繪圖時，事件、亂數游標、快照與結算相同', () => {
  /** 每三步交付一次，保存事件順序和模擬器的結算資料。 */
  function run(muted: boolean, draw: boolean | 'toggle') {
    const { simulator, session, hooks, battleSfx, scene } = mount();
    if (!draw) session.scene = null;
    battleSfx.muted = muted;
    simulator.spawnTestMonster({ defId: 'poring', x: session.state.player.x + 40, y: session.state.player.y, hp: 5000 });
    for (let i = 0; i < 300; i++) {
      // 在同一場戰鬥中卸下再掛回場景，包含一次跨越畫面切換的事件批次。
      if (draw === 'toggle') session.scene = i >= 74 && i < 224 ? null : scene;
      session.advanceFixedStep();
      if (i % 3 === 2) session.render({ ...tick, fixedSteps: 3 });
    }
    expect(scene.render).toHaveBeenCalledTimes(draw === 'toggle' ? 50 : draw ? 100 : 0);
    expect(hooks.onPaint).toHaveBeenCalledTimes(100);
    const events = hooks.onPresentationEvents.mock.calls.flatMap(([, batch]) => batch as BattleEvent[]);
    expect(events.some(event => event.type === 'damage')).toBe(true);
    const snapshot = simulator.toSnapshot(123);
    expect(snapshot.skillAtomState).toMatchObject({ rng: { mode: 'mulberry32', state: expect.any(Number) } });
    return { events, snapshot, summary: simulator.abort() };
  }
  const reference = run(false, true);
  expect(run(true, true)).toEqual(reference);
  expect(run(false, false)).toEqual(reference);
  expect(run(true, false)).toEqual(reference);
  expect(run(false, 'toggle')).toEqual(reference);
});

it('同一固定步的中毒多殺各自顯示死亡，下一幀一起呈現兩顆結晶', () => {
  const { simulator, session, scene } = mount();
  const { x, y } = session.state.player;
  const ids = [
    simulator.spawnTestMonster({ defId: 'fabre', x: x + 400, y, hp: 1, statuses: { poisonMs: 3000, poisonDps: 60, stunMs: 3000 } }),
    simulator.spawnTestMonster({ defId: 'lunatic', x: x + 400, y: y + 40, hp: 1, statuses: { poisonMs: 3000, poisonDps: 60, stunMs: 3000 } }),
  ];
  for (let frame = 0; frame < 90; frame++) {
    session.advanceFixedStep();
    session.render(tick);
    const [state, events] = scene.render.mock.calls.at(-1)! as [BattleState, BattleEvent[]];
    const deaths = events.filter(event => event.type === 'monster_die' && ids.includes(event.monsterId));
    if (!deaths.length) continue;
    expect(deaths).toHaveLength(2);
    expect(events.filter(event => event.type === 'damage' && event.status === 'poison')).toHaveLength(2);
    expect(state.pickups.filter(pickup => pickup.kind === 'gem')).toHaveLength(0);
    session.render(tick);
    const [next, repeated] = scene.render.mock.calls.at(-1)! as [BattleState, BattleEvent[]];
    expect(next.pickups.filter(pickup => pickup.kind === 'gem')).toHaveLength(2);
    expect(repeated).toHaveLength(0);
    return;
  }
  throw Error('兩隻中毒怪物未死亡。');
});

it('同時死亡的怪物依各自已畫出的死亡姿勢釋出結晶', () => {
  const ready = new Set<number>();
  const { simulator, session, scene } = mount(undefined, id => ready.has(id));
  const { x, y } = session.state.player;
  const ids = ['fabre', 'lunatic'].map((defId, index) =>
    simulator.spawnTestMonster({ defId, x: x + 400, y: y + index * 40, hp: 1,
      statuses: { poisonMs: 3000, poisonDps: 60, stunMs: 3000 } })!);
  /** 觀察最後畫格已出現的結晶數量。 */
  const gemCount = () => (scene.render.mock.calls.at(-1)![0] as BattleState).pickups.filter(({ kind }) => kind === 'gem').length;
  for (let i = 0; i < 90 && session.state.pickups.length < 2; i++) {
    session.advanceFixedStep();
    session.render(tick);
  }
  expect(session.state.pickups).toHaveLength(2);
  for (let frame = 0; frame < 6; frame++) session.render(tick);
  expect(gemCount()).toBe(0);
  ready.add(ids[1]!);
  session.render(tick);
  expect(gemCount()).toBe(0);
  session.render(tick);
  expect(gemCount()).toBe(1);
  ready.add(ids[0]!);
  session.render(tick);
  expect(gemCount()).toBe(1);
  session.render(tick);
  expect(gemCount()).toBe(2);
});

it('舊版 30 Hz 重播每兩步更新一次，跳轉不補播歷史事件也不發送正式通知', () => {
  const { session, scene, hooks, battleSfx } = mount({
    id: 'demo', characterId: character.id, characterName: character.name, job: character.job,
    startedAt: 1, startFloor: 1, maxFloor: 10, floorReached: 1, score: 0, seed: 43,
    bossTreeRules: BOSS_TREE_RULES, totalTicks: 180, runs: [{ moveX: 1, moveY: 0, ticks: 180 }], picks: [],
    build: { level: 1, jobLevel: 1, stats: {}, talents: {}, skills: [], towerUps: {}, equippedItemIds: [] },
  });
  session.advanceFixedStep();
  expect(hooks.onState).not.toHaveBeenCalled();
  session.advanceFixedStep();
  expect(hooks.onState).toHaveBeenCalledOnce();
  expect(session.replayTick()).toBe(0);
  session.render(tick);
  expect(session.replayTick()).toBe(1);
  session.seekReplay(150);
  expect(session.replayTick()).toBe(150);
  expect(hooks.onState).toHaveBeenLastCalledWith(true);
  session.render(tick);
  session.seekReplay(0);
  session.render(tick);
  expect(scene.render.mock.calls.slice(1).map(call => call[1])).toEqual([[], []]);
  expect(battleSfx.resetSfx).toHaveBeenCalledTimes(2);
  expect(hooks.onBattleEvents).not.toHaveBeenCalled();
  expect(session.replayTick()).toBe(0);
  session.replaySpeed.set(2);
  session.advanceFixedStep();
  session.render(tick);
  expect(session.replayTick()).toBe(1);
  expect(hooks.onBattleEvents).not.toHaveBeenCalled();
});

it('三倍速只產生兩次完整畫面，與逐步投影的事件、插值、快照及結算一致', () => {
  const results = [false, true].map(compact => {
    const { simulator, session, hooks, scene } = mount();
    session.state = simulator.setBattleSpeed(3);
    if (!compact) Object.defineProperty(simulator, 'stepIntermediate', { value: undefined });
    const views = vi.spyOn(simulator, 'getState');
    for (let i = 0; i < 20; i++) {
      session.advanceFixedStep();
      session.render(tick);
    }
    expect(views).toHaveBeenCalledTimes(compact ? 40 : 60);
    return { state: session.state, events: hooks.onBattleEvents.mock.calls,
      positions: scene.render.mock.calls.map(([state]) => (state as BattleState).player.x),
      snapshot: simulator.toSnapshot(100), summary: simulator.abort() };
  });
  expect(results[1]).toEqual(results[0]);
});
