import { expect, it } from 'vitest';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '../characters';
import { DEFAULT_DIFFICULTY } from '../difficulty';
import { normalizeAccountStash } from '../inventory/account-stash';
import { prepareExpedition } from '../modes/expedition/entry';
import { startExpedition } from '../modes/expedition/start';
import { bossAttackRate } from '../monsters/monster.constants';
import { decodeRunSnapshot, encodeRunSnapshot, type RunSnapshotV1 } from '../saves/run-session';
import { toPublicMonsterState } from '../spawning/wave-spawner';
import type { DefaultBattleSimulator } from './battle-simulator';

const hero = createCharacter({
  name: '探索者', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats(),
}, { id: 'geffen', createdAt: 1, characters: [] });
const idle = { moveX: 0, moveY: 0 };

/** 使用未轉職的角色驗證正式出征資格，避免測試預先取得二轉里程碑。 */
function prepare(gearScore = 490, mvpsDefeated = ['dark_lord'], level = 99) {
  return prepareExpedition({
    stageId: 'geffen_dungeon', gearScore, character: { ...hero, level, mvpsDefeated },
    stash: normalizeAccountStash(), difficulty: DEFAULT_DIFFICULTY, resuming: false, expandedContent: false,
  });
}

/** 走與地圖相同的初始化與讀檔流程，固定種子及無障礙地形。 */
function dungeon(snapshot?: RunSnapshotV1): DefaultBattleSimulator {
  return startExpedition(prepare()!, {
    seed: 77, debugEvents: true, walkGrid: null, isWalkable: () => true,
  }, snapshot).simulator as DefaultBattleSimulator;
}

it('角色等級達到 56 即可進入，沒有 GS、前置 MVP 與進階二轉門檻', () => {
  expect(prepare(490, ['dark_lord'], 55)).toBeNull();
  expect(prepare(0, [], 56)?.hunt?.selection.entryId).toBe('hunt_geffen_dungeon');
  expect(prepare()?.hunt?.selection.entryId).toBe('hunt_geffen_dungeon');
  const { script } = dungeon().waveState;
  expect(script).toMatchObject({ mapId: 'gef_dun01', stageTier: 4, runLengthSec: 720,
    spawnCell: [65, 96], mvpCell: [60, 66], jobCap: 100, jobExpMult: 4, charExpMult: 2.46 });
  expect(script.bosses.map(boss => [boss.id, boss.t])).toEqual([
    ['nightmare_lord', 180], ['mighty_deviruchi', 360], ['doppelganger', 540],
  ]);
});

it.each(['nightmare_lord', 'mighty_deviruchi', 'doppelganger'])('%s 的狂暴與保護期經過兩次存檔仍只生效一次', id => {
  const sim = dungeon();
  const index = sim.waveState.script.bosses.findIndex(boss => boss.id === id);
  sim.waveState.nextBossIndex = index;
  sim.elapsedMs = sim.waveState.script.bosses[index]!.t * 1000;
  sim.step(16, idle);
  const boss = sim.monsters.find(m => m.defId === id)!;
  const { damage, speedMult, maxHp } = boss;
  sim.applyRawDamageToMonster(boss, maxHp * 2, false, 'hit');
  expect(boss.hp).toBe(Math.floor(maxHp / 2));
  sim.elapsedMs += 125;
  let resumed = sim;
  for (let i = 0; i < 2; i++) {
    const saved = decodeRunSnapshot(encodeRunSnapshot(resumed.toSnapshot(100)))!;
    expect(saved).toBeTruthy();
    resumed = dungeon(saved);
    const current = resumed.monsters.find(m => m.defId === id)!;
    expect(current).toMatchObject({ tierFury: true, damage: damage * 2, speedMult: speedMult * 2 });
    expect(current.phaseGuardUntilMs! - resumed.elapsedMs).toBeCloseTo(475);
    resumed.applyRawDamageToMonster(current, maxHp, false, 'hit');
    expect(current.hp).toBe(boss.hp);
  }
});

it('死靈的狂怒只加攻速。半血期間疊成四倍，續玩後按剩餘時間結束', () => {
  const sim = dungeon();
  sim.waveState.nextBossIndex = 2;
  sim.elapsedMs = 540000;
  sim.step(16, idle);
  const boss = sim.monsters.find(m => m.defId === 'doppelganger')!;
  expect(boss.x).toBeCloseTo(1936, -1);
  expect(boss.y).toBeCloseTo(2128, -1);
  boss.frenzyUntilMs = sim.elapsedMs + 3500;
  boss.frenzyReadyMs = sim.elapsedMs + 8500;
  boss.attackCooldownMs = 1200;
  sim.applyRawDamageToMonster(boss, boss.maxHp, false, 'hit');
  const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(100)))!;
  const resumed = dungeon(saved);
  const current = resumed.monsters.find(m => m.defId === 'doppelganger')!;
  expect(current.frenzyReadyMs! - resumed.elapsedMs).toBeCloseTo(8500);
  expect(current.attackCooldownMs).toBe(1200);
  expect(bossAttackRate(current, resumed.elapsedMs)).toBe(4);
  expect(bossAttackRate(current, resumed.elapsedMs + 3500)).toBe(2);
  expect(toPublicMonsterState(current, resumed.elapsedMs).frenzyRate).toBe(4);
  expect(toPublicMonsterState(current, resumed.elapsedMs + 3500)).not.toHaveProperty('frenzyRate');
});

