import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import type { RunSnapshotV1 } from '../saves/run-session/run-snapshot';

import { createBattleSimulator } from './battle-simulator';
import type { BattleEvent } from '../events/battle-event';
import type { BattleInitConfig } from './battle-init';
import type { BattleSimulator } from './simulator';
import { rollChestChoices } from '../progression/picker-system';
import { savePickerHand } from '../progression/run-picker-snapshot';
import { resolveStageScript } from '../spawning/wave-spawner';

const CENTER = 1200;
const IDLE = { moveX: 0, moveY: 0 };

function makeConfig(overrides: Partial<BattleInitConfig> = {}): BattleInitConfig {
  return {
    character: createCharacter(
      { name: 'Wave37', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'w37', createdAt: 1, characters: [] },
    ),
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    mapBounds: { width: 2400, height: 2400, spawnX: CENTER, spawnY: CENTER },
    rng: () => 0.99,
    ...overrides,
  };
}

function restoreSim(cfg: BattleInitConfig, patch: Partial<RunSnapshotV1> = {}): BattleSimulator {
  const sim = createBattleSimulator();
  sim.init(cfg);
  sim.fromSnapshot({ ...sim.toSnapshot(0), expNext: 1_000_000, ...patch }, cfg);
  sim.drainEvents();
  return sim;
}

function advance(sim: BattleSimulator, ms: number): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let t = 0; t < ms; t += 50) {
    sim.step(Math.min(50, ms - t), IDLE);
    events.push(...sim.drainEvents());
  }
  return events;
}

