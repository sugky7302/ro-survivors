import { describe, expect, it } from 'vitest';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from './battle-simulator';
import { roomSkillSpCost, type RoomTrackSkill } from './room-tracks';

const idle = { moveX: 0, moveY: 0 };

/** 用可承受多輪攻擊的目標隔離施放、冷卻與資源測試。 */
function battle() {
  const { setup, first } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  sim.init({ ...setup, character: first, stageId: 'prontera', roomTrial: true, phasedSkills: true, skillAtomsRules: 4 });
  for (const monster of sim.monsters) {
    monster.hp = 1_000_000;
    monster.x = sim.playerX + 36;
    monster.y = sim.playerY;
  }
  return sim;
}

/** 測試用的單發主動技能。只覆寫本案例需要的軌道加成。 */
function skill(id: string, options: Partial<RoomTrackSkill> = {}): RoomTrackSkill {
  return { id, level: 1, extraCount: 0, extraTargets: 0, extraBurst: 0, burst: 1, area: 0, cooldownFactor: 1, ...options };
}

/** 壓縮連續成功出手的間隔，以便在同一個房間驗證保留值臨界點。 */
function spendRepeatedly(sim: DefaultBattleSimulator, times: number, extraSpCost = 0): void {
  sim.setRoomTracks([skill('psi_mantle', { extraSpCost })]);
  const shield = sim.skills.at(-1)!;
  for (let i = 0; i < times; i++) {
    shield.readyOnLearn = true;
    shield.phases = undefined;
    shield.cooldownMs = 0;
    sim.stepIntermediate(1, idle);
  }
  expect(shield.casts).toBe(times);
}

describe('房間制共用 SP', () => {
  it('心神凝聚成功施放才提供一次特效與實際增益時間', () => {
    const sim = battle();
    sim.setRoomTracks([skill('concentration')]);
    sim.drainEvents();
    const { player } = sim.step(1, idle);
    const events = sim.drainEvents();
    expect(events.filter(event => event.type === 'fx' && event.fx === 'str_concentration')).toHaveLength(1);
    expect(player.buffs).toContainEqual(expect.objectContaining({ id: 'agiDex', remainingMs: 10_000 }));
    sim.step(50, idle);
    expect(sim.drainEvents().some(event => event.type === 'fx' && event.fx === 'str_concentration')).toBe(false);
  });

  it('同一步依軌道順序逐招支付，剛好剩 75% 可出手，其他軌仍能動用保留量', () => {
    const sim = battle();
    expect(sim.getState().player).toMatchObject({ sp: 100, maxSp: 100 });
    spendRepeatedly(sim, 3, 3);
    const high = { reservePercent: 75 };
    sim.setRoomTracks([skill('bash', high), skill('magnum', high), skill('concentration')]);
    const { player } = sim.step(1, idle);
    expect(player.skills.find(slot => slot.isBasic)).toMatchObject({ spCost: 0, reservePercent: 0 });
    expect(player.skills.slice(-3)).toMatchObject([
      { id: 'bash', casts: 1, spCost: 4, reservePercent: 75 },
      { id: 'magnum', casts: 0, spCost: 4, reservePercent: 75 },
      { id: 'concentration', casts: 1, spCost: 4, reservePercent: 0 },
    ]);
    expect(player.sp).toBe(71);
  });

  it('施放前取消、失敗、沒有目標和重排技能都不收取 SP', () => {
    const sim = battle();
    sim.setRoomTracks([skill('coldbolt'), skill('hp_recovery')]);
    sim.stepIntermediate(50, idle);
    expect(sim.skills.at(-2)!.castingMs).toBeGreaterThan(0);
    expect(sim.skills.at(-1)!.casts).toBe(0);
    expect(sim.getState().player.sp).toBe(100);
    sim.setRoomTracks([skill('hp_recovery'), skill('coldbolt')]);
    for (const m of sim.monsters) sim.killMonster(m);
    sim.stepIntermediate(50, idle);
    expect(sim.skills.at(-1)!.castingMs).toBe(0);
    expect(sim.getState().player.sp).toBe(100);
  });

  it('多重投射、連發與覺醒回響只付一次。暫停不回復，恢復後用實際步長累加', () => {
    const sim = battle();
    const bash = skill('bash', { awakening: 'echo', burst: 3, extraBurst: 2, extraCount: 1, extraSpCost: 2 });
    sim.setRoomTracks([bash]);
    expect(roomSkillSpCost(bash)).toBe(6);
    expect(sim.step(50, idle).player.sp).toBe(94);
    sim.setPaused(true);
    for (let i = 0; i < 20; i++) sim.stepIntermediate(50, idle);
    expect(sim.getState().player.sp).toBe(94);
    sim.setPaused(false);
    for (let i = 0; i < 30; i++) sim.stepIntermediate(1000 / 60, idle);
    expect(sim.getState().player.sp).toBe(97);
    expect(sim.skills.at(-1)?.casts).toBe(1);
    for (let i = 0; i < 40; i++) sim.stepIntermediate(1000 / 60, idle);
    expect(sim.getState().player.sp).toBe(100);
  });

  it('命中連接的後續技獨立付費，沒有足夠保留量時不能補放', () => {
    for (const reservePercent of [0, 75]) {
      const sim = battle();
      spendRepeatedly(sim, 3, 3);
      sim.setRoomTracks([skill('bash'), skill('magnum', { afterHit: 'bash', reservePercent, extraSpCost: 1 })]);
      sim.stepIntermediate(1, idle);
      expect(sim.getState().player.sp).toBe(75);
      sim.stepIntermediate(1, idle);
      expect(sim.skills.at(-1)?.casts).toBe(reservePercent ? 0 : 1);
      expect(sim.getState().player.sp).toBe(reservePercent ? 75 : 70);
    }
  });

  it('零 SP 仍能普攻，回復後的主動技能可重新出手', () => {
    const sim = battle();
    spendRepeatedly(sim, 25);
    expect(sim.getState().player.sp).toBe(0);
    sim.setRoomTracks([skill('bash')]);
    const basic = sim.skills.find(slot => slot.isBasic)!;
    basic.cooldownMs = 0;
    basic.retrying = true;
    sim.stepIntermediate(50, idle);
    expect(basic.casts).toBeGreaterThan(0);
    expect(sim.skills.at(-1)?.casts).toBe(0);
    for (let i = 0; i < 15; i++) sim.stepIntermediate(50, idle);
    expect(sim.skills.at(-1)?.casts).toBe(1);
  });

  it('換房不重置，打靶與離開訓練區不影響本局 SP，新場次回滿', () => {
    const sim = battle();
    spendRepeatedly(sim, 3);
    const original = sim.getState().player.sp;
    sim.roomCombat!.view.cleared = true;
    sim.monsters.length = 0;
    const shop = sim.enterRoom('fight', 1, 1, 3, { shop: true }).roomCombat!.shop!;
    sim.playerX = shop.dummy.x - 30;
    sim.playerY = shop.dummy.y;
    expect(sim.step(50, idle).player.sp).toBe(96);
    sim.playerX = shop.dummy.x - shop.radius - 8;
    expect(sim.step(50, idle).player.sp).toBe(original);
    expect(sim.enterRoom('fight', 2, 1).player.sp).toBe(original);
    expect(sim.init(sim.config).player.sp).toBe(100);
    const normal = sim.init({ ...sim.config, roomTrial: undefined });
    expect(normal.player.sp).toBeUndefined();
    expect(normal.player.skills.some(slot => slot.spCost !== undefined)).toBe(false);
  });
});
