import { expect, it, vi } from 'vitest';
import { createFullTransferSave, previewTransferSave, readTransferSave } from '../saves/transfer';
import { BossAttackController } from '../bosses/controller';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '../characters';
import { parseCosmeticCollection } from '../cosmetics';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { normalizeAccountStash } from '../inventory/account-stash';
import { parsePetCollection } from '../pets';
import { planRunSettlement } from '../progression/run-settlement';
import type { DefaultBattleSimulator } from '../runtime/battle-simulator';
import { decodeRunSnapshot, encodeRunSnapshot, isRunSnapshotV1, type RunSnapshotV1 } from '../saves/run-session';
import { RunMode } from '../saves/run-session/checkpoint';
import { getWorldEntryForStage } from '../stages/world-map.catalog';
import { prepareExpedition } from './expedition/entry';
import { startExpedition } from './expedition/start';
import { clonePracticeConfig, practiceBattleConfig } from './training/practice-config';
import { practiceIntent } from './training/practice-controls';

const character = createCharacter({
  name: 'Hero', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
}, { id: 'hero', createdAt: 1, characters: [] });
const stash = normalizeAccountStash();
const options = { seed: 58, debugEvents: true, walkGrid: null, isWalkable: () => true };
const idle = { moveX: 0, moveY: 0 };

/** 透過特殊副本開局，不依賴世界地圖的解鎖或難度。 */
function nest(saved?: RunSnapshotV1) {
  const config = prepareExpedition({
    character, stash, stageId: 'ant_nest', difficulty: { ...DEFAULT_DIFFICULTY, hp: 3 },
    expandedContent: false, gearScore: 0, resuming: !!saved, useIncense: true,
  })!;
  return startExpedition(config, options, saved).simulator as DefaultBattleSimulator;
}

/** 直接跳到出場前一個模擬步，保留實際的排程、怪物生成與首領行為。 */
function encounter() {
  const sim = nest();
  sim.elapsedMs = 0;
  sim.step(16, idle);
  const boss = sim.monsters.find(m => m.defId === 'maya')!;
  return { sim, boss };
}

/** 檢查完整的跨序列化還原，讓每個實體經過 ID 重新連結。 */
function resume(sim: DefaultBattleSimulator) {
  const saved = sim.toSnapshot(100);
  expect(isRunSnapshotV1(saved)).toBe(true);
  return nest(decodeRunSnapshot(encodeRunSnapshot(saved))!);
}

it('蟻地獄由地圖特殊入口出發，一道連續波次共用原生戰場，蟻后開場就出現', () => {
  expect(getWorldEntryForStage('ant_nest', true)?.mode).toBe('arena');
  const sim = nest();
  expect(sim.config.hunt).toBeUndefined();
  expect(sim.config.useIncense).toBeFalsy();
  expect(sim.difficulty.hp).toBe(DEFAULT_DIFFICULTY.hp);
  expect(sim.waveState.script).toMatchObject({
    stageTier: 3, mapId: 'anthell02', spawnCell: [234, 241], runLengthSec: 900, jobCap: 46,
    jobExpMult: 3.5, charExpMult: 1.5, gemExpMult: 1.3, bosses: [{ id: 'maya', t: 0 }],
  });
  expect(sim.waveState.script.waves.map(w => w.from)).toEqual([0]);
  expect(sim.waveState.script.mixPool).toBeUndefined();
  sim.step(16, idle);
  sim.step(16, idle);
  expect(sim.monsters.filter(m => m.defId === 'maya')).toHaveLength(1);
});

it('首輪六顆卵可被打破，剩餘蟻卵跨讀檔滿八秒才孵化為兵蟻', () => {
  const { sim, boss } = encounter();
  sim.applyRawDamageToMonster(boss, boss.maxHp * 2, false, 'bash');
  sim.step(16, idle);
  expect(boss.hp).toBe(Math.floor(boss.maxHp * 0.66));
  const eggs = sim.monsters.filter(m => m.defId === 'ant_egg');
  expect(eggs).toHaveLength(6);
  for (const egg of eggs) {
    expect(egg).toMatchObject({ summonerId: boss.id, damage: 0, mvpSummon: true });
    expect(Math.hypot(egg.x - boss.x, egg.y - boss.y)).toBeGreaterThanOrEqual(150);
    expect(Math.hypot(egg.x - boss.x, egg.y - boss.y)).toBeLessThanOrEqual(270);
  }
  sim.killMonster(eggs[0]!);
  sim.elapsedMs += 7999;
  const restored = resume(sim);
  restored.updateMonsterBehaviors();
  expect(restored.monsters.filter(m => !m.dead && m.defId === 'ant_egg')).toHaveLength(5);
  restored.elapsedMs++;
  restored.updateMonsterBehaviors();
  restored.removeDeadMonsters();
  expect(restored.monsters.filter(m => m.summonerId === boss.id && m.defId === 'soldier_andre')).toHaveLength(5);
  expect(restored.monsters.some(m => m.defId === 'ant_egg')).toBe(false);
});

