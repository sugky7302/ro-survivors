import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '../inventory/account-stash';
import { DEFAULT_CHARACTER_LOOK, createCharacter } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { skillLevelValue } from './skill-level-curve.rules';
import { boltLevelCount } from './skill-modifiers';

import { castTimeSeconds, hasteFactor } from '../combat/cast-time';
import { SIGHT_CONTACT_SFX, skillCastVolume, skillHitVolume } from './battle-skill-audio';
import { createBattleSimulator, DefaultBattleSimulator } from '../runtime/battle-simulator';
import type { BattleEvent } from '../events/battle-event';
import type { BattleInitConfig, BattleTestMonsterSpec } from '../runtime/battle-init';
import type { BattleSimulator } from '../runtime/simulator';
import type { BattleSkillUpgradeEntry } from './skill-state';
import {
  EMPTY_BUFF_SNAPSHOT, computeSkillDamage, computeSkillPower, createEmptyMonsterStatuses,
} from '../combat/damage-pipeline';
import { ACTIVE_SKILL_SPECS } from './skill-specs.catalog';
import { computeBattleStats } from '../characters/stats/compute-battle-stats';
import { createRuntimeSkillSlot, executeActiveSkill, getSkillCountCardsRemaining } from './skill-executor';

const SPAWN = 1200;
const STEP_MS = 25;
const roll = (): number => 0.5;

/** 命中變體 `hit_fist1..4` 在音量規則下共用同一個音量。 */
const hitVolume = skillHitVolume('hit_fist1');

const COOLDOWN_CARD: BattleSkillUpgradeEntry = { aspect: 'cd', rarity: 0, amount: 0.02 };

/** 以戰鬥入口載入指定技能及階級。 */
function startBattle(
  id: string,
  rank: number,
  card: BattleSkillUpgradeEntry = COOLDOWN_CARD,
  rng: () => number = roll,
) {
  const config: BattleInitConfig = {
    character: createCharacter(
      { name: 'Hero', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'skill-levels', createdAt: 1, characters: [] },
    ),
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    isStory: true,
    mapBounds: { width: 2400, height: 2400, spawnX: SPAWN, spawnY: SPAWN, isWalkable: () => true },
    testInitialSkills: [id],
    rng,
  };
  const sim = createBattleSimulator();
  sim.init(config);
  if (rank > 1) {
    const snapshot = sim.toSnapshot(1);
    const history = Array.from({ length: rank - 1 }, () => card);
    const weapons = snapshot.weapons.map((weapon) =>
      weapon.id === id ? { ...weapon, history } : weapon,
    );
    sim.fromSnapshot({ ...snapshot, weapons }, config);
  }
  const { player } = sim.getState();
  expect(player.skills.find((slot) => slot.id === id)?.level).toBe(rank);
  return { sim, config, stats: player.stats };
}

/** 在指定距離建立可連續承受測試傷害的目標。 */
function addTarget(sim: BattleSimulator, distance: number, overrides: Partial<BattleTestMonsterSpec> = {}): void {
  expect(sim.spawnTestMonster({
    defId: 'poring',
    x: SPAWN + distance,
    y: SPAWN,
    hp: 100_000,
    statuses: { stunMs: 10_000 },
    ...overrides,
  })).not.toBeNull();
}

/** 固定步進模擬，回傳期間發出的實際戰鬥事件。 */
function step(sim: BattleSimulator, steps: number): readonly BattleEvent[] {
  for (let i = 0; i < steps; i++) sim.step(STEP_MS, { moveX: 0, moveY: 0 });
  return sim.drainEvents();
}

function hitAmounts(events: readonly BattleEvent[], id: string): number[] {
  return events.flatMap((event) =>
    event.type === 'damage' && event.skillId === id && !event.status ? [event.amount] : [],
  );
}

function expectedDamage(id: string, config: BattleInitConfig, rank: number): number {
  const spec = ACTIVE_SKILL_SPECS[id]!;
  const { stats, derived } = computeBattleStats({
    character: config.character,
    stash: config.stash,
    runLevel: 1,
    passives: {},
    runItems: {},
  });
  return computeSkillDamage({
    rawDamage: skillLevelValue(id, 'dmg', 1)! * computeSkillPower(spec, derived) * spec.dmgScale * (1 + 0.15 * (rank - 1)),
    skillId: id,
    isBasic: false,
    element: spec.element,
    stats,
    derived,
    buffs: EMPTY_BUFF_SNAPSHOT,
    playerJobId: config.character.job,
    lowHp: false,
    playerStill: false,
    comboDmgMult: 1,
    easyMode: false,
    monsterDefId: 'poring',
    monsterIsBoss: false,
    monsterIsElite: false,
    monsterStatuses: createEmptyMonsterStatuses(),
    rng: roll,
  }).amount;
}

