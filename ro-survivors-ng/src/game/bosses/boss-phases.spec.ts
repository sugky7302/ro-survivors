import { expect, it } from 'vitest';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '../characters';
import { DEFAULT_DIFFICULTY } from '../difficulty';
import { normalizeAccountStash } from '../inventory/account-stash';
import { prepareExpedition } from '../modes/expedition/entry';
import { startExpedition } from '../modes/expedition/start';
import { MonsterTier } from '../monsters/monster.constants';
import type { DefaultBattleSimulator } from '../runtime/battle-simulator';
import { decodeRunSnapshot, encodeRunSnapshot, isRunSnapshotV1, type RunSnapshotV1 } from '../saves/run-session';
import { activateBossFury, captureBossPhase, limitBossDamage, restoreBossPhase } from './boss-phases';

const character = createCharacter({
  name: 'Hero', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
}, { id: 'hero', createdAt: 1, characters: [] });
const options = { seed: 731, debugEvents: true, walkGrid: null, isWalkable: () => true };
const idle = { moveX: 0, moveY: 0 };

/** 走正式狩獵入口，讓讀檔覆寫新局的規則版本。 */
function hunt(snapshot?: RunSnapshotV1) {
  const config = prepareExpedition({
    character, stash: normalizeAccountStash(), stageId: 'prontera', difficulty: DEFAULT_DIFFICULTY,
    expandedContent: false, resuming: false, gearScore: 0,
  })!;
  return startExpedition(config, options, snapshot).simulator as DefaultBattleSimulator;
}

/** 固定首領血量與位置，以免自動普攻干擾門檻測試。 */
function spawn(sim: DefaultBattleSimulator, defId = 'kraken') {
  const id = sim.spawnTestMonster({
    defId, x: sim.playerX + 450, y: sim.playerY, hp: 101, bornAtSec: 0, tier: MonsterTier.Mvp,
  })!;
  return sim.monstersById.get(id)!;
}

/** 經過實際序列化，避免沿用原局的物件參照。 */
function resume(sim: DefaultBattleSimulator) {
  return hunt(decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(100)))!);
}

it('爆發與同幀持續傷害共用血量下限，續玩只召喚一次，保護期按剩餘時間還原', () => {
  const sim = hunt();
  const first = spawn(sim);
  sim.damageMonsterWithPipeline({ monster: first, rawDamage: 1e6, skillId: 'bash', isBasic: false,
    element: 'neutral', fromX: sim.playerX, fromY: sim.playerY });
  sim.applyRawDamageToMonster(first, 500, false, 'poison', undefined, 'poison');
  expect(first.hp).toBe(50);
  expect(sim.drainEvents().filter(e => e.type === 'damage').map(e => e.amount)).toEqual([51]);
  const pending = resume(sim);
  const boss = pending.monstersById.get(first.id)!;
  pending.step(16, idle);
  expect(boss.bossPhase).toBe(1);
  expect(pending.countBossMinions(boss)).toBe(5);
  pending.step(40, idle);
  const saved = pending.toSnapshot(101);
  expect(saved.bosses[0]?.['guardLeftMs']).toBe(560);
  const restored = resume(pending);
  const current = restored.monstersById.get(first.id)!;
  expect(restored.countBossMinions(current)).toBe(5);
  restored.elapsedMs += 559;
  restored.applyRawDamageToMonster(current, 1000, false, 'burn', undefined, 'burn');
  expect(current.hp).toBe(50);
  restored.elapsedMs++;
  current.hp = 101;
  restored.applyRawDamageToMonster(current, 60, false, 'hit');
  restored.step(16, idle);
  expect(current.hp).toBe(41);
  expect(restored.countBossMinions(current)).toBe(5);
  restored.applyRawDamageToMonster(current, 1000, false, 'hit');
  expect(current.dead).toBe(true);
  expect(restored.countBossMinions(current)).toBe(0);
  expect(restored.kills).toBe(1);
});

it('兩道必要門檻依序執行，重複命中無法越過尚未啟動的階段', () => {
  const sim = hunt();
  const boss = spawn(sim, 'kobold_leader');
  for (const [index, hp] of [60, 30].entries()) {
    sim.applyRawDamageToMonster(boss, 999, false, 'hit');
    sim.applyRawDamageToMonster(boss, 999, false, 'hit');
    expect(boss.hp).toBe(hp);
    sim.step(16, idle);
    expect(boss.bossPhase).toBe(index + 1);
    sim.elapsedMs += 600;
  }
  sim.applyRawDamageToMonster(boss, 999, false, 'hit');
  expect(boss.dead).toBe(true);
});

it('階段召喚只填滿自己的剩餘名額，離場時不影響其他首領', () => {
  const sim = hunt();
  const owner = spawn(sim);
  const other = spawn(sim);
  for (const boss of [owner, other]) {
    for (let i = 0; i < 6; i++) sim.spawnBossMinion('kraken_leg', boss.x, boss.y, boss.tier, boss.id);
  }
  sim.applyRawDamageToMonster(owner, 999, false, 'hit');
  sim.step(16, idle);
  expect(sim.countBossMinions(owner)).toBe(8);
  owner.dead = true;
  sim.removeDeadMonsters();
  expect(sim.countBossMinions(owner)).toBe(0);
  expect(sim.countBossMinions(other)).toBe(6);
  expect(sim.kills).toBe(0);
  expect(sim.spawnBossMinion('kraken_leg', owner.x, owner.y, owner.tier, owner.id)).toBe(false);
});

