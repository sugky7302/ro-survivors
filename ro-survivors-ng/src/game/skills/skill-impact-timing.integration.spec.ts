import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { JobId } from '../jobs/job.constants';
import { DefaultBattleSimulator } from '../runtime/battle-simulator';
import type { BattleEvent } from '../events/battle-event';
import { createRuntimeSkillSlot, executeActiveSkill } from './skill-executor';

/** 與戰鬥頁面相同的 60 Hz 固定步長。 */
const STEP_MS = 1000 / 60;

/** 限制在單一技能及固定目標，記錄每筆事件的模擬步數。 */
function skillTimeline(
  skillId: string, distance = 60,
  { simultaneousColdBolts = false, displaceAfterFirstArrow = false, additionalTargets = 0 } = {},
) {
  const character = createCharacter({
    name: 'Timing', job: JobId.Archer, slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
  }, { id: 'skill-impact-timing', createdAt: 1, characters: [] });
  const sim = new DefaultBattleSimulator();
  sim.init({
    character: { ...character, equipped: { weapon: 'timing-bow' } },
    stash: normalizeAccountStash({ inventory: [{ uid: 'timing-bow', itemId: 1701, cards: [] }] }),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    isStory: true,
    mapBounds: { width: 2400, height: 2400, spawnX: 1200, spawnY: 1200, isWalkable: () => true },
    testInitialSkills: simultaneousColdBolts ? [] : [skillId],
    // 流星墜落先驗證一次施放。固定抽樣值避免回音插入第一批落點的視窗。
    rng: () => skillId === 'falling_star' ? 0.45 : 0,
  });
  if (skillId === 'arrow_rain' || skillId === 'double_strafe') {
    // 弓普攻共用 hit_arrow。只保留待測技能。
    sim['skills'] = sim['skills'].filter((slot) => slot.id === skillId);
  }
  const monsterId = sim.spawnTestMonster({
    defId: 'poring', x: 1200 + distance, y: 1200, hp: 100_000, statuses: { stunMs: 20_000 },
  });
  for (let i = 0; i < additionalTargets; i++) {
    sim.spawnTestMonster({
      defId: 'poring', x: 1200 + distance, y: 1200 + (i + 1) * 35, hp: 100_000, statuses: { stunMs: 20_000 },
    });
  }
  if (simultaneousColdBolts) {
    const host = sim['buildSkillHost'](sim['getBuffSnapshot']());
    const singleTargetHost = { ...host, findRandomEnemies: (_count: number, reach: number) => host.findRandomEnemies(1, reach) };
    const slot = createRuntimeSkillSlot(skillId, false);
    expect(executeActiveSkill(slot, singleTargetHost)).toBe(true);
    expect(executeActiveSkill(slot, singleTargetHost)).toBe(true);
    host.scheduleAction(100, () => executeActiveSkill(slot, singleTargetHost));
  }
  const timeline: { step: number; event: BattleEvent }[] = [];
  let resolutionStep: number | undefined;
  for (let step = 1; step <= 450; step++) {
    const state = sim.step(STEP_MS, { moveX: 0, moveY: 0 });
    if (resolutionStep === undefined && state.damageLog.some((entry) => entry.skillId === skillId)) {
      resolutionStep = step;
      if (displaceAfterFirstArrow) {
        const target = sim['monsters'].find((monster) => monster.id === monsterId)!;
        target.y += 100;
      }
    }
    for (const event of sim.drainEvents()) timeline.push({ step, event });
  }
  return { timeline, resolutionStep };
}

