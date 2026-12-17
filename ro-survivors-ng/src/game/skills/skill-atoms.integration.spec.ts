// @ts-expect-error 核心規格型別未載入 Node.js，測試時使用 Node 的 SHA-256。
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { ACTIVE_SKILL_SPECS } from './skill-specs.catalog';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { JobId } from '../jobs/job.constants';
import { createBattleSimulator } from '../runtime/battle-simulator';
import type { BattleInitConfig } from '../runtime/battle-init';
import type { BattleSimulator } from '../runtime/simulator';

const STEP = 1000 / 60;
const IDLE = { moveX: 0, moveY: 0 };
const IDS = ['firebolt', 'thunderstorm', 'soul_strike', 'blessing', 'summon_flora'] as const;
const PROJECTILES = [
  'acid_terror', 'arrow_vulcan', 'atk_bow', 'atk_gun',
  'atk_instrument', 'atk_rod', 'atk_shuriken', 'axe_boomerang',
  'beast_strafing', 'finger_offensive', 'huuma', 'jupitel_thunder',
  'kunai', 'phantasmic_arrow', 'rapid_shower', 'shield_boomerang',
  'shuriken', 'spear_boomerang', 'triple_action', 'venom_knife',
] as const;
const AREAS = [
  'arrow_shower', 'auto_counter', 'axe_tornado', 'benedictio',
  'brandish_spear', 'combo_finish', 'desperado', 'dissonance',
  'estin', 'flaming_petals', 'frost_nova', 'full_moon_kick',
  'grimtooth', 'heavens_drive', 'lightning_strike', 'lord_of_vermilion',
  'magnus_exorcismus', 'meteor_storm', 'napalm', 'ore_discovery',
  'raid', 'roundhouse', 'rush_quake', 'solar_burst',
  'spread_attack', 'storm_gust', 'tornado_kick',
] as const;
const STRIKES = [
  'asura_strike', 'atk_axe', 'atk_axe2', 'atk_blunt',
  'atk_book', 'atk_fist', 'atk_infused_melee', 'atk_katar',
  'atk_knuckle', 'atk_lance', 'atk_spear', 'atk_sword',
  'atk_twohand', 'atk_whip', 'call_spirits', 'chain_combo',
  'earth_spike', 'envenom', 'estun', 'heel_drop',
  'holy_cross', 'intimidate', 'sonic_blow',
] as const;
const BASIC_STRIKES = STRIKES.filter((skill) => skill.startsWith('atk_'));
const ACTIVE_STRIKES = STRIKES.filter((skill) => !skill.startsWith('atk_'));
const RULE_CASES = [
  { enhanced: false, projectileTargetsRules: false }, { enhanced: false, projectileTargetsRules: true },
  { enhanced: true, projectileTargetsRules: false }, { enhanced: true, projectileTargetsRules: true },
] as const;
const SEEDS = [397, 398, 399, 400, 401, 402, 403, 404, 405, 406] as const;

/** 指定箭術升級的來源及可選敵人數。兩種升級在介面上都可能顯示為目標數。 */
interface BoltTestOptions {
  readonly aspect: 'count' | 'targets';
  readonly multiTargetRules?: boolean;
  readonly enemyCount?: number;
}