it('致命連擊不能越過 66% 與 33%，狂怒換圖並只加成一次，擊倒後只掉一件蟻后專屬裝備', () => {
  const { sim, boss } = encounter();
  const damage = boss.damage;
  const speed = boss.speedMult;
  for (const ratio of [0.66, 0.33]) {
    sim.applyRawDamageToMonster(boss, 1e9, false, 'bash');
    sim.applyRawDamageToMonster(boss, 1e9, false, 'burn');
    expect(boss.hp).toBe(Math.floor(boss.maxHp * ratio));
    sim.step(16, idle);
    sim.elapsedMs += 600;
  }
  const restored = resume(sim);
  const queen = restored.monstersById.get(boss.id)!;
  expect(queen).toMatchObject({ enraged: true, bossPhase: 2, damage: Math.round(damage * 1.3), speedMult: speed * 1.3 });
  expect(restored.getState().monsters.find(m => m.id === queen.id)?.sprite).toBe('maya_enraged');
  restored.step(16, idle);
  expect(queen.damage).toBe(Math.round(damage * 1.3));
  restored.applyRawDamageToMonster(queen, 1e9, false, 'bash');
  expect(queen.dead).toBe(true);
  expect(restored.countBossMinions(queen)).toBe(0);
  expect(restored.charBaseExpGained).toBeGreaterThan(0);
  expect(restored.charJobExpGained).toBeGreaterThan(0);
  expect(restored.mvpsDefeated).toEqual([]);
  expect(restored.pickups.some(p => ['card', 'egg', 'drop', 'jewel'].includes(p.kind))).toBe(false);
  const prizes = restored.pickups.filter(p => p.kind === 'gear');
  expect(prizes).toHaveLength(1);
  expect([2234, 2235, 2615]).toContain(prizes[0]!.itemId);
});

it('訓練場共用產卵與狂怒行為，清除目標會回收蟻群，不產生戰利品或經驗', () => {
  const config = clonePracticeConfig(character, stash, parsePetCollection({}), {}, false);
  const sim = startExpedition(practiceBattleConfig(config), options).simulator as DefaultBattleSimulator;
  expect(practiceIntent(sim, { type: 'challengeMaya' })).toBe('training.maya.queued');
  sim.step(16, idle);
  const queen = sim.monsters.find(m => m.defId === 'maya')!;
  for (let i = 0; i < 2; i++) {
    sim.applyRawDamageToMonster(queen, 1e9, false, 'bash');
    sim.step(16, idle);
    sim.elapsedMs += 600;
  }
  expect(queen.enraged).toBe(true);
  sim.invulnMs = 0;
  sim.hurtPlayer(1e6, queen, true);
  expect(sim.dead).toBe(false);
  expect(sim.hp).toBe(sim.stats.maxHp);
  expect(sim.revivesUsed).toBe(0);
  expect(sim.invulnMs).toBeGreaterThan(0);
  expect(sim.countBossMinions(queen)).toBe(6);
  sim.killMonster(sim.monsters.find(m => m.defId === 'ant_egg')!);
  practiceIntent(sim, { type: 'clearDummies' });
  sim.step(16, idle);
  expect(sim.monsters).toHaveLength(0);
  expect(sim.charBaseExpGained + sim.charJobExpGained).toBe(0);
  expect(sim.pickups).toHaveLength(0);
});

