import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { DEFAULT_CHARACTER_LOOK, createCharacter, initialStats } from '@entities/character';

import { EMPTY_BUFF_SNAPSHOT } from './damage-pipeline';
import { ACTIVE_SKILL_SPECS, PASSIVE_SKILL_SPECS } from './data/skill-specs.data';
import { computeBattleStats } from './player-init';
import {
  type SkillExecutionHost,
  type SkillTargetRef,
  applySkillUpgrade,
  computeSkillCooldownMs,
  createRuntimeSkillSlot,
  executeActiveSkill,
  rollSkillUpgrade,
  tickSkillSlot,
} from './skill-executor';

function createMockHost(lowHp = false, doubleChanceOverride?: number) {
  const base = createCharacter(
    { name: 'Mage', job: 'mage', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
    { id: 'skill-test', createdAt: 1, characters: [] },
  );
  const character = {
    ...base,
    stats: { str: 10, agi: 15, vit: 10, int: 25, dex: 20, luk: 10 },
  };
  const computed = computeBattleStats({
    character,
    stash: normalizeAccountStash({}),
    runLevel: 1,
    passives: {},
    runItems: {},
  });

  const target: SkillTargetRef = {
    id: 1,
    defId: 'poring',
    x: 1060,
    y: 1000,
    radius: 22,
    hp: 500,
    maxHp: 500,
    isBoss: false,
    dead: false,
  };

  let directHits = 0;
  let projectiles = 0;
  let zones = 0;
  let buffs = 0;
  let heals = 0;
  let shields = 0;
  const scheduled: Array<() => void> = [];

  const stats =
    doubleChanceOverride !== undefined
      ? { ...computed.stats, doubleChance: doubleChanceOverride }
      : computed.stats;

  const host: SkillExecutionHost = {
    playerX: 1000,
    playerY: 1000,
    playerHp: lowHp ? Math.round(stats.maxHp * 0.4) : stats.maxHp,
    playerMaxHp: stats.maxHp,
    facingX: 1,
    facingY: 0,
    aimX: 1,
    aimY: 0,
    stats,
    derived: computed.derived,
    buffs: EMPTY_BUFF_SNAPSHOT,
    easyMode: false,
    rng: () => 0.4,
    findNearestEnemy: () => target,
    findNearestEnemies: () => [target],
    findEnemiesInRadius: () => [target],
    findRandomEnemies: () => [target],
    dealDirectDamage: () => {
      directHits += 1;
    },
    spawnProjectile: () => {
      projectiles += 1;
    },
    spawnZone: () => {
      zones += 1;
    },
    applyBuff: () => {
      buffs += 1;
    },
    healPlayer: () => {
      heals += 1;
    },
    grantShield: () => {
      shields += 1;
    },
    emitSkillCast: () => {},
    emitFx: () => {},
    emitSfx: () => {},
    scheduleAction: (_delay, fn) => {
      scheduled.push(fn);
    },
  };

  return {
    host,
    stats: computed.stats,
    derived: computed.derived,
    counts: () => ({ directHits, projectiles, zones, buffs, heals, shields, scheduled: scheduled.length }),
  };
}

describe('skill-executor 全 199 技能完整性與執行', () => {
  it('註冊了全部 168 主動技能與 31 被動技能（合計 199 技能）並涵蓋 8 種原型', () => {
    const activeList = Object.values(ACTIVE_SKILL_SPECS);
    const passiveList = Object.values(PASSIVE_SKILL_SPECS);
    expect(activeList.length).toBe(168);
    expect(passiveList.length).toBe(31);
    expect(activeList.length + passiveList.length).toBe(199);

    const archetypes = new Set(activeList.map((s) => s.type));
    expect([...archetypes].sort()).toEqual([
      'aoe',
      'buff',
      'control',
      'multi',
      'orbit',
      'projectile',
      'single',
      'zone',
    ]);
  });

  it('全部 168 個主動與普攻技能皆可無例外成功施放並產生實際戰鬥效果', () => {
    for (const spec of Object.values(ACTIVE_SKILL_SPECS)) {
      const mock = createMockHost(true);
      const slot = createRuntimeSkillSlot(spec.id, spec.tags.includes('basic'));
      const fired = executeActiveSkill(slot, mock.host);
      expect(fired, `skill ${spec.id} (${spec.type}) should fire`).toBe(true);
      const c = mock.counts();
      const totalEffect = c.directHits + c.projectiles + c.zones + c.buffs + c.heals + c.shields;
      expect(totalEffect, `skill ${spec.id} should produce an effect`).toBeGreaterThan(0);
    }
  });

  it('升級系統 rollSkillUpgrade 與 applySkillUpgrade 正確提升等級與冷卻加速', () => {
    const mock = createMockHost();
    const slot = createRuntimeSkillSlot('bash', false);
    const cdBefore = computeSkillCooldownMs(
      slot,
      ACTIVE_SKILL_SPECS['bash']!,
      mock.stats,
      mock.derived,
      EMPTY_BUFF_SNAPSHOT,
      false,
    );

    const up = rollSkillUpgrade(slot, 3, () => 0.3);
    expect(up).not.toBeNull();
    applySkillUpgrade(slot, { aspect: 'cd', rarity: 4, amount: 0.3 });
    expect(slot.level).toBe(2);

    const cdAfter = computeSkillCooldownMs(
      slot,
      ACTIVE_SKILL_SPECS['bash']!,
      mock.stats,
      mock.derived,
      EMPTY_BUFF_SNAPSHOT,
      false,
    );
    expect(cdAfter).toBeLessThan(cdBefore);
  });

  it('詠唱時間與雙重施法回音按步長精確觸發', () => {
    const mock = createMockHost(false, 1);
    const slot = createRuntimeSkillSlot('firebolt', false);
    slot.cooldownMs = 0;

    // 第一步開始詠唱（firebolt castTime = 2s, dex = 20 → 1.6s）
    tickSkillSlot(slot, 50, mock.host);
    expect(slot.castingMs).toBeGreaterThan(0);
    expect(mock.counts().directHits).toBe(0);

    // 推進 2000ms 完成詠唱釋放，同時排入 250ms 雙重施法回音
    tickSkillSlot(slot, 2000, mock.host);
    const afterFirstCast = mock.counts().directHits;
    expect(afterFirstCast).toBeGreaterThan(0);
    expect(slot.echoDelayMs).toBe(250);

    // 再推進 300ms 觸發雙重施法回音
    tickSkillSlot(slot, 300, mock.host);
    expect(mock.counts().directHits).toBeGreaterThan(afterFirstCast);
  });
});