/** 以正式模擬器啟動單一技能場景，並保留目標順序和戰鬥亂數。 */
function start(
  skill: string, skillAtomsRules: BattleInitConfig['skillAtomsRules'],
  projectileTargetsRules = true, enhanced = false, seed = 392,
  { near = false, bolt }: { readonly near?: boolean; readonly bolt?: BoltTestOptions } = {},
) {
  const character = createCharacter(
    { name: '原子驗收', job: JobId.Mage, slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'atom-test', createdAt: 1, characters: [] },
  );
  const config: BattleInitConfig = {
    character: { ...character, ...(enhanced && { equipped: { weapon: 'test-rod' } }) },
    stash: normalizeAccountStash(enhanced ? { inventory: [{ uid: 'test-rod', itemId: 1601, cards: [] }] } : {}),
    stageId: 'prontera', difficulty: DEFAULT_DIFFICULTY,
    mapBounds: { width: 2400, height: 2400, spawnX: 1200, spawnY: 1200 },
    isStory: true, seed, testInitialSkills: [{ id: skill, level: 1 }],
    skillAtomsRules, projectileTargetsRules, multiTargetRules: bolt?.multiTargetRules,
    // 閃避、暴擊及傷害浮動不影響目標數的測量。
    ...(bolt && { rng: () => 0.5 }),
  };
  const sim = createBattleSimulator();
  let state = sim.init(config);
  if (bolt) {
    const snapshot = sim.toSnapshot(0);
    state = sim.fromSnapshot({
      ...snapshot,
      weapons: snapshot.weapons.map((weapon) => ({
        ...weapon,
        history: weapon.id === skill ? [
          ...Array.from({ length: 4 }, () => ({ aspect: bolt.aspect, amount: 1, rarity: 0 as const })),
          // 明示六次額外連擊，驗證目標數與發數分離。
          { aspect: 'effect' as const, amount: 6, rarity: 0 as const },
        ] : weapon.history,
      })),
    }, { ...config, multiTargetRules: true });
  } else if (enhanced) {
    const snapshot = sim.toSnapshot(0);
    state = sim.fromSnapshot({
      ...snapshot,
      weapons: snapshot.weapons.map((weapon) => ({ ...weapon, history: [
        { aspect: 'targets', amount: 2, rarity: 0 },
        { aspect: 'count', amount: 2, rarity: 0 },
        { aspect: 'pierce', amount: 1, rarity: 0 },
        { aspect: 'dmg', amount: 0.15, rarity: 0 },
      ] })),
      runItems: [['skill', { item: skill, vals: [1, 1], quality: 1 }]],
    }, config);
  }
  placeTargets(sim, near, bolt?.enemyCount);
  return { sim, state, config };
}

/** 放入固定的試打目標，普攻續玩後可用同一批新遭遇驗證。 */
function placeTargets(sim: BattleSimulator, near: boolean, enemyCount = 5): void {
  for (let i = 0; i < enemyCount; i++) {
    sim.spawnTestMonster({ defId: 'poring', x: (near ? 1230 : 1260) + i * 8, y: 1170 + i * 14,
      hp: 100_000, statuses: { stunMs: 60_000 } });
  }
  sim.drainEvents();
}

/** 計算完整事件雜湊。指定技能時，至少留出首次施放後的波次時間。 */
function trace(sim: BattleSimulator, frames: number, stepMs = STEP, waitForSkill?: string) {
  const digest = createHash('sha256');
  const events = [];
  let limit = waitForSkill ? 600 + frames : frames;
  for (let step = 0; step < limit; step++) {
    sim.step(stepMs, IDLE);
    for (const event of sim.drainEvents()) {
      events.push(event);
      if (waitForSkill && event.type === 'skill_cast' && event.skillId === waitForSkill) {
        limit = step + frames;
        waitForSkill = undefined;
      }
      digest.update(JSON.stringify({ step, event }) + '\n');
    }
  }
  return { sha: digest.digest('hex'), events };
}

/** 依傷害事件的目標識別，檢查單次施放的命中分布與每發傷害。 */
function boltHits(sim: BattleSimulator, skill: string) {
  const { events } = trace(sim, 270);
  expect(events.filter((event) => event.type === 'skill_cast' && event.skillId === skill)).toHaveLength(1);
  const counts = new Map<number, number>();
  const normalDamage = new Set<number>();
  for (const event of events) {
    if (event.type !== 'damage' || event.numberTargetId === undefined) continue;
    counts.set(event.numberTargetId, (counts.get(event.numberTargetId) ?? 0) + 1);
    if (!event.crit) normalDamage.add(event.amount);
  }
  return { perTarget: [...counts.values()], normalDamage };
}

