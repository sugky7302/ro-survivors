import { describe, expect, it } from 'vitest';
import { BattlePhase, meleeContacts, type BattleEvent } from '@game';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@game/characters';
import { normalizeAccountStash } from '@game/inventory';
import { createBattleSimulator, DEFAULT_DIFFICULTY } from '@game/stages';
import { MeleeContactTimeline } from './melee-contact-timeline';
import { BattleLootPresentation } from './battle-loot-presentation';

/** 用正式模擬器建立第一次單手劍出手，讓測試可比對原始事件與畫面時序。 */
function firstStrike(hp: number, blind = false, defId = 'poring') {
  const sim = createBattleSimulator();
  const character = createCharacter({
    name: '近戰測試', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
  }, { id: 'contact-test', createdAt: 1, characters: [] });
  const config = {
    character: { ...character, equipped: { weapon: 'test-sword' } },
    stash: normalizeAccountStash({
      inventory: [{ uid: 'test-sword', itemId: 1104, quality: 1, tier: 1, refine: 0, cards: [] }],
    }),
    seed: 174, stageId: 'prontera', difficulty: DEFAULT_DIFFICULTY, expandedContent: true,
    rng: () => blind ? 0.99 : 0.4,
  };
  sim.init(config);
  if (blind) {
    sim.fromSnapshot({
      ...sim.toSnapshot(1),
      playerStatuses: [{ id: 'blind', remainingMs: 5000, durationMs: 5000, tickAccMs: 0, stacks: 1 }],
    }, config);
  }
  const { x, y } = sim.getState().player;
  const id = sim.spawnTestMonster({ defId, hp, x: x + 36, y, statuses: { stunMs: 5000 } });
  for (let step = 0; step < 100; step++) {
    const before = sim.getState();
    const state = sim.step(1000 / 60, { moveX: 0, moveY: 0 });
    const events = sim.drainEvents();
    if (events.some(event => meleeContacts.has(event))) return { sim, before, state, events, id };
  }
  throw new Error('測試劍士在射程內未出手。');
}

/** 讀取正式事件中的指定音效，避免把出手聲或怪物死亡聲誤認為命中聲。 */
function hasSound(events: ReturnType<typeof firstStrike>['events'], sound: string): boolean {
  return events.some(event => event.type === 'sfx' && event.sound === sound);
}