describe('技能出手與命中時序', () => {
  it('密集雷暴術的目標索引依場上順序結算並略過剛死亡的怪物', () => {
    const character = createCharacter({
      name: 'Storm', job: JobId.Mage, slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
    }, { id: 'storm-target-index', createdAt: 1, characters: [] });
    const sim = new DefaultBattleSimulator();
    sim.init({
      character, stash: normalizeAccountStash({}), stageId: 'prontera',
      difficulty: DEFAULT_DIFFICULTY, isStory: true, rng: () => 0.25,
      mapBounds: { width: 2400, height: 2400, spawnX: 1200, spawnY: 1200, isWalkable: () => true },
    });
    sim['skills'].length = 0;
    const x = 1280;
    const y = 1200;
    for (let i = 0; i < 16; i++) {
      sim.spawnTestMonster({ defId: 'poring', x, y, hp: i % 2 === 0 ? 1 : 100_000, statuses: { stunMs: 20_000 } });
    }
    const alive = sim.getState().monsters.map(({ id }) => id);
    const host = sim['buildSkillHost'](sim['getBuffSnapshot']());
    expect(host.findEnemiesInRadius(x, y, 1).map(({ id }) => id)).toEqual(alive);
    expect(executeActiveSkill(createRuntimeSkillSlot('thunderstorm', false), host)).toBe(true);
    const kills: number[] = [];
    for (let step = 0; step < 75; step++) {
      sim.step(STEP_MS, { moveX: 0, moveY: 0 });
      for (const event of sim.drainEvents()) if (event.type === 'monster_die') kills.push(event.monsterId);
    }
    expect(kills).toEqual(alive.filter((_id, index) => index % 2 === 0));
    expect(host.findEnemyById?.(kills[0]!)).toBeNull();
  });

  it.each([
    { id: 'firebolt', cast: /^ef_firearrow/, hit: /^ef_firehit$/, fx: 'fx_firebolt', hitSteps: 27, damageSteps: 27 },
    { id: 'coldbolt', cast: /^ef_icearrow/, hit: /^hit_fist[34]$/, fx: 'fx_coldbolt', hitSteps: 27, damageSteps: 27 },
    { id: 'lightning', cast: /^ef_lightbolt$/, hit: /^hit_fist[123]$/, fx: 'fx_lightning', hitSteps: 27, damageSteps: 27 },
    { id: 'soul_strike', cast: /^ef_soulstrike$/, hit: /^ef_hit2$/, fx: 'fx_soul_strike', hitSteps: 15, damageSteps: 15 },
    { id: 'thunderstorm', cast: /^magician_thunderstorm$/, hit: /^hit_fist[123]$/, fx: 'fx_thunderstorm', hitSteps: 12, damageSteps: 12 },
    { id: 'meteor_storm', cast: /^meteor$/, hit: /^ef_firehit$/, fx: 'fx_meteor_storm', hitSteps: 18, damageSteps: 18 },
    { id: 'bash', cast: /^ef_bash$/, hit: /^ef_hit2$/, fx: 'fx_bash', hitSteps: 6, damageSteps: 0 },
  ])('$id 先出手，再於指定模擬步數命中', ({ id, cast, hit, fx, hitSteps, damageSteps }) => {
    const { timeline, resolutionStep } = skillTimeline(id);
    const release = timeline.find(({ event }) => event.type === 'skill_cast' && event.skillId === id);
    const releaseSound = timeline.find(({ event }) => event.type === 'sfx' && cast.test(event.sound));
    const impactSound = timeline.find(({ event }) => event.type === 'sfx' && hit.test(event.sound));
    const damage = timeline.find(({ event }) => event.type === 'damage' && event.skillId === id);
    const effect = timeline.find(({ event }) => event.type === 'fx' && event.fx === fx);
    expect(release).toBeDefined();
    const castStep = release!.step;
    expect({
      castSound: releaseSound ? releaseSound.step - castStep : undefined,
      hitSound: impactSound ? impactSound.step - castStep : undefined,
      damageEvent: damage ? damage.step - castStep : undefined,
      damageResolution: resolutionStep === undefined ? undefined : resolutionStep - castStep,
      effect: effect ? effect.step - castStep : undefined,
    }).toEqual({
      castSound: 0,
      hitSound: hitSteps,
      damageEvent: hitSteps,
      damageResolution: damageSteps,
      effect: ['lightning', 'meteor_storm', 'bash'].includes(id) ? hitSteps : 0,
    });
  });

  it.each([
    ['lightning', 'fx_lightning_cloud', 'fx_lightning', 27],
    ['soul_strike', 'fx_soul_strike', 'fx_soul_strike_hit', 15],
  ] as const)('%s 的出手特效早於命中，命中與扣血同一步', (id, startFx, hitFx, flightSteps) => {
    const { timeline } = skillTimeline(id);
    const start = timeline.find(({ event }) => event.type === 'fx' && event.fx === startFx);
    const impact = timeline.find(({ event }) => event.type === 'fx' && event.fx === hitFx);
    const damage = timeline.find(({ event }) => event.type === 'damage' && event.skillId === id);
    expect(start).toBeDefined();
    expect(impact?.step).toBe(start!.step + flightSteps);
    expect(damage?.step).toBe(impact!.step);
  });

  it.each([
    ['bash', 'fx_bash_cast', 'ef_bash', 'fx_bash', 'ef_hit2', 6],
    ['poison_bomb', 'fx_poison_bomb_cast', 'nj_throw', 'fx_poison_bomb', 'ef_venomsplasher', 27],
    ['cart_revolution', 'fx_cart_revolution_cast', undefined, 'fx_cart_revolution', 'ef_magnumbreak', 24],
    ['arrow_rain', 'fx_arrow_rain_circle', 'arrowstorm', 'fx_arrow_rain', 'hit_arrow', 33],
    ['zeny_rain', 'fx_zeny_rain_cast', 'ef_coin2', 'fx_zeny_rain', 'ef_coin', 18],
    ['arcane_shot', 'fx_arcane_shot_cast', 'ef_soulstrike', 'fx_arcane_shot', undefined, 11],
    ['fire_arrow', 'fx_fire_arrow_cast', 'ef_firearrow', 'fx_fire_arrow', undefined, 23],
    ['holy_light', 'fx_holy_light_cast', undefined, 'fx_holy_light', undefined, 6],
  ] as const)('%s 在出手後依原作延遲播放落點效果', (id, startFx, startSound, hitFx, hitSound, delay) => {
    const { timeline } = skillTimeline(id);
    const start = timeline.find(({ event }) => event.type === 'fx' && event.fx === startFx);
    const hit = timeline.find(({ event }) => event.type === 'fx' && event.fx === hitFx);
    expect(start).toBeDefined();
    expect(hit?.step).toBe(start!.step + delay);
    if (startSound) expect(timeline.find(({ event }) => event.type === 'sfx' && event.sound === startSound)?.step)
      .toBe(start!.step);
    if (hitSound) expect(timeline.find(({ step, event }) => step >= start!.step && event.type === 'sfx' && event.sound === hitSound)?.step)
      .toBe(hit!.step);
  });

  it('聖擊在落點播放打擊聲', () => {
    const { timeline } = skillTimeline('holy_smite');
    const impact = timeline.find(({ event }) => event.type === 'fx' && event.fx === 'fx_holy_smite');
    const strike = timeline.find(({ event }) => event.type === 'sfx' && event.sound === 'ef_hit2');
    expect(impact).toBeDefined();
    expect(strike?.step).toBe(impact!.step);
  });

  it('金錢攻擊先播放敲擊，再播放硬幣音效', () => {
    const { timeline } = skillTimeline('mammonite');
    const impact = timeline.find(({ event }) => event.type === 'fx' && event.fx === 'fx_mammonite');
    const strike = timeline.find(({ event }) => event.type === 'sfx' && event.sound === 'ef_hit2');
    const coin = timeline.find(({ event }) => event.type === 'sfx' && event.sound === 'ef_coin2');
    expect(impact).toBeDefined();
    expect(strike?.step).toBe(impact!.step);
    expect(coin?.step).toBe(impact!.step + 2);
  });

  it('冰凍術出手後 33 步才播放冰凍命中特效及音效', () => {
    const { timeline } = skillTimeline('frost_diver');
    const trail = timeline.find(({ event }) => event.type === 'fx' && event.fx === 'fx_frost_diver_trail');
    const impact = timeline.find(({ event }) => event.type === 'fx' && event.fx === 'fx_frost_diver');
    expect(trail?.event).toMatchObject({ x: 1200, y: 1200, targetX: 1260, targetY: 1200, durationMs: 550 });
    expect(impact?.event).toMatchObject({ x: 1260, y: 1200, durationMs: 1000 });
    expect(impact!.step - trail!.step).toBe(33);
    expect(timeline.find(({ event }) => event.type === 'sfx' && event.sound === 'ef_frostdiver')?.step).toBe(trail!.step);
    expect(timeline.find(({ event }) => event.type === 'sfx' && event.sound === 'ef_frostdiver2')?.step).toBe(impact!.step);
  });

  it.each(['thunderstorm', 'lightning', 'soul_strike', 'fire_wall', 'coldbolt'])(
    '%s 傷害歸零當步送出死亡事件，後續段數跳過死亡目標',
    (skillId) => {
      const character = createCharacter({
        name: 'Death timing', job: JobId.Mage, slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
      }, { id: 'death-timing', createdAt: 1, characters: [] });
      const sim = new DefaultBattleSimulator();
      let seed = 240;
      /** 固定亂數種子，重現同一批怪物和技能命中。 */
      const rng = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
      };
      sim.init({
        character, stash: normalizeAccountStash({}), stageId: 'prontera', difficulty: DEFAULT_DIFFICULTY,
        isStory: true, testInitialSkills: [skillId], rng,
        mapBounds: { width: 2400, height: 2400, spawnX: 1200, spawnY: 1200, isWalkable: () => true },
      });
      sim['skills'] = sim['skills'].filter((slot) => slot.id === skillId);
      const positions = skillId === 'thunderstorm' ? [[25, 0], [48, 5], [51, -14]] : [[40, 0]];
      const targets = positions.map(([dx, dy]) => {
        const x = 1200 + dx!;
        const y = 1200 + dy!;
        const id = sim.spawnTestMonster({ defId: 'poring', x, y, hp: 1, statuses: { stunMs: 12000 } });
        if (id === null) throw new Error('測試怪物生成失敗');
        return { x, y, id };
      });
      const killed = new Set<number>();
      for (let step = 0; step < 300; step++) {
        const state = sim.step(STEP_MS, { moveX: 0, moveY: 0 });
        const events = sim.drainEvents();
        for (const target of targets) {
          const damage = events.filter((event) => event.type === 'damage' && event.skillId === skillId &&
            Math.hypot(event.x - target.x, event.y - target.y) < 8);
          const death = events.find((event) => event.type === 'monster_die' && event.monsterId === target.id);
          if (damage.length > 0) {
            expect(killed.has(target.id)).toBe(false);
            expect(damage).toHaveLength(1);
            expect(death).toBeDefined();
            expect(state.monsters.some(({ id }) => id === target.id)).toBe(false);
            killed.add(target.id);
          } else {
            expect(death).toBeUndefined();
          }
        }
      }
      expect(killed.size).toBe(targets.length);
    },
  );

  it('冰箭術同一步每次命中保留拳擊聲，冰聲只播一次', () => {
    const { timeline, resolutionStep } = skillTimeline('coldbolt', 60, { simultaneousColdBolts: true });
    const sounds = timeline.flatMap(({ step, event }) =>
      step === resolutionStep && event.type === 'sfx' ? [event] : [],
    );
    const punch = sounds.filter(({ sound }) => /^hit_fist[34]$/.test(sound));
    expect(punch).toHaveLength(2);
    const ice = timeline.filter(({ event }) => event.type === 'sfx' && event.sound === 'ef_frostdiver2');
    expect(ice).toEqual([resolutionStep!, resolutionStep! + 6].map((step) => ({
      step, event: { type: 'sfx', sound: 'ef_frostdiver2', volume: 0.3, limit: 6 },
    })));
  });

  it.each([10, 150])('二連矢在距離 %s 逐發出手及命中', (distance) => {
    const id = 'double_strafe';
    const { timeline } = skillTimeline(id, distance);
    const release = timeline.find(({ event }) => event.type === 'skill_cast' && event.skillId === id);
    expect(release).toBeDefined();
    const first = timeline.filter(({ step }) => step >= release!.step && step <= release!.step + 12);
    expect(first.filter(({ event }) => event.type === 'fx' && event.fx.startsWith('fx_double_strafe_'))
      .map(({ step }) => step - release!.step)).toEqual([0, 3]);
    expect(first.filter(({ event }) => event.type === 'damage' && event.skillId === id)
      .map(({ step }) => step - release!.step)).toEqual([8, 11]);
    expect(first.filter(({ event }) => event.type === 'sfx' && event.sound === 'hit_arrow')
      .map(({ step }) => step - release!.step)).toEqual([8, 11]);
  });

  it('目標在二連矢首發命中後離開落點，第二發落空且保持靜音', () => {
    const id = 'double_strafe';
    const { timeline, resolutionStep } = skillTimeline(id, 150, { displaceAfterFirstArrow: true });
    expect(resolutionStep).toBeDefined();
    const firstVolley = timeline.filter(({ step }) => step <= resolutionStep! + 4);
    expect(firstVolley.filter(({ event }) => event.type === 'fx' && event.fx.startsWith('fx_double_strafe_'))).toHaveLength(2);
    expect(firstVolley.filter(({ event }) => event.type === 'damage' && event.skillId === id)).toHaveLength(1);
    expect(firstVolley.filter(({ event }) => event.type === 'sfx' && event.sound === 'hit_arrow')).toHaveLength(1);
  });

  it('手推車衝刺 260 ms 後顯示終點塵土', () => {
    const { timeline } = skillTimeline('cart_rush');
    const start = timeline.find(({ event }) => event.type === 'fx' && event.fx === 'fx_cart_rush_travel');
    const end = timeline.find(({ event }) => event.type === 'fx' && event.fx === 'fx_cart_rush_end');
    expect(start?.event).toMatchObject({ durationMs: 260 });
    expect(end?.step).toBe(start!.step + 16);
  });

  it('流星墜落在出手時鎖定各個目標，落點同一步命中', () => {
    const id = 'falling_star';
    const { timeline } = skillTimeline(id, 75, { additionalTargets: 2 });
    const release = timeline.find(({ event }) => event.type === 'skill_cast' && event.skillId === id)!;
    const firstCast = timeline.filter(({ step }) => step >= release.step && step <= release.step + 24);
    expect(firstCast.filter(({ event }) => event.type === 'fx' && event.fx === 'fx_falling_star_cast').map(({ step }) => step))
      .toEqual([release.step, release.step, release.step]);
    expect(firstCast.filter(({ event }) => event.type === 'damage' && event.skillId === id).map(({ step }) => step))
      .toEqual([release.step + 24, release.step + 24, release.step + 24]);
  });

  it.each([
    ['earth_spike', 'fx_earth_spike', 'ef_hit4', 12],
    ['falling_star', 'fx_falling_star_cast', 'meteor', 24],
    ['esma', 'fx_esma_cast', 'ef_soulstrike', 15],
  ] as const)('%s 在出手特效後才結算傷害', (id, fx, cast, delay) => {
    const { timeline } = skillTimeline(id);
    const release = timeline.find(({ event }) => event.type === 'skill_cast' && event.skillId === id);
    const launch = timeline.find(({ event }) => event.type === 'fx' && event.fx === fx);
    const hit = timeline.find(({ event }) => event.type === 'damage' && event.skillId === id);
    expect(launch?.step).toBe(release?.step);
    expect(launch).toBeDefined();
    expect(hit?.step).toBe(launch!.step + delay);
    expect(timeline.find(({ event }) => event.type === 'sfx' && event.sound === cast)?.step).toBe(launch!.step);
    expect(timeline.find(({ step, event }) => step >= launch!.step && event.type === 'sfx' && event.sound === 'ef_hit2')?.step)
      .toBe(hit!.step);
  });
});
