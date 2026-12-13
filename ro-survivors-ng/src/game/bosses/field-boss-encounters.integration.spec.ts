import { withBossHp } from '../testing/snapshot-fixture';
import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session/snapshot-codec';
import { evaluateStageUnlockById, getStageById } from '../stages/stage.rules';

import { createBattleSimulator } from '../runtime/battle-simulator';
import type { BattleEvent } from '../events/battle-event';
import type { BattleInitConfig } from '../runtime/battle-init';
import type { BattleSimulator } from '../runtime/simulator';
import { stageRegistry } from '../stages/gameplay-registry';
import type { StoryCommand } from '../story/story-runtime';

const CENTER = 4096;
const IDLE = { moveX: 0, moveY: 0 };

function config(stageId: string, extra: Partial<BattleInitConfig> = {}): BattleInitConfig {
  const character = createCharacter(
    { name: 'Boss test', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'field-boss-test', createdAt: 1, characters: [] },
  );
  return {
    character: { ...character, stats: { ...character.stats, vit: 2500 } },
    stash: normalizeAccountStash({}), stageId, difficulty: DEFAULT_DIFFICULTY,
    mapBounds: { width: 8192, height: 8192, spawnX: CENTER, spawnY: CENTER },
    seed: 1, rng: () => 0.99, ...extra,
  };
}

function advance(sim: BattleSimulator, ms: number): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let elapsed = 0; elapsed < ms; elapsed += 50) {
    sim.step(Math.min(50, ms - elapsed), IDLE);
    events.push(...sim.drainEvents());
  }
  return events;
}

function runBefore(init: BattleInitConfig, time: number, nextBoss = 0) {
  const sim = createBattleSimulator();
  sim.init(init);
  sim.fromSnapshot({ ...sim.toSnapshot(0), time, nextBoss, expNext: 1e12 }, init);
  sim.drainEvents();
  return sim;
}

describe('Tier 3 薩滿', () => {
  it('開啟薩滿選項時，第 120 秒從正式波次生成', () => {
    const init = config('goblin_camp', { difficulty: { ...DEFAULT_DIFFICULTY, caster: 1 } });
    const sim = runBefore(init, 119.9);
    expect(advance(sim, 50).some((event) => event.type === 'monster_spawn' && event.defId === 't3_caster')).toBe(false);
    expect(advance(sim, 50)).toContainEqual(expect.objectContaining({ type: 'monster_spawn', defId: 't3_caster' }));
    const shaman = sim.getState().monsters.find((monster) => monster.defId === 't3_caster')!;
    expect(shaman).toMatchObject({ tier: 'normal', elite: true, speed: 0, maxHp: 174286 });
    expect(sim.getState().wave.activeBossIds).not.toContain(shaman.id);
  });
});