describe('近戰接觸時間軸', () => {
  it.each(['poring', 'fabre', 'lunatic'])('%s 在致死接觸前不顯示地上的結晶', (defId) => {
    const { sim, before, state, events, id } = firstStrike(1, false, defId);
    expect(state.monsters.some(monster => monster.id === id)).toBe(false);
    expect(state.pickups.some(pickup => pickup.kind === 'gem')).toBe(true);
    const timeline = new MeleeContactTimeline();
    const loot = new BattleLootPresentation();
    timeline.scene(before, 990);
    loot.frame(before, [], [], 16);
    let current = state;
    /** 依正式順序交付模擬事件、近戰接觸及掉落呈現。 */
    function paint(now: number, incoming: readonly BattleEvent[]) {
      loot.observeDeaths(incoming);
      const rewards = loot.deferRewards(incoming);
      const { events } = timeline.frame(rewards.immediate, now, 350, 1);
      return { ...loot.frame(current, events, rewards.dependencies, 16), events, immediate: rewards.immediate };
    }
    const windup = paint(1000, events);
    expect(windup.events.some(event => event.type === 'monster_die')).toBe(false);
    expect(windup.pickups).toHaveLength(0);
    for (let step = 1; step <= 10; step++) {
      current = sim.step(1000 / 60, { moveX: 0, moveY: 0 });
      // 略過某一格繪製時，暫停等即時 HUD 更新仍使用前一格的獎勵。
      expect(loot.hudState(current).player.exp).toBe(0);
      const frame = paint(1000 + step * 1000 / 60, sim.drainEvents());
      expect(frame.pickups).toHaveLength(0);
      expect(frame.hud.player.exp).toBe(0);
      expect(frame.immediate.some(event => event.type === 'pickup')).toBe(false);
    }
    expect(current.player.exp).toBeGreaterThan(0);
    const contact = paint(1175, []);
    expect(contact.events.map(event => event.type)).toContain('monster_die');
    expect(contact.events.map(event => event.type)).toContain('damage');
    expect(contact.pickups).toHaveLength(0);
    expect(contact.hud.player.exp).toBe(0);
    const running = current;
    current = { ...current, phase: BattlePhase.Paused };
    for (let frame = 0; frame < 20; frame++) {
      const paused = paint(1175, []);
      expect(paused.hud.player.exp).toBe(0);
      expect(paused.released).toHaveLength(0);
    }
    current = running;
    const picked = [];
    const displayed = [];
    for (let frame = 1; frame <= 20; frame++) {
      const visible = paint(1175 + frame * 16, []);
      displayed.push(visible.pickups[0]?.magnetizing ?? null);
      if (visible.released.some(event => event.type === 'pickup')) {
        expect(visible.released).toContainEqual(expect.objectContaining({ type: 'sfx', sound: 'ef_coin2' }));
        expect(visible.hud.player.exp).toBe(current.player.exp);
        picked.push(frame);
      }
    }
    expect(displayed.slice(0, 6)).toEqual([false, false, false, false, false, false]);
    expect(displayed).toContain(true);
    expect(picked).toHaveLength(1);
    expect(displayed[picked[0]! - 1]).toBeNull();
  });

  it('先結算 HP，接觸前隱藏閃白，接觸當幀才交付浮字和特效', () => {
    const { before, state, events, id } = firstStrike(1000);
    const previous = before.monsters.find(monster => monster.id === id)!;
    const raw = state.monsters.find(monster => monster.id === id)!;
    expect(raw.hp).toBeLessThan(previous.hp);
    expect(raw.hitFlashMs).toBeGreaterThan(0);
    const timeline = new MeleeContactTimeline();
    timeline.scene(before, 990);
    const start = timeline.frame(events, 1000, 350, 1);
    expect(start.events.some(event => event.type === 'damage' || event.type === 'fx')).toBe(false);
    expect(hasSound(start.events, 'hit_sword')).toBe(false);
    expect(start.audio).toHaveLength(1);
    expect(start.audio[0]?.audibleAtMs).toBe(1195);
    expect(hasSound(start.audio[0]!.events, 'hit_sword')).toBe(true);
    expect(timeline.scene(state, 1174).monsters.find(monster => monster.id === id)?.hitFlashMs).toBe(0);
    const contact = timeline.frame([], 1175, 350, 1);
    expect(contact.pose?.contact).toBe(true);
    expect(contact.events.some(event => event.type === 'damage')).toBe(true);
    expect(contact.events.some(event => event.type === 'fx' && event.fx === 'fx_atk_sword')).toBe(true);
    expect(timeline.scene(state, 1175).monsters.find(monster => monster.id === id)?.hitFlashMs).toBe(120);
  });

  it('連刺先交付瞄準座標，接觸時仍只交付一次傷害事件', () => {
    const cast: BattleEvent = { type: 'skill_cast', skillId: 'pierce', castAction: 'cast', x: 12, y: 20, dirX: 1, dirY: 0 };
    const damage: BattleEvent = { type: 'damage', skillId: 'pierce', x: 104, y: 38, amount: 21,
      crit: false, isPlayerTarget: false, targetDefId: 'poring' };
    meleeContacts.set(cast, { contacts: new Map(), events: [damage] });
    const timeline = new MeleeContactTimeline();
    expect(timeline.frame([cast], 1000, 350, 1).events).toEqual([
      { ...cast, contactDelayMs: 175, contactPoint: { x: 104, y: 38 } },
    ]);
    expect(cast).not.toHaveProperty('contactPoint');
    expect(timeline.frame([], 1174, 350, 1).events).toEqual([]);
    expect(timeline.frame([], 1175, 350, 1).events).toEqual([damage]);
    expect(timeline.frame([], 1176, 350, 1).events).toEqual([]);
  });

  it('在狂擊預備幀先砸出舊盾，命中與聲音仍留在接觸幀', () => {
    const cast: BattleEvent = { type: 'skill_cast', skillId: 'bash', castAction: 'attack', x: 0, y: 0, dirX: 1, dirY: 0 };
    const launch: BattleEvent = { type: 'fx', fx: 'fx_ironwall_throw', x: 0, y: 0, radius: 44,
      targetX: 120, targetY: 20, beforeMeleeContact: true };
    const land: BattleEvent = { type: 'fx', fx: 'fx_ironwall_land', x: 120, y: 20, radius: 44 };
    meleeContacts.set(cast, { contacts: new Map(), events: [launch, land] });
    const timeline = new MeleeContactTimeline();
    expect(timeline.frame([cast], 1000, 300, 1).events).toEqual([
      { ...cast, contactDelayMs: 150 }, { ...launch, durationMs: 150 },
    ]);
    expect(timeline.frame([], 1149, 300, 1).events).toEqual([]);
    expect(timeline.frame([], 1150, 300, 1).events).toEqual([land]);
  });

  it.each([
    ['pierce', 'talentTridentImpact', 'fx_trident_lance'],
    ['bash', 'talentIronwallImpact', 'fx_ironwall_land'],
  ] as const)('%s 在預備影格排程專屬音效，接觸時不會再播一次', (skillId, sound, fx) => {
    const cast: BattleEvent = { type: 'skill_cast', skillId, castAction: 'attack', x: 0, y: 0, dirX: 1, dirY: 0 };
    const impact: BattleEvent = { type: 'fx', fx, x: 100, y: 0, radius: 24, angle: 0 };
    const audio: BattleEvent = { type: 'sfx', sound };
    meleeContacts.set(cast, { contacts: new Map(), events: [impact, audio] });
    const timeline = new MeleeContactTimeline();
    const start = timeline.frame([cast], 1000, 350, 1);
    expect(start.audio[0]).toMatchObject({ events: [impact, audio], audibleAtMs: 1195, impactAtMs: 1175 });
    expect(start.events).not.toContain(audio);
    if (skillId === 'pierce') {
      expect(start.events).toContainEqual({ ...impact, fx: 'fx_trident_ready', durationMs: 175 });
    }
    expect(timeline.frame([], 1174, 350, 1).events).toEqual([]);
    const painted = timeline.frame([], 1219, 350, 1);
    expect(painted.pose?.contact).toBe(true);
    expect(painted.events).toEqual([impact]);
    expect(timeline.frame([], 1235, 350, 1).events).toEqual([]);
  });

  it('140 毫秒普攻在下一擊前顯示接觸格，即使繪製跨過接觸時點', () => {
    const { events } = firstStrike(1000);
    const timeline = new MeleeContactTimeline();
    const start = timeline.frame(events, 1000, 140, 1);
    expect(start.audio[0]?.audibleAtMs).toBe(1090);
    expect(start.audio[0]?.maxDurationMs).toBe(98);
    expect(timeline.frame([], 1066, 140, 1).pose?.contact).toBe(false);
    expect(timeline.frame([], 1083, 140, 1).pose?.contact).toBe(true);
    expect(timeline.frame([], 1140, 140, 1).pose).toBeUndefined();
  });

  it('失明落空仍播出手姿勢，但將打擊聲和命中特效排除', () => {
    const { events } = firstStrike(1000, true);
    const timeline = new MeleeContactTimeline();
    const start = timeline.frame(events, 1000, 350, 1);
    expect(start.pose?.windup).toBe(0);
    expect(hasSound(events, 'hit_sword')).toBe(true);
    expect(start.audio).toEqual([]);
    expect(hasSound(start.events, 'hit_sword')).toBe(false);
    expect(timeline.frame([], 1175, 350, 1).events).toEqual([]);
  });

  it('致死一擊立即扣血，但死亡畫面和死亡聲與武器接觸一起交付', () => {
    const { before, state, events, id } = firstStrike(1);
    expect(state.monsters.some(monster => monster.id === id)).toBe(false);
    const timeline = new MeleeContactTimeline();
    timeline.scene(before, 990);
    const start = timeline.frame(events, 1000, 350, 1);
    expect(hasSound(start.audio[0]!.events, 'poring_die')).toBe(false);
    expect(start.events.some(event => event.type === 'monster_die')).toBe(false);
    expect(hasSound(start.events, 'poring_die')).toBe(false);
    expect(timeline.scene(state, 1174).monsters.some(monster => monster.id === id)).toBe(true);
    const contact = timeline.frame([], 1175, 350, 1);
    expect(contact.pose?.contact).toBe(true);
    expect(contact.events.some(event => event.type === 'monster_die' && event.monsterId === id)).toBe(true);
    expect(hasSound(contact.events, 'poring_die')).toBe(true);
    expect(timeline.scene(state, 1175).monsters.some(monster => monster.id === id)).toBe(false);
  });
});