it('巴風特的召喚物強化三倍，野生同種及經驗不變，續玩不重複放大', () => {
  const sim = hunt();
  const owner = spawn(sim, 'baphomet');
  const wild = sim.spawnMonsterMinion('baphomet_jr', owner.x, owner.y, 1)!;
  expect(sim.spawnBossMinion('baphomet_jr', owner.x, owner.y, owner.tier, owner.id)).toBe(true);
  const minion = sim.monsters.find(m => m.summonerId === owner.id)!;
  const expected = { damage: wild.damage * 3, baseDamage: wild.damage * 3, hp: wild.hp * 3, exp: wild.exp };
  expect(minion).toMatchObject(expected);
  expect(resume(sim).monstersById.get(minion.id)).toMatchObject(expected);
});

it('高階狩獵首領半血狂暴只觸發一次，普通怪及低階區域不套用', () => {
  const sim = hunt();
  const boss = spawn(sim, 'baphomet');
  const before = { damage: boss.damage, baseDamage: boss.baseDamage, speed: boss.speedMult };
  const normal = sim.spawnMonsterMinion('poring', boss.x, boss.y, 1)!;
  expect(limitBossDamage(normal, 999, 0, 'test', 4)).toBe(999);
  expect(limitBossDamage(boss, 999, 0, 'test', 3)).toBe(999);
  boss.hp -= limitBossDamage(boss, 999, 0, 'test', 4);
  expect(boss.hp).toBe(50);
  expect(activateBossFury(boss, 4, 0)).toBe(true);
  const saved = captureBossPhase(boss, 125);
  restoreBossPhase(boss, saved, 1000, 4);
  expect(activateBossFury(boss, 4, 1000)).toBe(false);
  expect(boss).toMatchObject({ damage: before.damage * 2, baseDamage: before.baseDamage * 2, speedMult: before.speed * 2 });
  expect(limitBossDamage(boss, 999, 1474, 'test', 4)).toBe(0);
  expect(limitBossDamage(boss, 999, 1475, 'test', 4)).toBe(999);
});

it('舊狩獵存檔保持原有擊殺規則，未知版本不讀取', () => {
  const sim = hunt();
  const saved = sim.toSnapshot(100);
  expect(saved.bossPhaseRules).toBe(1);
  expect(isRunSnapshotV1({ ...saved, bossPhaseRules: 2 })).toBe(false);
  const old = hunt({ ...saved, bossPhaseRules: undefined });
  const boss = spawn(old);
  old.applyRawDamageToMonster(boss, 999, false, 'hit');
  expect(boss.dead).toBe(true);
  expect(old.toSnapshot(101).bossPhaseRules).toBeUndefined();
});

it('只剩一點最大血量的必要階段可以啟動並正常結束', () => {
  const sim = hunt();
  const boss = spawn(sim);
  boss.hp = boss.maxHp = 1;
  sim.applyRawDamageToMonster(boss, 10, false, 'hit');
  sim.step(16, idle);
  expect(boss.bossPhase).toBe(1);
  const saved = sim.toSnapshot(10);
  expect(isRunSnapshotV1({ ...saved, bosses: [{ ...saved.bosses[0], guardLeftMs: 601 }] })).toBe(false);
  sim.elapsedMs += 600;
  sim.applyRawDamageToMonster(boss, 10, false, 'hit');
  expect(boss.dead).toBe(true);
});

it('有主的卵在續玩後孵化，子代仍由同一首領回收', () => {
  const sim = hunt();
  const boss = spawn(sim);
  expect(sim.spawnBossMinion('thief_bug_egg', boss.x, boss.y, boss.tier, boss.id)).toBe(true);
  sim.elapsedMs = 14999;
  const restored = resume(sim);
  const owner = restored.monstersById.get(boss.id)!;
  restored.updateMonsterBehaviors();
  expect(restored.monsters.find(m => m.summonerId === owner.id)?.defId).toBe('thief_bug_egg');
  restored.elapsedMs++;
  restored.updateMonsterBehaviors();
  restored.removeDeadMonsters();
  expect(restored.countBossMinions(owner)).toBe(1);
  expect(restored.monsters.find(m => m.summonerId === owner.id)).toMatchObject({ defId: 'thief_bug', mvpSummon: true });
  restored.killMonster(owner);
  expect(restored.countBossMinions(owner)).toBe(0);
});

it('以第四階關卡樣本驗證狂暴會撤銷待命中的攻擊，保護結束後恢復一般冷卻計時', () => {
  const sim = hunt();
  const boss = spawn(sim, 'baphomet');
  // 正式第四階地圖尚未上架，僅替換本局的腳本副本。
  Object.assign(sim.waveState, { script: { ...sim.waveState.script, stageTier: 4 } });
  boss.rangedImpact = { x: sim.playerX, y: sim.playerY, radius: 30, remainingMs: 5 };
  boss.attackCooldownMs = 100;
  sim.applyRawDamageToMonster(boss, 1000, false, 'hit');
  expect(boss).toMatchObject({ hp: 50, tierFury: true, rangedImpact: undefined });
  sim.step(16, idle);
  expect(boss.attackCooldownMs).toBe(100);
  sim.elapsedMs = 600;
  sim.step(16, idle);
  expect(boss.attackCooldownMs).toBe(68);
});

it('月夜貓的鐘聲腳本可跨保護期續玩，等待敲鐘時仍不能受傷', () => {
  const sim = hunt();
  const boss = spawn(sim, 'moonlight');
  sim.applyRawDamageToMonster(boss, 999, false, 'hit');
  expect(boss.hp).toBe(66);
  sim.step(16, idle);
  expect(boss.bossPhase).toBe(1);
  const restored = resume(sim);
  const current = restored.monstersById.get(boss.id)!;
  restored.elapsedMs += 601;
  restored.applyRawDamageToMonster(current, 999, false, 'hit');
  expect(current.hp).toBe(66);
  expect(restored.toSnapshot(100).bosses[0]?.['moonBell']).toBeDefined();
});