it('死靈在第 3 幀才結算近戰。失明或超出距離都取消該次命中', () => {
  const sim = dungeon();
  const id = sim.spawnTestMonster({ defId: 'doppelganger', x: sim.playerX + 50, y: sim.playerY, bornAtSec: 0 })!;
  const boss = sim.monstersById.get(id)!;
  const hits: number[] = [];
  sim.hurtPlayer = damage => { hits.push(damage); return true; };
  for (const action of ['leave', 'blind', 'hit']) {
    boss.x = sim.playerX + 50;
    boss.statuses.blindMs = 0;
    boss.attackCooldownMs = 0;
    sim.step(16, idle);
    expect(boss.meleeImpactMs).toBe(sim.elapsedMs + 150);
    if (action === 'leave') boss.x = sim.playerX + 200;
    if (action === 'blind') boss.statuses.blindMs = 500;
    for (let i = 0; i < 9; i++) sim.step(16, idle);
    expect(hits).toEqual([]);
    sim.step(16, idle);
    expect(boss.meleeImpactMs).toBeUndefined();
  }
  expect(hits).toEqual([boss.damage * 0.3]);
});

it('傀儡娃娃卡與忍者共用分身上限，分身消失後仍保留剩餘冷卻', () => {
  const sim = dungeon();
  Object.assign(sim.derived.ext, { marionette: 1, basicAttackSpeed: 0.15 });
  expect(sim.getBuffSnapshot().basicAttackRate).toBeCloseTo(1.15);
  const rng = sim.rng;
  sim.rng = () => 0;
  Object.assign(sim.stats, { flee: 1 });
  sim.hurtPlayer(10, undefined, false);
  const image = sim.mirrorImage!;
  expect(image).toMatchObject({ maxHp: sim.stats.maxHp, expiresMs: sim.elapsedMs + 2000 });
  sim.hurtPlayer(10, undefined, false);
  expect(sim.mirrorImage).toBe(image);
  sim.rng = rng;
  for (let i = 0; i < 48; i++) sim.step(50, idle);
  const resumed = dungeon(decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(100)))!);
  expect(resumed.mirrorImage).toBeUndefined();
  expect(resumed.gearEffectState.cooldowns['marionette']).toBe(5600);
});

it('夢魘領主卡的增傷持續四秒，首領的緩速只持續兩秒', () => {
  const sim = dungeon();
  Object.assign(sim.derived.ext, { nightmareCurseChance: 1 });
  const id = sim.spawnTestMonster({ defId: 'nightmare_lord', x: sim.playerX + 120, y: sim.playerY })!;
  const boss = sim.monstersById.get(id)!;
  sim.rng = () => 0.99;
  sim.hurtPlayer(10, boss, false);
  expect(boss.statuses).toMatchObject({ slowMs: 2000, slowFactor: 0.5, vulnMs: 4000, vulnMult: 0.25 });
});

it.each([
  ['nightmare_lord', ['nightmareStep', 'moonlessNight']],
  ['mighty_deviruchi', ['darkTrident', 'summonDeviruchi']],
  ['doppelganger', ['spectralSlash', 'spectralStep', 'spectralFrenzy']],
] as const)('%s 會在可用距離內選取各項基本招式', (defId, expected) => {
  const sim = dungeon();
  sim.hurtPlayer = () => false;
  const id = sim.spawnTestMonster({ defId, x: sim.playerX + 60, y: sim.playerY, bornAtSec: 0 })!;
  const casts = new Set<string>();
  let seenFrenzy = false;
  let summons = 0;
  for (let i = 0; i < 600 && casts.size < expected.length; i++) {
    const state = sim.step(50, idle);
    for (const event of sim.drainEvents()) {
      if (event.type === 'boss_cast' && event.monsterId === id) casts.add(event.nameKey);
    }
    seenFrenzy ||= state.monsters.some(m => m.id === id && m.frenzyRate === 2);
    summons = Math.max(summons, sim.monsters.filter(m => m.defId === 'deviruchi' && m.summonerId === id).length);
  }
  expect(casts).toEqual(new Set(expected.map(key => 'battle.bossAttack.' + key)));
  if (defId === 'doppelganger') expect(seenFrenzy).toBe(true);
  if (defId === 'mighty_deviruchi') expect(summons).toBe(4);
});