describe('箭術獨立目標數', () => {
  it.each([
    // 4 次升級讓技能到 Lv.5，等級另外多出 2 發。
    ['firebolt', false, 7], ['firebolt', 4, 7], ['coldbolt', false, 8], ['lightning', false, 7],
  ] as const)('%s 的目標 +4 命中不同敵人，每個 9 發（原子版本 %s）', (skill, atoms, targets) => {
    const { sim, state } = start(skill, atoms, true, false, 392, { bolt: { aspect: 'targets', enemyCount: targets } });
    expect(state.multiTargetRules).toBe(true);
    expect(sim.getSkillTooltipStats(skill)?.detail).toContainEqual(
      { labelKey: 'skill.tooltip.targets', value: targets - 2, bonus: 4 },
    );
    // Lv.5 的 2 發加在每個目標的連發數，不增加目標數。
    expect(sim.getSkillTooltipStats(skill)?.detail).toContainEqual(
      { labelKey: 'skill.tooltip.hitsPerTarget', value: 9, bonus: 8 },
    );
    expect(boltHits(sim, skill).perTarget).toEqual(Array<number>(targets - 2).fill(9));
    expect(sim.getState().damageLog.find((entry) => entry.skillId === skill)?.hits).toBe((targets - 2) * 9);
  });

  it.each([false, 1, 2, 3, 4] as const)('舊快照保留單目標，且新局每發傷害相同（原子版本 %s）', (atoms) => {
    const legacy = start('firebolt', atoms, true, false, 392, { bolt: { aspect: 'targets', multiTargetRules: false } });
    expect(legacy.state).toMatchObject({ projectileTargetsRules: true });
    expect(legacy.state.multiTargetRules).toBeUndefined();
    expect(legacy.sim.toSnapshot(0).multiTargetRules).toBeUndefined();
    expect(legacy.sim.getSkillTooltipStats('firebolt')?.detail).toContainEqual(
      { labelKey: 'skill.tooltip.targets', value: 1, bonus: 0 },
    );
    const before = boltHits(legacy.sim, 'firebolt');
    expect(before.perTarget).toEqual([9]);

    const current = start('firebolt', atoms, true, false, 392, { bolt: { aspect: 'targets', enemyCount: 2 } });
    expect(current.sim.toSnapshot(0).multiTargetRules).toBe(1);
    const after = boltHits(current.sim, 'firebolt');
    expect(after.perTarget).toEqual([9, 9]);
    expect(after.normalDamage).toEqual(before.normalDamage);
  });

  it('一般箭術的發數型升級在舊快照仍會增加目標數', () => {
    const { sim } = start('firebolt', 4, true, false, 392, { bolt: { aspect: 'count', multiTargetRules: false, enemyCount: 7 } });
    expect(sim.getSkillTooltipStats('firebolt')?.detail).toContainEqual(
      { labelKey: 'skill.tooltip.targets', value: 5, bonus: 4 },
    );
    expect(boltHits(sim, 'firebolt').perTarget).toEqual(Array<number>(5).fill(9));
  });
});