describe('Tier 3 薩滿的施法與退場', () => {
  it.each([
    [2, 'Tormenta chamánica', 'circle', 115, 1400, 9, 'ef_soulstrike'],
    [0, 'Racimo chamánico', 'circle', 95, 1250, 10, 'ef_soulstrike'],
    [13, 'Rejilla chamánica', 'line', 2000, 1200, 22, 'ef_bash'],
  ] as const)('正式登場的薩滿能施放 %s %s', (seed, name, kind, radius, totalMs, count, sound) => {
    const init = config('goblin_camp', { seed, difficulty: { ...DEFAULT_DIFFICULTY, caster: 1 } });
    const sim = runBefore(init, 119.95);
    const start = advance(sim, 2550);
    expect(start).toContainEqual(expect.objectContaining({ type: 'boss_cast', nameKey: name }));
    expect(start).toContainEqual(expect.objectContaining({ type: 'sfx', sound: 'necromancer_attack' }));
    const shaman = sim.getState().monsters.find((monster) => monster.defId === 't3_caster')!;
    expect(shaman.bossTelegraphs?.[0]).toMatchObject({ kind, radius, totalMs, tint: 'tier3' });

    const impacts = advance(sim, 3400);
    const shamanFx = impacts.filter((event) => event.type === 'boss_area_fx'
      && event.style === (kind === 'line' ? 'shaman_line' : 'shaman'));
    expect(shamanFx).toHaveLength(count);
    expect(impacts.some((event) => event.type === 'sfx' && event.sound === sound)).toBe(true);
    if (name === 'Tormenta chamánica') {
      expect(impacts.filter((event) => event.type === 'boss_ember')).toHaveLength(9);
      const hits = impacts.filter((event) => event.type === 'damage' && event.isPlayerTarget && event.skillId === 'mob_t3_caster');
      expect(hits).toHaveLength(1);
      expect(hits[0]).toMatchObject({ amount: Math.round(sim.getState().player.stats.maxHp * 0.25) });
    }
    if (name === 'Racimo chamánico' || name === 'Rejilla chamánica') {
      const hits = impacts.filter((event) => event.type === 'damage' && event.isPlayerTarget && event.skillId === 'mob_t3_caster');
      expect(hits).toHaveLength(1);
      const fraction = name === 'Racimo chamánico' ? 0.15 : 0.35;
      expect(hits[0]).toMatchObject({ amount: Math.round(sim.getState().player.stats.maxHp * fraction) });
    }
  });

  it.each(['goblin_camp', 'pyramid'])('%s 的正式存檔以實體 ID 接回薩滿落焰', (stageId) => {
    const init = config(stageId, { seed: 2, skillAtomsRules: false, difficulty: { ...DEFAULT_DIFFICULTY, caster: 1 } });
    const sim = createBattleSimulator();
    sim.init(init);
    const start = sim.toSnapshot(0);
    sim.fromSnapshot({
      ...start, time: 119.95, expNext: 1e12,
      bossTreeState: { ...(start.bossTreeState as object), elapsedMs: 119_950 },
    }, init);
    sim.drainEvents();
    expect(advance(sim, 2550)).toContainEqual(expect.objectContaining({ type: 'boss_cast', nameKey: 'Tormenta chamánica' }));
    const shaman = sim.getState().monsters.find(({ defId }) => defId === 't3_caster')!;
    expect(shaman.bossTelegraphs).toHaveLength(1);

    const snapshot = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(0)));
    if (!snapshot) throw new Error('薩滿快照無法解碼。');
    const restored = createBattleSimulator();
    restored.fromSnapshot(snapshot, init);
    const shamans = restored.getState().monsters.filter(({ defId }) => defId === 't3_caster');
    expect(shamans.map(({ id, bossTelegraphs }) => [id, bossTelegraphs])).toEqual([[shaman.id, shaman.bossTelegraphs]]);
    restored.drainEvents();
    const source = advance(sim, 3400).filter((event) => event.type === 'boss_ember');
    const resumed = advance(restored, 3400).filter((event) => event.type === 'boss_ember');
    expect(source).toHaveLength(9);
    expect(resumed).toEqual(source);
  });

  it('關閉薩滿或關卡低於 Tier 3 時，第 120 秒都不生成', () => {
    const off = runBefore(config('goblin_camp'), 119.95);
    const lowTier = runBefore(config('louyang', { difficulty: { ...DEFAULT_DIFFICULTY, caster: 1 } }), 119.95);
    for (const sim of [off, lowTier]) {
      expect(advance(sim, 50).some((event) => event.type === 'monster_spawn' && event.defId === 't3_caster')).toBe(false);
    }
  });

  it.each([false, true])('規則 %s 正式出場時收回薩滿並停止後續生成', (stageRampRules) => {
    const init = config('goblin_camp', { stageRampRules, difficulty: { ...DEFAULT_DIFFICULTY, caster: 1 } });
    const sim = runBefore(init, 389.9, 1);
    // 薩滿的正式生成另有測試。先放入已生成的薩滿，再經正式波次觸發 MVP 登場。
    const shamanId = sim.spawnTestMonster({
      defId: 't3_caster', x: CENTER + 500, y: CENTER, elite: true, isT3Unit: true, bornAtSec: 360,
    });
    expect(shamanId).not.toBeNull();
    sim.drainEvents();
    expect(advance(sim, 50)).not.toContainEqual(expect.objectContaining({ type: 'monster_die', defId: 't3_caster' }));
    expect(sim.getState().monsters.some(({ id }) => id === shamanId)).toBe(true);

    const events = advance(sim, 50);
    expect(events).toContainEqual(expect.objectContaining({ type: 'boss_announce', defId: 'goblin_king' }));
    const death = expect.objectContaining({ type: 'monster_die', defId: 't3_caster' });
    if (stageRampRules) {
      expect(events).not.toContainEqual(death);
      expect(advance(sim, 1200)).not.toContainEqual(death);
    } else {
      expect(events).toContainEqual(death);
    }
    expect(sim.getState().monsters.some((monster) => monster.defId === 't3_caster')).toBe(false);
    const later = runBefore(init, 479.95, 2);
    expect(advance(later, 50).some((event) => event.type === 'monster_spawn' && event.defId === 't3_caster')).toBe(false);
  }, 15_000);
});

