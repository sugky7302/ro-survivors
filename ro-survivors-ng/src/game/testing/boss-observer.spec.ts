import { expect, it } from 'vitest';
import { MonsterTier } from '../monsters/monster.constants';
import { DefaultBattleSimulator } from '../runtime/battle-simulator';
import { FIELD_MVP_SEC } from '../stages/first-expedition';
import { observeBoss } from './boss-observer';
import { simulateExpedition } from './expedition-simulation';
import { legacyExpedition } from './legacy-expedition';

it('同時計算有效扣血、溢傷、旁怪、延遲浮字與移動空窗，擊殺後凍結統計', () => {
  const sim = new DefaultBattleSimulator();
  sim.init({ ...legacyExpedition().setup, stageId: 'prontera', firstExpedition: true, bossPhaseRules: undefined });
  const observer = observeBoss(sim);
  sim.elapsedMs = FIELD_MVP_SEC * 1000;
  const point = { x: sim.playerX + 180, y: sim.playerY, hp: 100 };
  const main = sim.spawnTestMonster({ ...point, defId: 'mastering', tier: MonsterTier.Mvp })!;
  const add = sim.spawnTestMonster({ ...point, defId: 'poring' })!;
  const boss = sim.monstersById.get(main)!;
  observer.tick();
  sim.applyRawDamageToMonster(boss, 25, false, 'bash', undefined, undefined, undefined, 200);
  sim.applyRawDamageToMonster(sim.monstersById.get(add)!, 20, false, 'bash');
  sim.incomingDamage.record({ kind: 'melee', monsterId: 'poring' }, 5);
  sim.moving = true;
  sim.elapsedMs += 1500;
  observer.tick();
  sim.applyRawDamageToMonster(boss, 200, false, 'firebolt');
  sim.elapsedMs += 3000;
  observer.tick();
  expect(observer.finish().fight).toMatchObject({
    durationMs: 1500, hits: 2, damage: 100, total: 120, remaining: 0, maxHp: 100,
    skills: { bash: 25, firebolt: 75 }, longestMs: 1500, idleMs: 1500, chaseMs: 1500,
    received: [{ source: { kind: 'melee', monsterId: 'poring' }, lost: 5 }],
  });
});

it('未遇到首領時僅保留實際致死來源，拒絕非首圖排程', () => {
  const { first, setup } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  sim.init(setup);
  const observer = observeBoss(sim);
  const source = { kind: 'status', statusId: 'poison' } as const;
  sim.incomingDamage.markFatal(source, 8);
  expect(observer.finish()).toEqual({ fatal: { source, damage: 8 }, fight: null });
  expect(() => simulateExpedition({ ...setup, character: first, stageId: 'prontera' }, { traceBoss: true }))
    .toThrow('首領對照');
});

it('啟用觀察後種子、出牌、獎勵及結果不變，未命中尾段也計入空窗', { timeout: 60000 }, () => {
  const { setup, first } = legacyExpedition();
  const config = { ...setup, character: { ...first, level: 5000,
    stats: { ...first.stats, vit: 5000 } }, seed: 42, stageId: 'prontera', firstExpedition: true };
  const options = { stepMs: 50, steer: true };
  const original = simulateExpedition(config, options);
  const traced = simulateExpedition(config, { ...options, traceBoss: true });
  expect({ ...traced, bossTrace: undefined }).toEqual(original);
  const fight = traced.bossTrace?.fight;
  expect(fight).toBeTruthy();
  expect(fight!.damage + fight!.remaining).toBe(fight!.maxHp);
  expect(fight!.longestMs).toBeGreaterThan(0);
  expect(fight!.idleMs).toBeLessThanOrEqual(fight!.durationMs);
});

it('致死當步仍計入已發出的攻擊，後續死亡動畫不延長戰鬥', () => {
  const sim = new DefaultBattleSimulator();
  sim.init({ ...legacyExpedition().setup, stageId: 'prontera', firstExpedition: true });
  const observer = observeBoss(sim);
  sim.elapsedMs = FIELD_MVP_SEC * 1000;
  const id = sim.spawnTestMonster({ defId: 'mastering', tier: MonsterTier.Mvp,
    x: sim.playerX + 30, y: sim.playerY, hp: 100 })!;
  observer.tick();
  sim.elapsedMs += 1200;
  sim.dead = true;
  sim.applyRawDamageToMonster(sim.monstersById.get(id)!, 55, false, 'atk_rod');
  observer.tick();
  sim.elapsedMs += 1500;
  observer.tick();
  expect(observer.finish().fight).toMatchObject({ hits: 1, damage: 55, remaining: 45, durationMs: 1200, idleMs: 1200 });
});

it('技能明細保留入場等級與未命中的出手，分開計算旁怪、分段及溢傷', () => {
  const sim = new DefaultBattleSimulator();
  sim.init({ ...legacyExpedition().setup, stageId: 'prontera', firstExpedition: true, bossPhaseRules: undefined });
  const observer = observeBoss(sim, { skills: true });
  const basic = sim.skills[0]!;
  const initialLevel = basic.level;
  observer.cast(basic.id);
  sim.elapsedMs = FIELD_MVP_SEC * 1000;
  const point = { x: sim.playerX + 130, y: sim.playerY, hp: 100 };
  const main = sim.spawnTestMonster({ ...point, defId: 'mastering', tier: MonsterTier.Mvp })!;
  const add = sim.spawnTestMonster({ ...point, defId: 'poring' })!;
  observer.tick();
  basic.level++;
  observer.cast('missed');
  observer.cast(basic.id);
  sim.applyRawDamageToMonster(sim.monstersById.get(add)!, 20, false, basic.id);
  sim.applyRawDamageToMonster(sim.monstersById.get(main)!, 30, false, basic.id);
  sim.applyRawDamageToMonster(sim.monstersById.get(main)!, 90, false, basic.id);
  sim.elapsedMs += 50;
  observer.tick();
  observer.cast(basic.id);
  expect(observer.finish()).toMatchObject({ breakdown: {
    [basic.id]: { runLevel: initialLevel, bonusLevel: 0, casts: 1, hits: 2, damage: 100, otherDamage: 20 },
    missed: { casts: 1, hits: 0, damage: 0 },
  } });
});