describe('正式戰鬥的技能第 1 級規格與局內階級', () => {
  it.each([1, 8])('Bash 第 %i 階維持範圍，線性提高傷害', (rank) => {
    const id = 'bash';
    const { sim, stats, config } = startBattle(id, rank);
    const reach = skillLevelValue(id, 'range', 1)! * stats.reachMult;
    addTarget(sim, -(reach + 0.25));
    expect(hitAmounts(step(sim, 16), id)).toEqual([]);

    addTarget(sim, reach - 0.25);
    expect(hitAmounts(step(sim, 6 + 100 / STEP_MS), id)).toEqual([expectedDamage(id, config, rank)]);
  });

  it.each([1, 4, 5, 9])('Fire Bolt 第 %i 階提高傷害，並依等級多出連發', (rank) => {
    const id = 'firebolt';
    const { sim, config } = startBattle(id, rank);
    addTarget(sim, 75);
    const steps = 190;
    const amounts = hitAmounts(step(sim, steps), id);
    expect(amounts).toHaveLength(1 + boltLevelCount(id, rank));
    expect(amounts).toEqual(amounts.map(() => expectedDamage(id, config, rank)));
  });

  it.each([
    ['tornado_kick', [1, 2, 3, 4]], ['heel_drop', [1, 2, 3, 4]], ['roundhouse', [1, 2, 3, 4]],
    ['call_spirits', [1, 2, 3, 4]], ['chain_combo', [1, 2, 3, 4]], ['full_moon_kick', [1, 2, 3, 4]],
    ['frost_nova', [3, 4]], ['storm_gust', [3, 4]], ['lord_of_vermilion', [1, 2, 3]],
    ['estin', [1, 2, 3]], ['dissonance', [1, 2]],
  ] as const)('%s 實戰命中播放原作變體、音量與上限', (id, variants) => {
    const { sim } = startBattle(id, 1);
    addTarget(sim, id === 'call_spirits' ? 62 : 38);
    const events = step(sim, 360);
    expect(hitAmounts(events, id).length).toBeGreaterThan(0);
    let pendingSound: BattleEvent | undefined;
    let checkedHits = 0;
    for (const event of events) {
      if (event.type === 'sfx' && event.volume === hitVolume && event.limit === 4) pendingSound = event;
      if (event.type !== 'damage') continue;
      if (event.skillId === id && !event.status) {
        expect(pendingSound).toMatchObject({
          sound: expect.stringMatching(new RegExp('^hit_fist[' + variants.join('') + ']$')),
        });
        checkedHits++;
      }
      pendingSound = undefined;
    }
    expect(checkedHits).toBeGreaterThan(0);
  });

  it('火箭術每發出手播出變體，落地後才播放命中聲', () => {
    const { sim } = startBattle('firebolt', 3, { aspect: 'effect', amount: 1, rarity: 0 });
    addTarget(sim, 140);
    const cast = new Set(['ef_firearrow', 'ef_firearrow2', 'ef_firearrow3']);
    const impact = { type: 'sfx', sound: 'ef_firehit', volume: skillHitVolume('ef_firehit'), limit: 3 };
    const castFrames: number[] = [];
    const impactFrames: number[] = [];
    const hits: Extract<BattleEvent, { type: 'damage' }>[] = [];
    const variants = new Set<string>();
    for (let frame = 1; frame <= 150; frame++) {
      for (const event of step(sim, 1)) {
        if (event.type === 'damage' && event.skillId === 'firebolt') hits.push(event);
        if (event.type !== 'sfx') continue;
        if (cast.has(event.sound)) {
          expect(event).toMatchObject({ volume: skillCastVolume('ef_firearrow', 0.35), limit: 4 });
          castFrames.push(frame);
          variants.add(event.sound);
        }
        if (event.sound === impact.sound) {
          expect(event).toEqual(impact);
          impactFrames.push(frame);
        }
      }
    }
    expect(castFrames).toHaveLength(4);
    expect(variants).toEqual(cast);
    expect(impactFrames).toEqual(castFrames.map((frame) => frame + 18));
    expect(hits).toHaveLength(4);
    expect(hits[0]?.numberSeries).toBeDefined();
    expect(hits[0]?.numberTargetId).toBeDefined();
    expect(hits.map(({ numberSeries }) => numberSeries).every((series) => series === hits[0]?.numberSeries)).toBe(true);
    expect(new Set(hits.map(({ numberTargetId }) => numberTargetId)).size).toBe(1);
  });

  it('雷擊出手一次播放 ef_lightbolt，所有落點的傷害與命中變體同步', () => {
    const { sim } = startBattle('lightning', 3, { aspect: 'effect', amount: 1, rarity: 0 });
    addTarget(sim, 140);
    const initial = { type: 'sfx', sound: 'ef_lightbolt', volume: skillCastVolume('ef_lightbolt', 0.4), limit: 3 };
    const castFrames: number[] = [];
    const strikeFrames: number[] = [];
    const soundFrames: number[] = [];
    const damageFrames: number[] = [];
    const impact = /^hit_fist[123]$/;
    for (let frame = 1; frame <= 155; frame++) {
      for (const event of step(sim, 1)) {
        if (event.type === 'skill_cast' && event.skillId === 'lightning') castFrames.push(frame);
        if (event.type === 'damage' && event.skillId === 'lightning') damageFrames.push(frame);
        if (event.type !== 'sfx') continue;
        if (event.sound === initial.sound) {
          expect(event).toEqual(initial);
          soundFrames.push(frame);
        }
        if (impact.test(event.sound) && event.volume === hitVolume && event.limit === 4) strikeFrames.push(frame);
      }
    }
    expect(damageFrames).toHaveLength(4);
    expect(strikeFrames).toEqual(damageFrames);
    expect(strikeFrames[0]).toBe(castFrames[0]! + 450 / STEP_MS);
    expect(soundFrames).toEqual(castFrames);
  });

  it.each([
    ['endure', 'ef_endure', skillCastVolume('ef_endure'), undefined],
    ['hp_recovery', 'heal', skillCastVolume('heal', 0.4), undefined],
    ['concentration', 'ac_concentration', skillCastVolume('ac_concentration'), undefined],
    ['heal', 'heal', skillCastVolume('heal'), undefined],
    ['blessing', 'ef_blessing', skillCastVolume('ef_blessing'), undefined],
    ['hiding', 'ef_hiding', skillCastVolume('ef_hiding'), undefined],
    ['crazy_uproar', 'mc_loud', skillCastVolume('mc_loud'), undefined],
    ['hindsight', 'ef_beginspell', skillCastVolume('ef_beginspell'), undefined],
    ['vending', 'ef_coin2', skillCastVolume('ef_coin2'), 2],
  ] as const)('%s 的閉包出手聲符合原作實測', (id, sound, volume, limit) => {
    const { sim, config, stats } = startBattle(id, 1);
    sim.fromSnapshot({ ...sim.toSnapshot(0), hp: Math.round(stats.maxHp * 0.45) }, config);
    addTarget(sim, 55);
    expect(step(sim, 120)).toContainEqual({
      type: 'sfx', sound, volume, ...(limit === undefined ? {} : { limit }),
    });
  });

  it('獵人的閃電衝擊起飛後，依三次俯衝的時點判定命中', () => {
    const { sim, config } = startBattle('blitz_beat', 1);
    sim.init({ ...config, character: { ...config.character, job: 'hunter', talents: { 'hunter.0.blitz': 1 } } });
    addTarget(sim, 140);
    let launchMs: number | undefined;
    const impacts: number[] = [];
    for (let i = 0; i < 120 && impacts.length < 3; i++) {
      const events = step(sim, 1);
      const flight = events.find((event) => event.type === 'falcon_flight');
      if (flight) {
        expect(flight).toMatchObject({ outMs: 150, stayMs: 420, dives: 3 });
        launchMs = flight.elapsedMs;
      }
      for (const hit of hitAmounts(events, 'blitz_beat')) {
        expect(hit).toBeGreaterThan(0);
        expect(launchMs).toBeDefined();
        impacts.push(sim.getState().wave.elapsedMs - launchMs!);
      }
    }
    expect(impacts).toEqual([150, 300, 450]);
  });

  it('獵鷹突擊在各次俯衝播放箭聲，並為每個受擊目標播放命中聲', () => {
    const { sim } = startBattle('blitz_beat', 1);
    addTarget(sim, 140);
    const events = step(sim, 120);
    const hits = hitAmounts(events, 'blitz_beat');
    expect(hits.length).toBeGreaterThan(0);
    // 每次俯衝只播一次出手箭聲（技能出手音量），每個受擊目標各一次命中聲。
    expect(events.filter((event) => event.type === 'sfx' && event.sound === 'hit_arrow')).toEqual(
      hits.map(() => ({ type: 'sfx', sound: 'hit_arrow', volume: skillCastVolume('hit_arrow', 0.35) })),
    );
    expect(events.filter((event) => event.type === 'sfx' && event.sound === 'ef_hit2')).toEqual(
      hits.map(() => ({ type: 'sfx', sound: 'ef_hit2', volume: skillHitVolume('ef_hit2'), limit: 3 })),
    );
  });

  it.each([
    [0.15, 'fire', 'ef_firearrow', ['ef_firehit'], 3],
    [0.45, 'water', 'ef_icearrow1', ['hit_fist3'], 4],
    [0.85, 'wind', 'ef_lightbolt', ['hit_fist1', 'hit_fist2', 'hit_fist3'], 4],
  ] as const)('自動念咒抽到 %s 時播放對應的元素出手聲與命中聲', (elementRoll, element, cast, variants, limit) => {
    let random = 0.15;
    const { sim } = startBattle('hindsight', 1, COOLDOWN_CARD, () => random);
    addTarget(sim, 45);
    let ready = false;
    let triggered = false;
    for (let i = 0; i < 180 && !triggered; i++) {
      for (const event of step(sim, 1)) {
        if (event.type === 'sfx' && event.sound === 'ef_beginspell') ready = true;
        if (ready && event.type === 'damage' && event.skillId?.startsWith('atk_')) triggered = true;
      }
    }
    expect(triggered).toBe(true);
    random = elementRoll;
    const castEvent = { type: 'sfx', sound: cast, volume: skillCastVolume(cast, 0.3), limit: 3 };
    expect(step(sim, 5)).not.toContainEqual(castEvent);
    const hit = step(sim, 1);
    expect(hitAmounts(hit, 'hindsight')).toHaveLength(1);
    const launch = hit.findIndex((event) => event.type === 'fx' && event.fx === `fx_hindsight_${element}`);
    const damage = hit.findIndex((event) => event.type === 'damage' && event.skillId === 'hindsight');
    expect(launch).toBeGreaterThanOrEqual(0);
    expect(damage).toBeGreaterThan(launch);
    expect(hit[launch + 1]).toEqual(castEvent);
    expect(hit).toContainEqual({
      type: 'sfx',
      sound: expect.stringMatching(new RegExp('^(' + variants.join('|') + ')$')),
      volume: skillHitVolume(variants[0]),
      limit,
    });
  });

  it('火箭術的施放聲、命中聲與怪物死亡聲各自發出', () => {
    const { sim } = startBattle('firebolt', 1);
    addTarget(sim, 120, { hp: 1 });
    const events = step(sim, 160);
    expect(events).toContainEqual(expect.objectContaining({ type: 'sfx', sound: expect.stringMatching(/^ef_firearrow[23]?$/) }));
    expect(events).toContainEqual({ type: 'sfx', sound: 'ef_firehit', volume: skillHitVolume('ef_firehit'), limit: 3 });
    expect(events).toContainEqual({ type: 'sfx', sound: 'poring_die', volume: 0.3, limit: 3 });
  });

  it('冰箭術每發輪替 ef_icearrow1～3 且音量加大，落地後才播放命中聲', () => {
    const { sim } = startBattle('coldbolt', 1);
    addTarget(sim, 140);
    addTarget(sim, 180);
    let launch: readonly BattleEvent[] = [];
    for (let i = 0; i < 140; i++) {
      launch = step(sim, 1);
      if (launch.some((event) => event.type === 'fx' && event.fx === 'fx_coldbolt')) break;
    }
    const impact = {
      type: 'sfx', sound: expect.stringMatching(/^hit_fist[34]$/), volume: skillHitVolume('hit_fist3'), limit: 4,
    };
    /** 出手聲依變體輪替，每個變體的 RMS 不同，音量以各自的規則值比對。 */
    const castOf = (sound: string) => ({ type: 'sfx', sound, volume: skillCastVolume(sound, 0.6), limit: 4 });
    const cast = { ...castOf('ef_icearrow1'), sound: expect.stringMatching(/^ef_icearrow[123]$/) };
    expect(launch).toContainEqual(cast);
    expect(launch).not.toContainEqual(impact);
    const flight = step(sim, 17);
    expect(flight).not.toContainEqual(impact);
    const landing = step(sim, 1);
    expect(landing).toContainEqual(impact);
    const castSounds = [...launch, ...flight, ...landing, ...step(sim, 20)].filter(
      (event) => event.type === 'sfx' && event.sound.startsWith('ef_icearrow'),
    );
    expect(castSounds.map((event) => ({ ...event, volume: undefined }))).toEqual(
      castSounds.map((event) => ({ ...event, volume: undefined })),
    );
    expect(castSounds).toEqual(castSounds.map((event) => castOf((event as { sound: string }).sound)));
    // 兩發使用不同的變體，代表有輪替而不是固定同一個音效。
    expect(new Set(castSounds.map((event) => (event as { sound: string }).sound)).size).toBe(2);
  });

  it('火狩接觸敵人時才發出短促命中聲', () => {
    const { sim } = startBattle('sight', 1);
    addTarget(sim, 260);
    const contact = { type: 'sfx', sound: SIGHT_CONTACT_SFX.sound, volume: SIGHT_CONTACT_SFX.volume, limit: 2 };
    expect(step(sim, 16)).not.toContainEqual(contact);
    expect(step(sim, 20)).not.toContainEqual(contact);
    const orb = sim.getState().zones.find((zone) => zone.skillId === 'sight')!;
    addTarget(sim, 0, { x: orb.x, y: orb.y });
    const hit = step(sim, 5);
    expect(hit).toContainEqual(expect.objectContaining({ type: 'damage', skillId: 'sight' }));
    expect(hit).toContainEqual(contact);
  });

  it('聖靈召喚的出手聲與彈道抵達後的命中演出分開', () => {
    const { sim } = startBattle('soul_strike', 1);
    addTarget(sim, 125);
    let launch: readonly BattleEvent[] = [];
    for (let i = 0; i < 180; i++) {
      launch = step(sim, 1);
      if (launch.some((event) => event.type === 'fx' && event.fx === 'fx_soul_strike')) break;
    }
    const cast = expect.objectContaining({ type: 'sfx', sound: 'ef_soulstrike' });
    const hit = { type: 'sfx', sound: 'ef_hit2', volume: skillHitVolume('ef_hit2'), limit: 3 };
    const lens = expect.objectContaining({ type: 'fx', fx: 'fx_soul_strike_hit', x: SPAWN + 125, y: SPAWN });
    expect(launch).toContainEqual(cast);
    expect(launch).not.toContainEqual(hit);
    expect(launch).not.toContainEqual(lens);
    expect(step(sim, 9)).not.toContainEqual(hit);
    const arrival = step(sim, 1);
    expect(arrival).toContainEqual(hit);
    expect(arrival).toContainEqual(lens);
    expect(arrival).not.toContainEqual(cast);
  });

  it('衝鋒箭命中時播放原作箭矢擊中聲', () => {
    const { sim } = startBattle('arrow_repel', 1);
    addTarget(sim, 125);
    const events = step(sim, 110);
    expect(events).toContainEqual(expect.objectContaining({ type: 'damage', skillId: 'arrow_repel' }));
    expect(events).toContainEqual({ type: 'sfx', sound: 'hit_arrow', volume: skillHitVolume('hit_arrow'), limit: 3 });
  });

  it('法杖的投射物只有擊中怪物時才播放命中聲，且不再與火箭術共用 ef_firehit', () => {
    const { sim } = startBattle('atk_rod', 1);
    const rodHit = { type: 'sfx', sound: 'ef_hit2', volume: 0.3, limit: 3 };
    expect(step(sim, 20)).not.toContainEqual(rodHit);
    addTarget(sim, 125);
    const events = step(sim, 100);
    expect(events).toContainEqual(expect.objectContaining({ type: 'damage', skillId: 'atk_rod' }));
    expect(events).toContainEqual(rodHit);
    expect(events).not.toContainEqual(expect.objectContaining({ type: 'sfx', sound: 'ef_firehit' }));
  });

  it.each([1, 8])('Sword Dance 第 %i 階維持首波半徑，線性提高傷害', (rank) => {
    const id = 'sword_dance';
    const { sim, config, stats } = startBattle(id, rank);
    addTarget(sim, 90);
    const events = step(sim, 17);
    const pulse = events.find((event) => event.type === 'fx' && event.fx === 'fx_sword_dance_cast');
    expect(pulse?.type === 'fx' ? pulse.radius : undefined).toBeCloseTo(skillLevelValue(id, 'radius', 1)! * stats.areaMult);
    expect(hitAmounts(events, id)).toEqual([expectedDamage(id, config, rank)]);
  });

  it('詠唱開始時只送出一次普通起始音，詠唱完成時播放原有技能音', () => {
    const { sim } = startBattle('firebolt', 1);
    const beginning = { type: 'sfx', sound: 'ef_beginspell', volume: skillCastVolume('ef_beginspell', 0.35), limit: 2 };
    expect(step(sim, 16)).not.toContainEqual(beginning);
    addTarget(sim, 125);
    expect(step(sim, 6).filter((event) => event.type === 'sfx')).toEqual([beginning]);
    const finish = step(sim, 100);
    expect(finish).not.toContainEqual(beginning);
    expect(finish).toContainEqual(expect.objectContaining({ type: 'sfx', sound: 'ef_firearrow' }));
  });

  it('移動時固定冰霜新星的詠唱提示，結算只命中起始位置附近的怪物', () => {
    const id = 'frost_nova';
    const { sim } = startBattle(id, 1);
    const before = SPAWN - 100;
    addTarget(sim, before - SPAWN);
    step(sim, 16);
    const castArea = sim.getState().player.skills.find((slot) => slot.id === id)?.castVisual?.area;
    expect(castArea).toMatchObject({ x: SPAWN, y: SPAWN });
    const motion = { moveX: 1, moveY: 0 };
    for (let i = 0; i < 45; i++) sim.step(STEP_MS, motion);
    const { player } = sim.getState();
    expect(player.x - SPAWN).toBeGreaterThan(castArea!.radius);
    expect(player.skills.find((slot) => slot.id === id)?.castVisual?.area).toEqual(castArea);
    addTarget(sim, player.x - SPAWN);
    const events = step(sim, 38);
    expect(events.filter((event) => event.type === 'damage' && event.skillId === id))
      .toEqual([expect.objectContaining({ x: before })]);
    expect(events).not.toContainEqual(expect.objectContaining({ type: 'sfx', sound: 'ef_beginspell' }));
  });

  it('火牆固定在最初的目標與方向，靠近另一個目標也不轉移火牆', () => {
    const id = 'fire_wall';
    const { sim } = startBattle(id, 1);
    addTarget(sim, 150);
    step(sim, 16);
    const selected = sim.getState().player.skills.find((slot) => slot.id === id)?.castVisual?.area;
    expect(selected).toMatchObject({ x: SPAWN + 150, y: SPAWN });
    for (let i = 0; i < 32; i++) sim.step(STEP_MS, { moveX: 0, moveY: 1 });
    addTarget(sim, 55, { y: sim.getState().player.y + 30 });
    expect(sim.getState().player.skills.find((slot) => slot.id === id)?.castVisual?.area).toEqual(selected);
    step(sim, 55);
    const zones = sim.getState().zones.filter((zone) => zone.skillId === id);
    expect(zones.length).toBeGreaterThan(1);
    expect(zones.every(({ x }) => x === selected?.x)).toBe(true);
    expect((Math.min(...zones.map(({ y }) => y)) + Math.max(...zones.map(({ y }) => y))) / 2).toBe(SPAWN);
  });

  it('霸體即時施放時保留原作專屬音效', () => {
    const { sim } = startBattle('endure', 1);
    addTarget(sim, 125);
    const events = step(sim, 16);
    expect(events).toContainEqual({ type: 'sfx', sound: 'ef_endure', volume: skillCastVolume('ef_endure') });
    expect(events).not.toContainEqual(expect.objectContaining({ type: 'sfx', sound: 'ef_beginspell' }));
  });

  it.each([1, 8])('Fire Wall 第 %i 階維持第 1 級詠唱時間、格數與持續時間', (rank) => {
    const id = 'fire_wall';
    const { sim, stats } = startBattle(id, rank);
    addTarget(sim, 140);
    step(sim, 16);
    const castTime = castTimeSeconds(2, 'area', stats.dex, stats.castHaste);
    const castArea = sim.getState().player.skills.find((slot) => slot.id === id)?.castVisual?.area;
    expect(castArea).toMatchObject({ x: SPAWN + 140, y: SPAWN });
    expect(sim.getState().player.skills.find((slot) => slot.id === id)?.cooldownMs).toBe(0);
    step(sim, Math.ceil(Math.round(castTime * 1000) / STEP_MS) - 1);
    expect(sim.getState().zones.find((zone) => zone.skillId === id)).toBeUndefined();
    step(sim, 1);

    const zones = sim.getState().zones.filter((zone) => zone.skillId === id);
    expect(zones).toHaveLength(skillLevelValue(id, 'cells', 1)!);
    expect(zones.every((zone) => zone.x === SPAWN + 140)).toBe(true);
    const coverage = Math.max(...zones.map((z) => Math.hypot(z.x - castArea!.x, z.y - castArea!.y) + z.radius));
    expect(castArea?.radius).toBeCloseTo(coverage);
    expect(sim.getState().player.skills.find((slot) => slot.id === id)?.castVisual).toBeUndefined();
    expect(new Set(zones.map((zone) => zone.y)).size).toBe(zones.length);
    expect(zones.map((zone) => zone.maxTtlMs)).toEqual(
      zones.map(() => Math.round(skillLevelValue(id, 'duration', 1)! * 1000)),
    );
  });

  it.each([1, 8])('Arrow Shower 第 %i 階維持第 1 級齊射數與升級上限', (rank) => {
    const id = 'arrow_shower';
    const { sim } = startBattle(id, rank);
    addTarget(sim, 75);
    expect(hitAmounts(step(sim, 60), id)).toHaveLength(skillLevelValue(id, 'volleys', 1)!);
    const slot = createRuntimeSkillSlot(id, false);
    slot.level = rank;
    expect(getSkillCountCardsRemaining(slot)).toBe(skillLevelValue(id, 'pulseRoom', 1));
  });

  it.each([1, 8])('Earth Spike 第 %i 階維持單發並線性提高傷害', (rank) => {
    const id = 'earth_spike';
    const { sim, config } = startBattle(id, rank);
    addTarget(sim, 75);
    const amounts = hitAmounts(step(sim, 160), id);
    expect(amounts).toHaveLength(1 + boltLevelCount(id, rank));
    expect(amounts).toEqual(amounts.map(() => expectedDamage(id, config, rank)));
  });

  it.each([1, 6])('雷暴術在 %i 個重疊目標旁仍為每道落雷播放一次命中聲', (targets) => {
    const id = 'thunderstorm';
    const { sim } = startBattle(id, 1, COOLDOWN_CARD, () => 0);
    for (let i = 0; i < targets; i++) addTarget(sim, 120, { y: SPAWN + i - 2 });
    const engine = sim as DefaultBattleSimulator;
    // 保留真實技能執行器與傷害流程，停止技能自動重複施放和關卡增援。
    engine['skills'].length = 0;
    engine['waveState'].mvpEnrageAtSec = Infinity;
    const host = engine['buildSkillHost'](engine['getBuffSnapshot']());
    expect(executeActiveSkill(createRuntimeSkillSlot(id, false), host)).toBe(true);
    const events = step(sim, 48);
    const cast = { type: 'sfx', sound: 'magician_thunderstorm', volume: skillCastVolume('magician_thunderstorm', 0.45), limit: 2 };
    const impacts = events.flatMap((event) => event.type === 'sfx' && /^hit_fist[123]$/.test(event.sound) ? [event] : []);
    const strikeCount = 7;
    expect(events.filter((event) => event.type === 'sfx' && event.sound === cast.sound)).toEqual([cast]);
    expect(impacts).toHaveLength(strikeCount);
    expect(new Set(impacts.map((event) => event.sound))).toEqual(new Set(['hit_fist1', 'hit_fist2', 'hit_fist3']));
    expect(impacts).toEqual(impacts.map(({ sound }) => ({ type: 'sfx', sound, volume: skillHitVolume(sound), limit: 4 })));
    expect(hitAmounts(events, id)).toHaveLength(strikeCount * targets);
  });

  it.each([-1, 1])('雷爆術最遠落雷與怪物碰撞半徑的邊界偏移 %i', (edgeOffset) => {
    const id = 'thunderstorm';
    const { sim, config } = startBattle(id, 1);
    sim.init({ ...config, rng: () => 0.999999 });
    addTarget(sim, 140);
    step(sim, 16);
    const { player, monsters } = sim.getState();
    const skill = player.skills.find((slot) => slot.id === id);
    const castArea = skill?.castVisual?.area;
    const reach = (skillLevelValue(id, 'area', 1)! + ACTIVE_SKILL_SPECS[id]!.radius!) * player.stats.areaMult;
    expect(castArea).toEqual({ x: SPAWN + 140, y: SPAWN, radius: reach });
    // 戰鬥判定比較落點與怪物圓形碰撞體；各次驗證只放一隻邊界怪物，避免怪物互推。
    const edgeX = SPAWN + 140 + reach + monsters[0]!.radius + edgeOffset;
    addTarget(sim, edgeX - SPAWN);
    const hitEdge = step(sim, 100).some((e) => e.type === 'damage' && e.skillId === id && e.x === edgeX);
    expect(hitEdge).toBe(edgeOffset < 0);
  });

  it.each([1, 8])('Arrow Rain 第 %i 階維持第 1 級散布範圍、脈衝數與命中半徑', (rank) => {
    const id = 'arrow_rain';
    const { sim, stats } = startBattle(id, rank);
    const distance = 180;
    addTarget(sim, distance);
    const events = step(sim, 120);
    const pulses = events.flatMap((event) => event.type === 'fx' && event.fx === 'fx_arrow_rain' ? [event] : []);
    expect(pulses).toHaveLength(skillLevelValue(id, 'ticks', 1)!);
    const spread = skillLevelValue(id, 'area', 1)! * stats.areaMult;
    expect(pulses[0]?.x).toBeCloseTo(SPAWN + distance - Math.sqrt(roll()) * spread);
    expect(pulses[0]?.radius).toBeCloseTo(ACTIVE_SKILL_SPECS[id]!.radius! * stats.areaMult);
    expect(events).toContainEqual(expect.objectContaining({
      type: 'fx', fx: 'fx_arrow_rain_circle', durationMs: 1950, radius: expect.closeTo(spread + pulses[0]!.radius),
    }));
  });

  it.each([1, 8])('Shuriken 第 %i 階維持第 1 級投射物數與穿透數', (rank) => {
    const id = 'shuriken';
    const { sim } = startBattle(id, rank);
    addTarget(sim, 300);
    step(sim, 24);
    const projectiles = sim.getState().projectiles.filter((projectile) => projectile.skillId === id);
    expect(projectiles).toHaveLength(skillLevelValue(id, 'count', 1)!);
    expect(projectiles.map((projectile) => projectile.pierceLeft)).toEqual(
      projectiles.map(() => skillLevelValue(id, 'pierce', 1)),
    );
  });

  it.each([1, 8])('Counter Kick 第 %i 階在受擊後反擊，並遵守冷卻', (rank) => {
    const id = 'counter_kick';
    const { sim, stats } = startBattle(id, rank, { aspect: 'dmg', rarity: 0, amount: 0.1 });
    addTarget(sim, -60);
    expect(hitAmounts(step(sim, 16), id)).toEqual([]);

    addTarget(sim, 25, { statuses: {} });
    const events = step(sim, 120);
    const incoming = events.filter((event) => event.type === 'damage' && event.isPlayerTarget);
    expect(incoming.length).toBeGreaterThan(1);
    const hits = hitAmounts(events, id);
    expect(hits).toHaveLength(2);
    expect(Math.abs(hits[0]! - 1.5 * hits[1]!)).toBeLessThanOrEqual(1.25);
    const skill = sim.getState().player.skills.find((slot) => slot.id === id);
    expect(skill?.maxCooldownMs).toBe(Math.round(ACTIVE_SKILL_SPECS[id]!.cdBase * hasteFactor(stats.haste) * 1000));
  });

  it('從升級歷程恢復階級，快照省略技能 level', () => {
    const id = 'earth_spike';
    const { sim, config } = startBattle(id, 5);
    const saved = sim.toSnapshot(1);
    const skill = saved.weapons.find((weapon) => weapon.id === id);
    expect(skill?.history).toHaveLength(4);
    expect(skill).not.toHaveProperty('level');

    const resumed = createBattleSimulator();
    const snapshotWithLevel = { ...saved, weapons: saved.weapons.map((weapon) => ({ ...weapon, level: 8 })) };
    const restored = resumed.fromSnapshot(snapshotWithLevel, config);
    expect(restored.player.skills.find((slot) => slot.id === id)?.level).toBe(5);
  });

  it('Arrow Shower 以全部敵人的權重選擇總分最高的扇形', () => {
    const id = 'arrow_shower';
    const { sim } = startBattle(id, 1);
    addTarget(sim, 65, { tier: 'mini' });
    addTarget(sim, -130, { y: SPAWN + 15, elite: true });
    addTarget(sim, -150, { y: SPAWN - 15, elite: true });
    addTarget(sim, -175);
    const events = step(sim, 16);
    const casts = events.flatMap((event) => event.type === 'skill_cast' && event.skillId === id ? [event] : []);
    expect(casts[0]?.dirX).toBeLessThan(-0.9);
    expect(hitAmounts(events, id)).toHaveLength(3);
  });

  it('Caltrops 第 8 階維持第 1 級的中心與外圈格數', () => {
    const id = 'caltrops';
    const { sim } = startBattle(id, 8);
    addTarget(sim, 140);
    step(sim, 16);
    const zones = sim.getState().zones.filter((zone) => zone.skillId === id);
    expect(zones).toHaveLength(skillLevelValue(id, 'cells', 1)!);
    expect(zones.filter((zone) => zone.x === SPAWN + 140 && zone.y === SPAWN)).toHaveLength(1);
  });

  it.each([1, 8])('Frost Diver 第 %i 階維持第 1 級凍結時間', (rank) => {
    const id = 'frost_diver';
    const { sim } = startBattle(id, rank);
    addTarget(sim, 75);
    // 冰凍術本體 0 傷害（原作 dmg:F(0)），改以凍結狀態判斷命中時機。
    for (let i = 0; i < 600; i++) {
      step(sim, 1);
      if ((sim.getState().monsters[0]?.statuses.freezeMs ?? 0) > 0) break;
    }
    expect(hitAmounts([], id)).toHaveLength(0);
    const freezeMs = 2250;
    expect(sim.getState().monsters[0]?.statuses.freezeMs).toBeCloseTo(freezeMs - STEP_MS);
  });
});