function festivalConfig(seed: number, useIncense: boolean): BattleInitConfig {
  return config('louyang', { seed, useIncense });
}

function defeatWhiteLady(init: BattleInitConfig) {
  const sim = runBefore(init, 839.95, 6);
  expect(advance(sim, 50)).toContainEqual(expect.objectContaining({ type: 'boss_announce', defId: 'bacsojin' }));
  const snapshot = sim.toSnapshot(0);
  const boss = sim.getState().monsters.find((monster) => monster.defId === 'bacsojin')!;
  // 用正式出生的頭目建立殘血檢查點，再從一般戰鬥入口完成擊殺。
  sim.fromSnapshot({
    ...withBossHp(snapshot, 1, 'bacsojin'), player: { x: boss.x - 32, y: boss.y },
  }, init);
  sim.drainEvents();
  const events: BattleEvent[] = [];
  for (let elapsed = 0; elapsed < 5000; elapsed += 50) {
    const { monsters, player } = sim.getState();
    const boss = monsters.find((monster) => monster.defId === 'bacsojin');
    if (!boss) break;
    const dx = boss.x - player.x;
    const dy = boss.y - player.y;
    const length = Math.max(1, Math.hypot(dx, dy));
    sim.step(50, { moveX: dx / length, moveY: dy / length });
    events.push(...sim.drainEvents());
  }
  const death = events.find((event) => event.type === 'monster_die' && event.defId === 'bacsojin');
  if (death?.type !== 'monster_die') throw new Error('White Lady 應由一般普攻擊倒');
  return { sim, events, death };
}

describe('洛陽稀有頭目', () => {
  it('點香後擊敗正式出場的 White Lady 才啟動六秒儀式', () => {
    const init = festivalConfig(1, true);
    const { sim, events, death } = defeatWhiteLady(init);
    expect(events).toContainEqual({ type: 'announce', key: 'battle.ui.somethingStirsBeneathTheLake' });
    expect(sim.getState().wave).toMatchObject({
      festivalRitual: { x: death.x, y: death.y, elapsedMs: 0 },
      mvpEnrageAtMs: null, lootUntilMs: null, nextBossId: 'dark_snake_lord',
    });

    const early = advance(sim, 5950);
    expect(early.some((event) => event.type === 'boss_announce' && event.defId === 'dark_snake_lord')).toBe(false);
    expect(early.filter((event) => event.type === 'shake')).toEqual([
      { type: 'shake', durationMs: 400, magnitude: 3.6 },
      { type: 'shake', durationMs: 400, magnitude: 5 },
      { type: 'shake', durationMs: 400, magnitude: 6.4 },
      { type: 'shake', durationMs: 600, magnitude: 9 },
    ]);
    expect(early).toContainEqual(expect.objectContaining({ type: 'sfx', sound: 'ef_thunderstorm' }));
    const arrival = advance(sim, 50);
    expect(arrival).toContainEqual({ type: 'boss_announce', defId: 'dark_snake_lord', tier: 'mvp', x: death.x, y: death.y });
    expect(sim.getState().wave).toMatchObject({ mvpEnrageAtMs: null, nextBossId: null });
    expect(sim.getState().wave.festivalRitual).toBeUndefined();
    expect(sim.getState().monsters.find((monster) => monster.defId === 'dark_snake_lord')).toMatchObject({ maxHp: 2968750 });
  });

  it('無香火時只依戰鬥種子擲骰一次，能延續中途儀式快照', () => {
    const hit = festivalConfig(2, false);
    const { sim, death } = defeatWhiteLady(hit);
    advance(sim, 2000);
    const saved = sim.toSnapshot(0);
    const restored = createBattleSimulator();
    restored.fromSnapshot(saved, { ...hit, seed: 1 });
    restored.drainEvents();
    expect(restored.getState().wave.festivalRitual).toMatchObject({ x: death.x, y: death.y, elapsedMs: 2000 });
    const events = advance(restored, 4000);
    expect(events.filter((event) => event.type === 'shake')).toHaveLength(3);
    expect(events).toContainEqual(expect.objectContaining({ type: 'boss_announce', defId: 'dark_snake_lord' }));

    const miss = festivalConfig(1, false);
    const afterMiss = defeatWhiteLady(miss);
    expect(afterMiss.sim.getState().wave.festivalRitual).toBeUndefined();
    expect(afterMiss.sim.getState().wave.lootUntilMs).not.toBeNull();
  });
});