it('巢穴結算只保留 Base 與 Job 經驗，拒絕混入劇情、轉職及獎品', () => {
  const makeUid = vi.fn(() => 'gear');
  const input = {
    characterId: 'hero', roster: [character], stash, pets: parsePetCollection({}),
    cosmetics: parseCosmeticCollection({}), settledIds: new Set<string>(), now: 0, makeUid,
    rewards: { stage: 'ant_nest', win: true, level: 5, kills: 5, baseExp: 2, jobExp: 2, time: 133,
      gear: [{ id: 1104 }], cards: [94147], eggs: [], kafra: 200, mvps: ['maya'], completedStory: 'prt_castle' },
  };
  const result = planRunSettlement({ ...input, mode: RunMode.Expedition })!;
  expect(result.roster).toEqual([{ ...character, exp: character.exp + 2, jobExp: character.jobExp + 2 }]);
  expect(result.stash).toBe(stash);
  expect(makeUid).not.toHaveBeenCalled();
  expect(planRunSettlement({ ...input, mode: RunMode.Training })).toBeUndefined();
});

it('擊倒蟻后才發一件專屬裝備，其餘掉落與卡片仍被忽略', () => {
  const makeUid = vi.fn(() => 'prize');
  const input = {
    characterId: 'hero', roster: [character], stash, pets: parsePetCollection({}),
    cosmetics: parseCosmeticCollection({}), settledIds: new Set<string>(), now: 0, makeUid, mode: RunMode.Expedition,
    rewards: { stage: 'ant_nest', win: true, level: 5, kills: 5, baseExp: 2, jobExp: 2, time: 133,
      gear: [{ id: 1104 }, { id: 2234 }, { id: 2235 }], cards: [94147], eggs: [], kafra: 200, mvps: ['maya'] },
  };
  const won = planRunSettlement(input)!;
  expect(won.stash.inventory).toHaveLength(stash.inventory.length + 1);
  expect(won.stash.inventory.at(-1)).toMatchObject({ itemId: 2234, uid: 'prize' });
  expect(won.stash.cards).toEqual(stash.cards);
  const lost = planRunSettlement({ ...input, rewards: { ...input.rewards, win: false } })!;
  expect(lost.stash).toBe(stash);
});

it('巢穴的兩種本機備份均可回讀，保留首領與召喚者的規則版本', () => {
  const { sim, boss } = encounter();
  sim.applyRawDamageToMonster(boss, 1e9, false, 'bash');
  sim.step(16, idle);
  const key = 'ro-survivors.run.v1.hero';
  const entries = new Map([[key, encodeRunSnapshot(sim.toSnapshot(100))],
    ['ro-survivors.characters.v1', JSON.stringify([character])]] as const);
  const now = new Date(0);
  for (const save of [createFullTransferSave(entries, now), previewTransferSave(entries, now).save]) {
    const restored = readTransferSave(JSON.stringify(save)).data[key];
    expect(isRunSnapshotV1(restored)).toBe(true);
    expect(restored).toMatchObject({ stage: 'ant_nest', bossPhaseRules: 1, bosses: [{ bossPhase: 1 }] });
  }
});

it('六種招式依階段開放，每次例行產卵四顆，衝鋒留下三秒酸液', () => {
  const { boss } = encounter();
  const controller = new BossAttackController();
  controller.reset(58);
  const skills = new Set<string>();
  let nowMs = 120000;
  let acid = false;
  for (const ratio of [1, 0.66, 0.33]) {
    boss.hp = Math.floor(boss.maxHp * ratio);
    for (let i = 0; i < 2000; i++) {
      nowMs += 50;
      const summons: string[] = [];
      controller.update(boss, {
        nowMs, cadence: 1, gcdMultiplier: 1, bossPhaseRules: 1, allowSummons: true, endless: false,
        bounds: { width: 10000, height: 10000, spawnX: 5000, spawnY: 5000 },
        target: () => ({ x: boss.x + (boss.x > 5000 ? -100 : 100), y: boss.y }),
        emit: e => { if (e.type === 'boss_cast') skills.add(e.nameKey); },
        spawn: id => { summons.push(id); return true; }, hurt: () => {}, spawnBellGuardian: () => undefined,
      });
      if (summons[0] === 'ant_egg') expect(summons.length).toBe(i === 0 && ratio === 0.66 ? 6 : 4);
      if (summons[0] === 'soldier_andre') expect(summons).toHaveLength(3);
      if (controller.view(boss, nowMs)?.bossZones?.some(z => z.style === 'poison' && z.totalMs === 3000)) acid = true;
    }
    if (ratio === 1) {
      expect(skills).toEqual(new Set(['battle.maya.jaws', 'battle.maya.tremor', 'battle.maya.assault', 'battle.maya.guards']));
    } else expect(skills.has('battle.maya.eggs')).toBe(true);
    expect(skills.has('battle.maya.charge')).toBe(ratio === 0.33);
  }
  expect(acid).toBe(true);
});
