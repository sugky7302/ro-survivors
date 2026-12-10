// @ts-expect-error Angular 規格型別只載入 Vitest，測試時使用 Node 的 SHA-256。
import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import { JobId } from '@entities/job';
import { createBattleSimulator } from './battle-simulator';
import type { BattleInitConfig, BattleSimulator } from './battle-state';

const STEP = 1000 / 60;
const IDLE = { moveX: 0, moveY: 0 };
const IDS = ['firebolt', 'thunderstorm', 'soul_strike', 'blessing', 'summon_flora'] as const;

/** 以正式模擬器啟動單一技能場景，並保留目標順序和戰鬥亂數。 */
function start(skill: string, skillAtomsRules: boolean, projectileTargetsRules = true, enhanced = false) {
  const character = createCharacter(
    { name: '原子驗收', job: JobId.Mage, slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'atom-test', createdAt: 1, characters: [] },
  );
  const config: BattleInitConfig = {
    character: { ...character, ...(enhanced && { equipped: { weapon: 'test-rod' } }) },
    stash: normalizeAccountStash(enhanced ? { inventory: [{ uid: 'test-rod', itemId: 1601, cards: [] }] } : {}),
    stageId: 'prontera', difficulty: DEFAULT_DIFFICULTY,
    mapBounds: { width: 2400, height: 2400, spawnX: 1200, spawnY: 1200 },
    isStory: true, seed: 392, testInitialSkills: [{ id: skill, level: 5 }],
    skillAtomsRules, projectileTargetsRules,
  };
  const sim = createBattleSimulator();
  let state = sim.init(config);
  if (enhanced) {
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
      soulCharge: skill === 'soul_strike' ? 2 : 0,
    }, config);
  }
  for (let i = 0; i < 5; i++) {
    sim.spawnTestMonster({ defId: 'poring', x: 1260 + i * 8, y: 1170 + i * 14,
      hp: 100_000, statuses: { stunMs: 60_000 } });
  }
  sim.drainEvents();
  return { sim, state, config };
}

/** 計算逐步完整事件序列的雜湊，保留同一步的原始順序。 */
function trace(sim: BattleSimulator, frames: number) {
  const digest = createHash('sha256');
  const events = [];
  for (let step = 0; step < frames; step++) {
    sim.step(STEP, IDLE);
    for (const event of sim.drainEvents()) {
      events.push(event);
      digest.update(JSON.stringify({ step, event }) + '\n');
    }
  }
  return { sha: digest.digest('hex'), events };
}

describe('技能原子化', () => {
  it.each(IDS)('%s 的同種子事件與舊版一致', (skill) => {
    for (const enhanced of [false, true]) for (const projectileTargetsRules of [false, true]) {
      const previous = start(skill, false, projectileTargetsRules, enhanced);
      const next = start(skill, true, projectileTargetsRules, enhanced);
      expect(next.state.skillAtomsRules).toBe(true);
      expect(previous.state.skillAtomsRules).toBeUndefined();
      const a = trace(previous.sim, 660);
      const b = trace(next.sim, 660);
      expect(a.events.some((event) => event.type === 'skill_cast' && event.skillId === skill)).toBe(true);
      expect(b.sha, JSON.stringify({ skill, enhanced, projectileTargetsRules })).toBe(a.sha);
    }
  });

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
});
