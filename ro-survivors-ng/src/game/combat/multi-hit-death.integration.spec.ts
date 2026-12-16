import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';

import { DefaultBattleSimulator } from '../runtime/battle-simulator';
import type { BattleEvent } from '../events/battle-event';
import type { BattleInitConfig } from '../runtime/battle-init';
import { executeActiveSkill } from '../skills/skill-executor';

const ORIGIN = 1200;
const STEP = 1000 / 60;

/** 使用正式模擬器與固定種子，發射完成後才將原目標設成可被首擊擊殺。 */
function runCast(skill: string, { legacy = false, initialHp = 100_000, alternateAfterLaunch }: {
  legacy?: boolean; initialHp?: number; alternateAfterLaunch?: number;
} = {}) {
  const config: BattleInitConfig = {
    character: createCharacter({
      name: '多段測試', slot: 0, job: skill === 'double_strafe' ? 'archer' : 'mage',
      look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
    }, { id: 'multi-death', createdAt: 1, characters: [] }),
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    isStory: true,
    mapBounds: { width: 2800, height: 2800, spawnX: ORIGIN, spawnY: ORIGIN, isWalkable: () => true },
    testInitialSkills: [skill],
    seed: 375,
  };
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  if (legacy) {
    const snapshot = sim.toSnapshot(1);
    Reflect.deleteProperty(snapshot, 'deadTargetMultiHitRules');
    sim.fromSnapshot(snapshot, config);
  }
  expect(sim.applyCheat({ kind: 'skill', id: skill, level: skill === 'double_strafe' ? 1 : 3 })).toBeNull();
  sim['skills'] = sim['skills'].filter((slot) => slot.id === skill);
  // 箭術明示額外兩段，測試出手途中轉移目標，不依賴技能等級。
  const bolt = sim['skills'][0]!;
  if (skill !== 'double_strafe') bolt.mods = { ...bolt.mods, effect: 2 };
  // 等級發數另有專屬測試；這裡固定 1 級，只驗證由卡片提供的三段。
  if (skill !== 'double_strafe') bolt.level = 1;
  const target = sim.spawnTestMonster({
    defId: 'poring', x: ORIGIN + 105, y: ORIGIN, hp: initialHp, statuses: { stunMs: 60_000 },
  })!;
  const alternate = sim.spawnTestMonster({
    defId: 'poring', x: ORIGIN + 455, y: ORIGIN, hp: 100_000, statuses: { stunMs: 60_000 },
  })!;
  const monsters = sim['monstersById'];
  if (alternateAfterLaunch !== undefined) {
    const slot = sim['skills'][0]!;
    sim['skills'].length = 0;
    const host = sim['buildSkillHost'](sim['getBuffSnapshot']());
    expect(executeActiveSkill(slot, host, undefined, host.findEnemyById?.(target)!)).toBe(true);
  }
  const events: BattleEvent[] = [];
  let missiles = 0;
  let deathAt: number | undefined;
  for (let frame = 0; frame < 360; frame++) {
    sim.step(STEP, { moveX: 0, moveY: 0 });
    for (const event of sim.drainEvents()) {
      events.push(event);
      if (event.type === 'skill_cast' && event.skillId === skill) {
        for (const slot of sim['skills']) slot.cooldownMs = 60_000;
      }
      if (event.type === 'fx' && (event.fx.startsWith('fx_double_strafe_') ||
          event.fx === (skill === 'lightning' ? 'fx_lightning_cloud' : 'fx_' + skill))) {
        missiles++;
        if (missiles === 1 && alternateAfterLaunch !== undefined) {
          monsters.get(alternate)!.x = ORIGIN + alternateAfterLaunch;
        }
        if (missiles === (skill === 'double_strafe' ? 2 : 3)) monsters.get(target)!.hp = 1;
      }
      if (event.type === 'monster_die' && event.monsterId === target) deathAt = frame;
    }
    if (deathAt !== undefined && frame - deathAt >= 24) break;
  }
  const hits = events.filter((e) => e.type === 'damage').filter((e) => e.skillId === skill && !e.status);
  const deaths = events.filter((e) => e.type === 'monster_die');
  const result = sim.getState();
  return { hits, deaths, events, missiles, target, alternate, result, snap: sim.toSnapshot(1) };
}

describe('多段技能在目標死亡後的結算', () => {
  it.each(['firebolt', 'coldbolt', 'lightning'])('%s 已出手的後段從落點改打附近的活敵', (skill) => {
    const run = runCast(skill);
    expect(run.deaths).toHaveLength(1);
    expect(run.result.wave.killsByMonster).toEqual({ poring: 1 });
    expect(run.hits.map(({ numberTargetId }) => numberTargetId)).toEqual([run.target, run.alternate, run.alternate]);
    expect(run.result.damageLog.find(({ skillId }) => skillId === skill)).toMatchObject({ kills: 1, hits: 3 });
  });

  it('未出手的後段只在 180 內改選目標，沒有替代目標時取消', () => {
    const distant = runCast('firebolt', { initialHp: 1 });
    expect(distant.hits.map(({ numberTargetId }) => numberTargetId)).toEqual([distant.target]);
    expect(distant.missiles).toBe(1);
    const nearby = runCast('firebolt', { initialHp: 1, alternateAfterLaunch: 240 });
    expect(nearby.hits.map(({ numberTargetId }) => numberTargetId)).toEqual([
      nearby.target, nearby.alternate, nearby.alternate,
    ]);
    expect(nearby.missiles).toBe(3);
  });

  it('舊快照保留舊結算，新局重跑同種子時保留命中與獎勵順序', () => {
    const legacy = runCast('firebolt', { legacy: true });
    expect(legacy.snap.deadTargetMultiHitRules).toBeUndefined();
    expect(legacy.hits.map(({ numberTargetId }) => numberTargetId)).toEqual([legacy.target]);

    const current = runCast('firebolt');
    const replayed = runCast('firebolt');
    expect(current.snap.deadTargetMultiHitRules).toBe(1);
    expect(replayed.events).toEqual(current.events);
    expect(replayed.result.loot).toEqual(current.result.loot);
    expect(replayed.result.pickups).toEqual(current.result.pickups);
    expect(replayed.result.player.exp).toBe(current.result.player.exp);
  });

  it('二連矢次箭只更新既有浮字，沒有第二次傷害與擊殺', () => {
    const run = runCast('double_strafe');
    expect(run.hits).toHaveLength(1);
    expect(run.deaths).toHaveLength(1);
    expect(run.result.damageLog.find(({ skillId }) => skillId === 'double_strafe')).toMatchObject({ kills: 1, hits: 1 });
    expect(run.events.filter(({ type }) => type === 'damage_number_echo')).toHaveLength(1);
    const legacy = runCast('double_strafe', { legacy: true });
    expect(legacy.events.map(({ type }) => type)).not.toContain('damage_number_echo');
    expect(run.result.loot).toEqual(legacy.result.loot);
    expect(run.result.player.exp).toBe(legacy.result.player.exp);
  });
});