describe('城堡婚禮', () => {
  it('Orc Hero 從正式對話入口揭露身分，High Orc 仍是 90 秒防守後的實戰對手', () => {
    const castle = stageRegistry.resolve('prt_castle')!;
    const createStory = () => castle.story!.create({ width: 300, height: 150, start: [245, 91] }, () => true);
    const story = createStory();
    const sim = createBattleSimulator();
    const init = config('prt_castle', {
      isStory: true, mapBounds: { width: story.width, height: story.height, spawnX: story.spawn.x, spawnY: story.spawn.y },
    });
    sim.init(init);
    /** 將城堡劇情指令交給實際模擬器，以核對演員及事件。 */
    const apply = (cue: StoryCommand | undefined) => {
      if (cue?.type === 'warp') sim.moveStoryPlayer(cue.point.x, cue.point.y);
      if (cue?.type === 'boss') sim.spawnStoryBoss(cue.id, cue.point.x, cue.point.y);
      if (cue?.type === 'high-orc-cue') sim.playStoryHighOrcCue(cue.phase, cue.point.x, cue.point.y);
    };
    /** 確認當前台詞並立即執行同一步的演出指令。 */
    const next = () => apply(story.advance(sim.getState().player));
    next();
    expect(sim.getState().storyActor).toBeUndefined();
    next();
    expect(sim.getState().storyActor).toMatchObject({ defId: 'orc_hero' });
    expect(sim.getState().monsters).toHaveLength(0);
    expect(sim.getState().wave.activeBossIds).toHaveLength(0);
    expect(sim.drainEvents()).toContainEqual(expect.objectContaining({ type: 'sfx', sound: 'ef_teleportation' }));
    next();
    expect(sim.getState().storyActor?.bossAttackAnimMs).toBeDefined();
    expect(sim.drainEvents()).toContainEqual({ type: 'shake', durationMs: 300, magnitude: 5 });
    while (story.dialogue) next();
    expect(sim.getState().storyActor).toBeUndefined();
    sim.fromSnapshot({ ...sim.toSnapshot(0), time: 90, hp: 1000 }, init);
    sim.drainEvents();
    const player = sim.getState().player;
    expect(player.hp).toBeLessThan(player.maxHp);
    story.tick(player, 90_000, 50);
    next();
    expect(sim.getState().storyActor).toMatchObject({ defId: 'high_orc', bossAttackAnimMs: 0 });
    apply(story.tick(player, 90_000, 299));
    expect(sim.drainEvents().filter((event) => event.type === 'shake')).toEqual([]);
    apply(story.tick(player, 90_000, 1));
    const impact = sim.drainEvents();
    expect(impact.filter((event) => event.type === 'shake')).toEqual([{ type: 'shake', durationMs: 350, magnitude: 6 }]);
    expect(impact).toContainEqual(expect.objectContaining({ type: 'sfx', sound: 'ef_magnumbreak', volume: 0.7 }));
    expect(sim.getState().player.hp).toBe(player.hp);
    expect(sim.getState().monsters.some((monster) => monster.defId === 'high_orc')).toBe(false);
    apply(story.tick(player, 90_000, 500));
    expect(sim.drainEvents().filter((event) => event.type === 'shake')).toEqual([]);
    while (story.dialogue) next();
    const before = sim.getState();
    for (let at = 10; at < 9960; at += 10) {
      expect(story.tick(player, 90_000, 10)).toBeUndefined();
      if (story.dialogue) next();
    }
    expect(sim.getState()).toMatchObject({
      player: { hp: before.player.hp, x: before.player.x, y: before.player.y },
      wave: { elapsedMs: before.wave.elapsedMs, kills: 0, bossKills: 0, killsByMonster: {} },
      monsters: [], summary: null,
    });
    expect(sim.drainEvents()).toEqual([]);
    apply(story.tick(player, 90_000, 10));
    expect(sim.getState().storyActor).toBeUndefined();
    const boss = sim.getState().monsters[0]!;
    expect(boss).toMatchObject({ defId: 'high_orc', x: player.x + 96, y: player.y - 48 });
    expect(boss.hp).toBe(boss.maxHp);
    const snapshot = sim.toSnapshot(0);
    const checkpoint = {
      ...snapshot, time: 90, expNext: 1e12, player: { x: boss.x - 24, y: boss.y },
      bosses: snapshot.bosses.map((entry) => entry['id'] === 'high_orc' ? { ...entry, hp: 1 } : entry),
    };
    const resumedStory = createStory();
    const resumed = sim.fromSnapshot(checkpoint, { ...init, storyController: resumedStory });
    expect(resumedStory.dialogue).toBeUndefined();
    expect(resumedStory.frame).toBeUndefined();
    expect(resumed.monsters).toEqual([expect.objectContaining({ defId: 'high_orc', hp: 1 })]);
    sim.drainEvents();
    const events = advance(sim, 1000);
    const death = events.find((event) => event.type === 'monster_die' && event.defId === 'high_orc');
    if (death?.type !== 'monster_die') throw new Error('High Orc 應由玩家的普攻擊倒');
    expect(events.filter((event) => event.type === 'sfx' && event.sound === 'ork_warrior_die1'))
      .toEqual([{ type: 'sfx', sound: 'ork_warrior_die1', volume: 0.8, limit: 3 }]);
    expect(resumedStory.frame?.actors).toEqual([expect.objectContaining({ action: 'die', x: death.x, y: death.y })]);
    expect(sim.getState().wave).toMatchObject({ kills: 1, bossKills: 1, killsByMonster: { high_orc: 1 } });
    expect(sim.getState().summary).toBeNull();

    const afterDeath = createStory();
    sim.fromSnapshot(sim.toSnapshot(0), { ...init, storyController: afterDeath });
    expect(afterDeath.dialogue?.[0]).toBe('battle.story.selene');
    expect(afterDeath.finished).toBe(false);
  });
});


describe('原作的金字塔關卡條目', () => {
  it('記錄裝備分數 530、前置 MVP 和原生波次', () => {
    const stage = getStageById('pyramid')!;
    expect(stage).toMatchObject({ gsMin: 530, mvp: { id: 'osiris' } });
    expect(stage.map).toBe('pyramid');
    expect(stage.waves).toHaveLength(6);
    const requirements = { jobLevel: 50, mvpsDefeated: ['goblin_king_t'] };
    expect(evaluateStageUnlockById({ ...requirements, gearScore: 529 }, 'pyramid')).toMatchObject({
      gsOk: false, mvpOk: true, unlocked: false,
    });
    expect(evaluateStageUnlockById({ ...requirements, gearScore: 530 }, 'pyramid')).toMatchObject({
      gsOk: true, needMvpStage: { mvp: { id: 'goblin_king_t' } }, unlocked: true,
    });
  });
});