describe('Wave 37 模擬器整合驗證（runItems 一格一類、lootUntilMs、drop_reveal、流星雨與同組頭目狂暴）', () => {
  it('無出征配置的舊局 runItems 以槽位為鍵：同槽同物疊加與取最高品質、同槽異物直接替換，且寶箱不再骰出同格第二件', () => {
    // 1. 取得第一瓶 potion（p_regen, quality 1）
    const cfg = makeConfig({ isStory: true });
    const sim = restoreSim(cfg, {
      expeditionPlan: undefined,
      hand: savePickerHand({
        source: 'chest',
        rerollsLeft: 0,
        rerollCardsLeft: 0,
        banishesLeft: 0,
        banishUpsLeft: 0,
        focusesLeft: 0,
        focusedIds: [],
        banishedIds: [],
        choices: [
          {
            id: 'run_item:p_regen:1',
            kind: 'run_item',
            targetId: 'p_regen',
            rarity: 1,
            titleKey: 'Poción de regeneración',
            descriptionKey: 'potion',
            icon: '501',
            amount: 2,
          },
        ],
      }),
    });
    expect(sim.getState().phase).toBe('picker');
    let state = sim.choosePickerOption(0);
    expect(state.player.runItemSlots.potion).toEqual({ item: 'p_regen', vals: [2], quality: 1 });
    expect(Object.keys(state.player.runItems)).toEqual(['p_regen']);

    // 2. 同槽同物（p_regen, quality 3）疊加 vals 並取最高品質
    const snap1 = sim.toSnapshot(0);
    expect(snap1.runItems).toEqual([['potion', { item: 'p_regen', vals: [2], quality: 1 }]]);
    sim.fromSnapshot(
      {
        ...snap1,
        hand: savePickerHand({
          source: 'chest',
          rerollsLeft: 0,
          rerollCardsLeft: 0,
          banishesLeft: 0,
          banishUpsLeft: 0,
          focusesLeft: 0,
          focusedIds: [],
          banishedIds: [],
          choices: [
            {
              id: 'run_item:p_regen:3',
              kind: 'run_item',
              targetId: 'p_regen',
              rarity: 3,
              titleKey: 'Poción de regeneración',
              descriptionKey: 'potion',
              icon: '501',
              amount: 4,
            },
          ],
        }),
      },
      cfg,
    );
    state = sim.choosePickerOption(0);
    expect(state.player.runItemSlots.potion).toEqual({ item: 'p_regen', vals: [2, 4], quality: 3 });
    expect(state.player.runItems['p_regen']).toMatchObject({ stacks: 2, vals: [2, 4], quality: 3 });

    // 3. 同槽異物（p_hp, quality 2）依原作 kp.choose 直接替換槽位，不同時存在兩瓶藥水
    sim.fromSnapshot(
      {
        ...sim.toSnapshot(0),
        hand: savePickerHand({
          source: 'chest',
          rerollsLeft: 0,
          rerollCardsLeft: 0,
          banishesLeft: 0,
          banishUpsLeft: 0,
          focusesLeft: 0,
          focusedIds: [],
          banishedIds: [],
          choices: [
            {
              id: 'run_item:p_hp:2',
              kind: 'run_item',
              targetId: 'p_hp',
              rarity: 2,
              titleKey: 'Poción de vida',
              descriptionKey: 'potion',
              icon: '504',
              amount: 0.15,
            },
          ],
        }),
      },
      cfg,
    );
    state = sim.choosePickerOption(0);
    expect(state.player.runItemSlots.potion).toEqual({ item: 'p_hp', vals: [0.15], quality: 2 });
    expect(Object.keys(state.player.runItems)).toEqual(['p_hp']);

    // 4. rollChestChoices 遇到已佔用的 potion 格只會骰出同一件 p_hp，不出現同槽第二件
    const occupied = new Map([['potion' as const, { item: 'p_hp', vals: [0.15], quality: 2 }]]);
    for (let s = 0; s < 10; s++) {
      let seed = s + 1;
      const rng = () => {
        seed = (Math.imul(1664525, seed) + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      const rolled = rollChestChoices({
        discovery: 0,
        easyMode: false,
        banishedIds: new Set(),
        focusedIds: new Set(),
        occupiedSlots: occupied,
        rng,
      });
      const potionChoices = rolled.filter((c) => c.descriptionKey === 'potion');
      for (const pc of potionChoices) {
        expect(pc.targetId).toBe('p_hp');
      }
    }
  });

  it('勝利進入 15 秒撿寶寬限時設定 state.wave.lootUntilMs，結算後清為 null', () => {
    const totalBosses = resolveStageScript('prontera').bosses.length;
    const sim = restoreSim(makeConfig(), {
      time: 720,
      nextBoss: totalBosses,
      mvpUntil: 840,
    });
    expect(sim.getState().wave.lootUntilMs).toBeNull();
    const afterEnter = sim.step(50, IDLE);
    expect(afterEnter.wave.lootUntilMs).toBe(afterEnter.wave.elapsedMs + 15_000);
    advance(sim, 15_000);
    expect(sim.getState().phase).toBe('victory');
    expect(sim.getState().wave.lootUntilMs).toBeNull();
  });

  it('拾取 gear / card / egg 時發出 drop_reveal 事件（含實例 id、quality、gear 的 tier 與 affixes）', () => {
    const sim = restoreSim(makeConfig({ rng: () => 0.1 }), {
      pickups: [
        { kind: 'loot', x: CENTER, y: CENTER, ref: 1104, quality: 3 },
        { kind: 'card', x: CENTER + 5, y: CENTER, ref: 4001, quality: 2 },
        { kind: 'egg', x: CENTER - 5, y: CENTER, ref: 9001, quality: 4 },
      ],
    });
    const events = advance(sim, 100);
    const reveals = events.filter((e): e is Extract<BattleEvent, { type: 'drop_reveal' }> => e.type === 'drop_reveal');
    expect(reveals).toHaveLength(3);
    const gear = reveals.find((r) => r.kind === 'gear');
    const card = reveals.find((r) => r.kind === 'card');
    const egg = reveals.find((r) => r.kind === 'egg');
    expect(gear).toMatchObject({ kind: 'gear', itemId: 1104, quality: 3, tier: 1 });
    expect((gear?.affixes?.length ?? 0) > 0).toBe(true);
    expect(card).toMatchObject({ kind: 'card', itemId: 4001, quality: 2 });
    expect(egg).toMatchObject({ kind: 'egg', itemId: 9001, quality: 4 });
    expect(new Set(reveals.map((r) => r.id)).size).toBe(3);
  });

  it('流星雨遵循原作三段時序（0s 預警、0.5s 特效、1.15s 落地傷玩家且擊殺非頭目不殺頭目）', () => {
    // rng = 0 => dist = 0，流星正中玩家位置 (CENTER, CENTER)
    const totalBosses = resolveStageScript('prontera').bosses.length;
    const sim = restoreSim(makeConfig({ rng: () => 0 }), {
      time: 899.95,
      nextBoss: totalBosses,
      hp: 5000,
    });
    // 玩家腳邊放 1 隻非頭目 poring 與 1 隻頭目 mastering
    const poringId = sim.spawnTestMonster({ defId: 'poring', x: CENTER + 10, y: CENTER, hp: 50_000 })!;
    const bossId = sim.spawnTestMonster({ defId: 'mastering', x: CENTER + 15, y: CENTER, hp: 50_000, tier: 'mvp' })!;
    sim.drainEvents();

    // 推進 700ms 使 meteorAcc 首次累積 >= 1 並發出預警圈（但未滿 0.5s）
    const warnEvents = advance(sim, 700);
    expect(warnEvents).toContainEqual({ type: 'announce', key: '¡Se acabó el tiempo! Lluvia de meteoritos' });
    expect(warnEvents).toContainEqual(expect.objectContaining({ type: 'fx', fx: 'tex_magic_target' }));
    expect(warnEvents.some((event) => event.type === 'shake')).toBe(false);
    expect(warnEvents.some((e) => e.type === 'fx' && e.fx === 'str_meteor')).toBe(false);
    expect(warnEvents.some((e) => e.type === 'damage' && e.isPlayerTarget && e.skillId === 'hazard')).toBe(false);
    expect(sim.getState().monsters.find((m) => m.id === poringId)).toBeDefined();

    // 再推進 500ms（距首顆流星約 0.5s）：發出 str_meteor 特效與 meteor 音效，但尚未到 1.15s 落地
    const fxEvents = advance(sim, 500);
    expect(fxEvents).toContainEqual(expect.objectContaining({ type: 'fx', fx: 'str_meteor' }));
    expect(fxEvents).toContainEqual(expect.objectContaining({ type: 'sfx', sound: 'meteor' }));
    expect(fxEvents.some((event) => event.type === 'shake')).toBe(false);
    expect(fxEvents.some((e) => e.type === 'damage' && e.isPlayerTarget && e.skillId === 'hazard')).toBe(false);

    // 再推進 700ms（跨過 1.15s 落地）：玩家受傷、非頭目 poring 被擊殺、頭目 mastering 存活且未狂暴
    const impactEvents = advance(sim, 700);
    expect(impactEvents.filter((event) => event.type === 'shake')).toEqual([
      { type: 'shake', durationMs: 150, magnitude: 4 },
    ]);
    expect(impactEvents).toContainEqual(
      expect.objectContaining({ type: 'damage', isPlayerTarget: true, skillId: 'hazard' }),
    );
    expect(impactEvents).toContainEqual(expect.objectContaining({ type: 'monster_die', monsterId: poringId }));
    expect(impactEvents.some((e) => e.type === 'monster_die' && e.monsterId === bossId)).toBe(false);
    const bossAfter = sim.getState().monsters.find((m) => m.id === bossId);
    expect(bossAfter).toBeDefined();
    expect(bossAfter?.enraged).toBe(false);
  });

  it('同組頭目被擊殺時，其餘同組頭目移速 ×1.2、傷害 ×1.25 並觸發 boss_enrage；節慶組另呼叫 bossBrains.enrage', () => {
    const sim = restoreSim(makeConfig({ isStory: true, testInitialSkills: ['bash'] }), {
      weapons: [{ id: 'bash', history: [] }],
      slots: ['bash'],
    });
    const biteId = sim.spawnTestMonster({ defId: 'tarou_bite', x: CENTER + 50, y: CENTER, hp: 1 })!;
    const plagueId = sim.spawnTestMonster({ defId: 'tarou_plague', x: CENTER + 600, y: CENTER, hp: 50_000 })!;
    const eclipseId = sim.spawnTestMonster({ defId: 'eclipse', x: CENTER - 600, y: CENTER, hp: 50_000 })!;

    const beforePlague = sim.getState().monsters.find((m) => m.id === plagueId)!;
    const beforeEclipse = sim.getState().monsters.find((m) => m.id === eclipseId)!;
    sim.drainEvents();

    const events = advance(sim, 600);
    expect(events).toContainEqual(expect.objectContaining({ type: 'monster_die', monsterId: biteId }));
    expect(events).toContainEqual({ type: 'boss_enrage', monsterId: plagueId, defId: 'tarou_plague' });
    expect(events.some((event) => event.type === 'shake')).toBe(false);
    expect(events).toContainEqual({
      type: 'announce',
      key: 'battle.ui.nameIsEnraged',
      args: { name: 'monster.tarouPlague.announcementName' },
    });

    const afterPlague = sim.getState().monsters.find((m) => m.id === plagueId)!;
    const afterEclipse = sim.getState().monsters.find((m) => m.id === eclipseId)!;
    expect(afterPlague.enraged).toBe(true);
    expect(afterPlague.speed).toBeCloseTo(beforePlague.speed * 1.2, 4);
    expect(afterPlague.damage).toBe(Math.round(beforePlague.damage * 1.25));
    // 非同組頭目不受影響
    expect(afterEclipse.enraged).toBe(false);
    expect(afterEclipse.speed).toBe(beforeEclipse.speed);
    expect(afterEclipse.damage).toBe(beforeEclipse.damage);

    // 節慶組（JF = festival）：擊殺 rice_cake_boy 時 spring_rabbit 額外觸發 bossBrains.enrage（¡Furia!）
    const festSim = restoreSim(makeConfig({ isStory: true, testInitialSkills: ['bash'] }), {
      weapons: [{ id: 'bash', history: [] }],
      slots: ['bash'],
    });
    festSim.spawnTestMonster({ defId: 'rice_cake_boy', x: CENTER + 50, y: CENTER, hp: 1 });
    const rabbitId = festSim.spawnTestMonster({ defId: 'spring_rabbit', x: CENTER + 600, y: CENTER, hp: 50_000 })!;
    const beforeRabbit = festSim.getState().monsters.find((m) => m.id === rabbitId)!;
    festSim.drainEvents();

    const festEvents = advance(festSim, 600);
    expect(festEvents).toContainEqual({ type: 'announce', key: 'battle.ui.fury' });
    expect(festEvents).toContainEqual({ type: 'boss_enrage', monsterId: rabbitId, defId: 'spring_rabbit' });
    const afterRabbit = festSim.getState().monsters.find((m) => m.id === rabbitId)!;
    expect(afterRabbit.enraged).toBe(true);
    expect(afterRabbit.speed).toBeCloseTo(beforeRabbit.speed * 1.2, 4);
    expect(afterRabbit.damage).toBe(Math.round(beforeRabbit.damage * 1.25));
  });
});