describe('技能原子化', () => {
  const compatibilityCases = IDS.flatMap((skill) => RULE_CASES.map((rules) => ({ skill, ...rules })));
  it.each(compatibilityCases)(
    '$skill 的同種子事件與舊版一致（強化 $enhanced、投射物規則 $projectileTargetsRules）',
    ({ skill, enhanced, projectileTargetsRules }) => {
      const previous = start(skill, false, projectileTargetsRules, enhanced);
      const next = start(skill, true, projectileTargetsRules, enhanced);
      expect(next.state.skillAtomsRules).toBe(4);
      expect(previous.state.skillAtomsRules).toBeUndefined();
      const a = trace(previous.sim, 660);
      const b = trace(next.sim, 660);
      expect(a.events.some((event) => event.type === 'skill_cast' && event.skillId === skill)).toBe(true);
      expect(b.sha, JSON.stringify({ skill, enhanced, projectileTargetsRules })).toBe(a.sha);
    },
  );

  it.each(IDS)('%s 在施放後中斷，從 JSON 快照續玩得到相同事件', (skill) => {
    const { sim, config } = start(skill, true, true, true);
    let cast = false;
    for (let i = 0; i < 600 && !cast; i++) {
      sim.step(STEP, IDLE);
      cast = sim.drainEvents().some((event) => event.type === 'skill_cast' && event.skillId === skill);
    }
    expect(cast).toBe(true);
    trace(sim, skill === 'summon_flora' ? 26 : 3);
    const encoded = JSON.stringify(sim.toSnapshot(392));
    const resumed = createBattleSimulator();
    resumed.fromSnapshot(JSON.parse(encoded), config);
    resumed.drainEvents();
    const a = trace(sim, 90);
    const b = trace(resumed, 90);
    expect(b.sha).toBe(a.sha);
  });

  it('缺少旗標的快照保留舊技能執行器', () => {
    const { sim, config } = start('firebolt', false);
    const resumed = createBattleSimulator();
    expect(resumed.fromSnapshot(sim.toSnapshot(0), { ...config, skillAtomsRules: true }).skillAtomsRules).toBeUndefined();
    expect(resumed.toSnapshot(0).skillAtomsRules).toBeUndefined();
  });

  it.each(PROJECTILES.flatMap((skill) => SEEDS.flatMap((seed, index) =>
    RULE_CASES.map((rules) => ({ skill, seed, index, ...rules })))))(
    '$skill 的投射物與舊版維持相同事件及順序，種子 $seed，強化 $enhanced，目標規則 $projectileTargetsRules',
    ({ skill, seed, index, enhanced, projectileTargetsRules }) => {
      const stepMs = index % 2 === 0 ? STEP : 2 * STEP;
      const previous = start(skill, false, projectileTargetsRules, enhanced, seed);
      const next = start(skill, 2, projectileTargetsRules, enhanced, seed);
      const a = trace(previous.sim, 240, stepMs);
      const b = trace(next.sim, 240, stepMs);
      expect(a.events.some((event) => event.type === 'skill_cast' && event.skillId === skill)).toBe(true);
      expect(a.events.some((event) => event.type === 'damage' && event.skillId === skill)).toBe(true);
      expect(b.sha, JSON.stringify({ skill, seed, enhanced, stepMs, projectileTargetsRules })).toBe(a.sha);
    },
  );

  it.each(PROJECTILES)('%s 的飛行中投射物從 JSON 快照續玩', (skill) => {
    const { sim, config } = start(skill, 2, true, true);
    let cast = false;
    for (let i = 0; i < 600 && !cast; i++) {
      sim.step(STEP, IDLE);
      cast = sim.drainEvents().some((event) => event.type === 'skill_cast' && event.skillId === skill);
    }
    expect(cast).toBe(true);
    const snapshot = sim.toSnapshot(397);
    const resumed = createBattleSimulator();
    const state = resumed.fromSnapshot(JSON.parse(JSON.stringify(snapshot)), config);
    expect(state.skillAtomsRules).toBe(2);
    expect(state.projectiles.length).toBeGreaterThan(0);
    resumed.drainEvents();
    const continuous = trace(sim, 90);
    expect(continuous.events.some((event) => event.type === 'damage' && event.skillId === skill)).toBe(true);
    expect(trace(resumed, 90).sha).toBe(continuous.sha);
  });

  it('第 392 批的版本 1 快照維持投射物的舊執行器', () => {
    const { sim, config } = start('arrow_vulcan', 1, true, true);
    let cast = false;
    for (let i = 0; i < 600 && !cast; i++) {
      sim.step(STEP, IDLE);
      cast = sim.drainEvents().some((event) => event.type === 'skill_cast' && event.skillId === 'arrow_vulcan');
    }
    expect(cast).toBe(true);
    const snapshot = sim.toSnapshot(397);
    expect(snapshot.skillAtomsRules).toBe(1);
    expect(snapshot.skillAtomState).toBeUndefined();
    const resumed = createBattleSimulator();
    expect(resumed.fromSnapshot(JSON.parse(JSON.stringify(snapshot)), { ...config, skillAtomsRules: 2 }).skillAtomsRules).toBe(1);
  });
  it('版本 2 快照不會切換到範圍原子', () => {
    const { sim, config } = start('meteor_storm', 2);
    const result = trace(sim, 1, STEP, 'meteor_storm');
    expect(result.events.some((event) => event.type === 'skill_cast' && event.skillId === 'meteor_storm')).toBe(true);
    const snapshot = sim.toSnapshot(397);
    expect(snapshot.skillAtomState).toBeUndefined();
    const resumed = createBattleSimulator();
    expect(resumed.fromSnapshot(JSON.parse(JSON.stringify(snapshot)), { ...config, skillAtomsRules: 3 }).skillAtomsRules).toBe(2);
  });

  it.each(AREAS.flatMap((skill) => SEEDS.flatMap((seed, index) =>
    RULE_CASES.map((rules) => ({ skill, seed, index, ...rules })))))(
    '$skill 的範圍波次與舊版維持相同事件及順序，種子 $seed，強化 $enhanced，目標規則 $projectileTargetsRules',
    ({ skill, seed, index, enhanced, projectileTargetsRules }) => {
      const stepMs = index % 2 === 0 ? STEP : 2 * STEP;
      const previous = start(skill, false, projectileTargetsRules, enhanced, seed);
      const next = start(skill, 3, projectileTargetsRules, enhanced, seed);
      const a = trace(previous.sim, 135, stepMs, skill);
      const b = trace(next.sim, 135, stepMs, skill);
      expect(a.events.some((event) => event.type === 'skill_cast' && event.skillId === skill)).toBe(true);
      expect(b.sha, JSON.stringify({ skill, seed, enhanced, stepMs, projectileTargetsRules })).toBe(a.sha);
    },
  );

  it.each(AREAS)('%s 的待結算波次從 JSON 快照續玩', (skill) => {
    const { sim, config } = start(skill, 3, true, true);
    let cast = false;
    for (let i = 0; i < 600 && !cast; i++) {
      sim.step(STEP, IDLE);
      cast = sim.drainEvents().some((event) => event.type === 'skill_cast' && event.skillId === skill);
    }
    expect(cast).toBe(true);
    const snapshot = sim.toSnapshot(397);
    const resumed = createBattleSimulator();
    resumed.fromSnapshot(JSON.parse(JSON.stringify(snapshot)), config);
    resumed.drainEvents();
    const continuous = trace(sim, 120);
    expect(continuous.events.some((event) => event.type === 'damage' && event.skillId === skill)).toBe(true);
    expect(trace(resumed, 120).sha).toBe(continuous.sha);
  });

  it.each([['sonic_blow', 8], ['jupitel_thunder', 12]] as const)(
    '%s 每次扣血只結算一次，拆段只影響浮字', (skill, count) => {
      const { sim } = start(skill, 4, true, false, 397, { near: true });
      let hits = 0;
      for (let i = 0; i < 600 && !hits; i++) {
        sim.step(STEP, IDLE);
        for (const event of sim.drainEvents()) {
          if (event.type !== 'damage' || event.skillId !== skill) continue;
          hits++;
          expect(event.hitCount).toBe(count);
          expect(event.numberTargetId).toBeTypeOf('number');
          expect(event.sumHits).toBeUndefined();
        }
      }
      expect(hits).toBe(1);
      expect(sim.getState().damageLog.find(row => row.skillId === skill)?.hits).toBe(1);
    },
  );

  it('二連矢使用真實命中群組，兩次命中不再拆段', () => {
    const { sim } = start('double_strafe', 4, true, false, 397, { near: true });
    const groups = new Set();
    let hits = 0;
    for (let i = 0; i < 600 && hits < 2; i++) {
      sim.step(STEP, IDLE);
      for (const event of sim.drainEvents()) {
        if (event.type !== 'damage' || event.skillId !== 'double_strafe') continue;
        hits++;
        expect(event.sumHits).toBe(true);
        expect(event.hitCount).toBeUndefined();
        expect(event.numberSeries).toBeDefined();
        groups.add(event.numberSeries);
      }
    }
    expect(hits).toBeGreaterThanOrEqual(2);
    expect(groups.size).toBe(1);
  });

  it.each(['firebolt', 'coldbolt', 'lightning', 'soul_strike', 'pierce', 'holy_cross', 'chain_combo'])(
    '%s 帶連發標籤，多段命中累計浮字', (skill) => {
      expect(ACTIVE_SKILL_SPECS[skill]?.tags).toContain('burst');
    },
  );

  it('版本 3 快照維持單體技能的舊路徑', () => {
    const { sim, config } = start('envenom', 3, true, false, 397, { near: true });
    const result = trace(sim, 1, STEP, 'envenom');
    expect(result.events.some((event) => event.type === 'skill_cast' && event.skillId === 'envenom')).toBe(true);
    const snapshot = sim.toSnapshot(397);
    expect(snapshot.skillAtomState).toBeUndefined();
    const resumed = createBattleSimulator();
    expect(resumed.fromSnapshot(JSON.parse(JSON.stringify(snapshot)), { ...config, skillAtomsRules: 4 }).skillAtomsRules).toBe(3);
  });

  it.each(STRIKES.flatMap((skill) => SEEDS.map((seed, index) => ({ skill, seed, index }))))(
    '$skill 的單體、多段及環繞效果與舊版維持相同事件及順序，種子 $seed',
    ({ skill, seed, index }) => {
      const stepMs = index % 2 === 0 ? STEP : 2 * STEP;
      const enhanced = (index & 2) === 0;
      const projectileTargetsRules = (index & 4) === 0;
      const previous = start(skill, false, projectileTargetsRules, enhanced, seed, { near: true });
      const next = start(skill, 4, projectileTargetsRules, enhanced, seed, { near: true });
      const a = trace(previous.sim, 300, stepMs);
      const b = trace(next.sim, 300, stepMs);
      expect(a.events.some((event) => event.type === 'skill_cast' && event.skillId === skill)).toBe(true);
      expect(a.events.some((event) => event.type === 'damage' && event.skillId === skill)).toBe(true);
      expect(b.sha, JSON.stringify({ skill, seed, enhanced, stepMs, projectileTargetsRules })).toBe(a.sha);
    },
  );

  it.each(ACTIVE_STRIKES)('%s 單體、多段及環繞效果從 JSON 快照續玩', (skill) => {
    const { sim, config } = start(skill, 4, true, true, 397, { near: true });
    let cast = false;
    for (let i = 0; i < 600 && !cast; i++) {
      sim.step(STEP, IDLE);
      cast = sim.drainEvents().some((event) => event.type === 'skill_cast' && event.skillId === skill);
    }
    expect(cast).toBe(true);
    const snapshot = sim.toSnapshot(397);
    const resumed = createBattleSimulator();
    expect(resumed.fromSnapshot(JSON.parse(JSON.stringify(snapshot)), config).skillAtomsRules).toBe(4);
    resumed.drainEvents();
    expect(trace(resumed, 180).sha).toBe(trace(sim, 180).sha);
  });

  it.each(BASIC_STRIKES)('%s 維持普攻續玩規則，讀檔後對下一批怪物的事件一致', (skill) => {
    const hashes = [];
    for (const rules of [false, 4] as const) {
      const { sim, config } = start(skill, rules, true, true, 397, { near: true });
      const cast = trace(sim, 1, STEP, skill);
      expect(cast.events.some((event) => event.type === 'skill_cast' && event.skillId === skill)).toBe(true);
      const snapshot = sim.toSnapshot(397);
      expect(snapshot.skillAtomState).toBeUndefined();
      const resumed = createBattleSimulator();
      expect(resumed.fromSnapshot(JSON.parse(JSON.stringify(snapshot)), config).skillAtomsRules).toBe(rules || undefined);
      expect(resumed.getState().monsters).toHaveLength(0);
      placeTargets(resumed, true);
      const result = trace(resumed, 180);
      expect(result.events.some((event) => event.type === 'damage' && event.skillId === skill)).toBe(true);
      hashes.push(result.sha);
    }
    expect(hashes[1]).toBe(hashes[0]);
  });

});
