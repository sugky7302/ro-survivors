import { describe, expect, it } from 'vitest';
import { prepareExpedition } from '../modes/expedition/entry';
import { createStarterGear } from '../equipment/loadouts/job-equipment';
import { getEquipmentById } from '../equipment/equipment.rules';
import { characterJob } from '../characters/character.rules';
import { normalizeAccountStash } from '../inventory/account-stash';
import { createRuntimeSkillSlot, executeActiveSkill } from '../skills/skill-executor';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from './battle-simulator';
import type { RoomTrackSkill } from './room-tracks';

const cold: RoomTrackSkill = {
  id: 'coldbolt', level: 3, extraCount: 1, extraTargets: 0, extraBurst: 2, burst: 4, area: 0, cooldownFactor: 1.25,
};

/** 建立能用正式步進驗證技能的房間。保留普攻與一招起始能力。 */
function start(roomTrial?: true) {
  const { setup, first } = legacyExpedition();
  const sim = new DefaultBattleSimulator();
  sim.init({ ...setup, character: first, stageId: 'prontera', roomTrial, phasedSkills: true,
    testInitialSkills: ['endure'], skillAtomsRules: 4 });
  return sim;
}

describe('房間制技能施放', () => {
  it.each(['自然施放', '命中連接', '覺醒回響'])('巨大化與連發二連矢每輪四箭共用浮字群組，%s另起新輪時重新累計', mode => {
    const sim = start(true);
    const linked = mode === '命中連接';
    const echo = mode === '覺醒回響';
    const arrow: RoomTrackSkill = { ...cold, id: 'double_strafe', level: 1, extraCount: 0, extraBurst: 1, burst: 2,
      awakening: echo ? 'echo' : undefined,
      area: .1, extraSpCost: 2, afterHit: linked ? 'bash' : undefined };
    sim.setRoomTracks(linked ? [{ ...cold, id: 'bash', extraBurst: 0, burst: 1 }, arrow] : [arrow]);
    const hits = [];
    const steps: number[] = [];
    const count = echo ? 6 : 8;
    for (let step = 0; step < 600 && hits.length < count; step++) {
      // 固定目標與距離，避免擊退、死亡或改瞄改變本輪命中數。
      for (const [index, monster] of sim.monsters.entries()) {
        monster.hp = 1000000;
        monster.x = sim.playerX + 28 + index * 30;
        monster.y = sim.playerY;
      }
      sim.stepIntermediate(1000 / 60, { moveX: 0, moveY: 0 });
      for (const event of sim.drainEvents()) {
        if (event.type !== 'damage' || event.skillId !== arrow.id) continue;
        hits.push(event);
        steps.push(step);
      }
    }
    expect(hits).toHaveLength(count);
    expect(steps.slice(0, 4).map(step => step - steps[0])).toEqual([0, 3, 6, 9]);
    expect(hits.every(hit => hit.sumHits && hit.numberSeries)).toBe(true);
    expect(new Set(hits.map(hit => hit.numberTargetId)).size).toBe(1);
    const groups = hits.map(hit => hit.numberSeries);
    expect(new Set(groups.slice(0, 4)).size).toBe(1);
    expect(new Set(groups.slice(4)).size).toBe(1);
    expect(groups[0]).not.toBe(groups[4]);
    if (echo) {
      expect(steps[4] - steps[0]).toBe(24);
      expect(groups[4]!.endsAtMs - groups[0]!.endsAtMs).toBeCloseTo(300);
    }
  });

  it('以三十個目標各二十發進入原生技能排程，共六百發', () => {
    const sim = start(true);
    sim.setRoomTracks([{ ...cold, level: 5, extraCount: 28, extraBurst: 17, burst: 20 }]);
    const slot = sim.skills.at(-1)!;
    const host = sim.buildSkillHost(sim.getBuffSnapshot());
    const targets = Array.from({ length: 35 }, (_, i) => ({
      id: i + 1, x: host.playerX + 10, y: host.playerY + 5, defId: 'poring', hp: 99999,
      maxHp: 99999, radius: 5, dead: false, isBoss: false, isElite: false,
    }));
    // 固定可選目標數，保留原技能的發射、命中及延遲排程。
    const actions: Array<() => void> = [];
    const hits = Array<number>(targets.length).fill(0);
    const fired = executeActiveSkill(slot, {
      ...host,
      findEnemyById: id => targets[id - 1],
      scheduleAction: (_delay, action) => actions.push(action),
      dealDirectDamage: hit => hits[hit.targetId - 1]++,
      findNearestEnemies: count => targets.slice(0, count),
      findRandomEnemies: count => targets.slice(0, count),
    });
    expect(fired).toBe(true);
    for (const action of actions) action();
    expect(hits).toEqual([...Array<number>(30).fill(20), ...Array<number>(5).fill(0)]);
  });

  it('不修改一般遠征', () => {
    const sim = start();
    sim.setRoomTracks([cold]);
    expect(sim.skills.map(slot => slot.id)).not.toContain(cold.id);
  });

  it('新學技能第一幀直接顯示就緒，讀取戰況不推進技能，下一步仍需正常詠唱', () => {
    const sim = start(true);
    sim.setRoomTracks([cold]);
    const slot = sim.skills.at(-1)!;
    const before = slot.cooldownMs;
    expect(before).toBeGreaterThan(0);
    const first = sim.getState().player.skills;
    expect(first.at(-1)).toMatchObject({ id: cold.id, cooldownMs: 0, casts: 0 });
    expect(first.find(skill => skill.isBasic)?.casts).toBeUndefined();
    expect(slot.cooldownMs).toBe(before);
    expect(slot.phases).toBeUndefined();
    sim.stepIntermediate(50, { moveX: 0, moveY: 0 });
    const cast = sim.getState().player.skills.at(-1)!;
    expect(cast.castingMs).toBeGreaterThan(0);
    expect(cast.castingTotalMs).toBe(slot.castingTotalMs);
    expect(cast.cooldownMs).toBe(0);
    expect(cast.casts).toBe(0);
  });

  it('瞬發招式在同一步回到冷卻時仍能辨別二次出手，收起再裝回不額外計次', () => {
    const sim = start(true);
    for (const target of sim.monsters) {
      target.hp = 1000000;
      target.x = sim.playerX + 30;
      target.y = sim.playerY;
    }
    const bash = { ...cold, id: 'bash', burst: 1, extraBurst: 0, extraCount: 0, cooldownFactor: 0.5 };
    sim.setRoomTracks([bash]);
    const idle = { moveX: 0, moveY: 0 };
    sim.stepIntermediate(50, idle);
    let skill = sim.getState().player.skills.at(-1)!;
    expect(skill.casts).toBe(1);
    expect(skill.cooldownMs).toBe(skill.maxCooldownMs);
    for (let i = 0; i < 180 && skill.casts === 1; i++) {
      expect(skill.cooldownMs).toBeGreaterThan(0);
      sim.stepIntermediate(50, idle);
      skill = sim.getState().player.skills.at(-1)!;
    }
    expect(skill.casts).toBe(2);
    expect(skill.cooldownMs).toBeGreaterThan(0);
    sim.setRoomTracks([]);
    sim.setRoomTracks([bash]);
    expect(sim.getState().player.skills.at(-1)).toEqual(skill);
  });

  it('一般模式不覆寫技能冷卻和出手欄位，受擊技也不套用首次減免', () => {
    const normal = start();
    const learned = createRuntimeSkillSlot(cold.id, false);
    learned.readyOnLearn = true;
    normal.skills.push(learned);
    const skill = normal.getState().player.skills.at(-1)!;
    expect(skill.cooldownMs).toBe(learned.cooldownMs);
    expect(skill.casts).toBeUndefined();
    const room = start(true);
    room.setRoomTracks([{ ...cold, id: 'counter_kick' }]);
    expect(room.getState().player.skills.at(-1)?.cooldownMs).toBe(room.skills.at(-1)?.cooldownMs);
  });

  it('保留普攻與起始能力，重排、收起再裝回都沿用原技能狀態', () => {
    const sim = start(true);
    const initial = [...sim.skills];
    const area = { ...cold, id: 'magnum', area: .3, extraBurst: 0, extraCount: 0 };
    sim.setRoomTracks([cold, area, cold]);
    expect(sim.skills.filter(slot => slot.isBasic)).toHaveLength(1);
    expect(sim.skills).toHaveLength(initial.length + 2);
    const slot = sim.skills.at(-2)!;
    expect(slot.mods).toMatchObject({ count: 1, effect: 2 });
    expect(sim.skills.at(-1)?.mods.area).toBe(.3);
    slot.cooldownMs = 2150;
    sim.setRoomTracks([area]);
    expect(sim.skills).not.toContain(slot);
    sim.setRoomTracks([area, { ...cold, level: 4, cooldownFactor: .5 }]);
    expect(sim.skills.at(-1)).toBe(slot);
    expect(slot.cooldownMs).toBe(2150);
    expect(slot.level).toBe(4);
    expect(sim.skills.slice(0, initial.length)).toEqual(initial);
  });

  it('以原生出手判定增加連發並套用快速冷卻，施放後拖動不改寫剩餘時間', () => {
    const cooldowns = [1, .5].map(cooldownFactor => {
      const sim = start(true);
      sim.setRoomTracks([{ ...cold, cooldownFactor }]);
      const slot = sim.skills.at(-1)!;
      for (let i = 0; i < 600 && !slot.casts; i++) sim.stepIntermediate(1000 / 60, { moveX: 0, moveY: 0 });
      expect(slot.casts).toBe(1);
      const remaining = slot.cooldownMs;
      expect(remaining).toBeGreaterThan(0);
      sim.setRoomTracks([]);
      sim.setRoomTracks([cold]);
      expect(slot.cooldownMs).toBe(remaining);
      return remaining;
    });
    expect(cooldowns[1]).toBeLessThan(cooldowns[0]);
  });
});

describe('命中時施放', () => {
  const first = { ...cold, id: 'bash', extraCount: 1, extraBurst: 2, burst: 3 };
  const second = { ...cold, id: 'magnum', afterHit: 'bash', extraCount: 0, extraBurst: 0, burst: 1 };

  /** 多名測試目標都在近戰範圍內，避免擊殺讓下一段失去有效目標。 */
  function linkedBattle(skills: readonly RoomTrackSkill[]) {
    const sim = start(true);
    for (const monster of sim.monsters) {
      monster.hp = 1000000;
      monster.x = sim.playerX + 34;
      monster.y = sim.playerY;
    }
    sim.setRoomTracks(skills);
    return sim;
  }

  it('後續技能就緒時不自動施放，狂擊多目標與連發僅觸發一次怒爆', () => {
    const sim = linkedBattle([first, second]);
    const lead = sim.skills.at(-2)!;
    const follow = sim.skills.at(-1)!;
    const input = { moveX: 0, moveY: 0 };
    for (let i = 0; i < 80; ++i) {
      // 暫時阻止起手技施放，為後續技能保留完整的自然詠唱時間。
      lead.readyOnLearn = false;
      lead.phases = { id: lead.id, actionMs: 100, cooldownMs: 5000, castMs: 0 };
      lead.cooldownMs = 5100;
      sim.stepIntermediate(50, input);
    }
    expect(follow.casts).toBe(0);
    lead.cooldownMs = 0;
    lead.phases = undefined;
    lead.readyOnLearn = true;
    for (let i = 0; i < 60 && !follow.casts; ++i) sim.stepIntermediate(50, input);
    expect(lead.casts).toBe(1);
    expect(follow.casts).toBe(1);
    expect(sim.getState().player.skills.at(-1)?.casts).toBe(1);
    expect(follow.cooldownMs).toBeGreaterThan(0);
    const remaining = follow.cooldownMs;
    sim.setRoomTracks([first, second]);
    expect(follow.cooldownMs).toBe(remaining);
    // 即使其他機制立即解除冷卻，這一輪剩餘命中也不能二次觸發。
    follow.cooldownMs = 0;
    for (let i = 0; i < 5; ++i) sim.stepIntermediate(50, input);
    expect(follow.casts).toBe(1);
  });

  it('命中當下仍在冷卻就略過，冷卻結束不能補放', () => {
    const sim = linkedBattle([first, second]);
    const follow = sim.skills.at(-1)!;
    const lead = sim.skills.at(-2)!;
    follow.phases = { id: follow.id, actionMs: 0, cooldownMs: 8000, castMs: 0 };
    follow.cooldownMs = 8000;
    const input = { moveX: 0, moveY: 0 };
    for (let i = 0; i < 60 && !lead.casts; ++i) sim.stepIntermediate(50, input);
    expect(lead.casts).toBe(1);
    for (let i = 0; i < 6; ++i) sim.stepIntermediate(50, input);
    expect(follow.casts).toBe(0);
    follow.cooldownMs = 0;
    sim.stepIntermediate(50, input);
    expect(follow.casts).toBe(0);
  });

  it('冰箭飛行中移入備用欄仍依起手配置觸發，換回後保留這一次冷卻', () => {
    const fire = { ...cold, id: 'firebolt', afterHit: 'coldbolt' };
    const sim = linkedBattle([cold, fire]);
    const [lead, follow] = sim.skills.slice(-2);
    const input = { moveX: 0, moveY: 0 };
    for (let i = 0; i < 60 && !lead.casts; ++i) sim.stepIntermediate(50, input);
    expect(lead.casts).toBe(1);
    expect(follow.casts).toBe(0);
    sim.setRoomTracks([cold]);
    for (let i = 0; i < 20; ++i) sim.stepIntermediate(50, input);
    expect(follow.casts).toBe(1);
    sim.setRoomTracks([cold, fire]);
    expect(sim.skills.at(-1)).toBe(follow);
    expect(follow.cooldownMs).toBeGreaterThan(0);
  });

  it('冰箭與火箭的延遲命中只沿右側觸發，反向設定不會建立循環', () => {
    const fire = { ...cold, id: 'firebolt', afterHit: 'coldbolt' };
    const end = { ...second, afterHit: 'firebolt' };
    const sim = linkedBattle([cold, fire, end]);
    const [lead, middle, last] = sim.skills.slice(-3);
    const input = { moveX: 0, moveY: 0 };
    for (let i = 0; i < 60 && !lead.casts; ++i) sim.stepIntermediate(50, input);
    expect(lead.casts).toBe(1);
    expect(middle.casts).toBe(0);
    for (let i = 0; i < 35 && !last.casts; ++i) sim.stepIntermediate(50, input);
    expect([lead.casts, middle.casts, last.casts]).toEqual([1, 1, 1]);
    sim.setRoomTracks([{ ...cold, afterHit: 'magnum' }, fire, end]);
    for (let i = 0; i < 20; ++i) sim.stepIntermediate(50, input);
    expect([lead.casts, middle.casts, last.casts]).toEqual([1, 1, 1]);
  });
});

it('普通難度通過三間多波房後，兩招與連接卡可在進王房二十秒內觸發', () => {
  const { first, setup } = legacyExpedition();
  const inventory = characterJob(first.job)!.starterItemIds.map(id => createStarterGear(String(id), id, first.id));
  const equipped = Object.fromEntries(inventory.map(item => [getEquipmentById(item.itemId)!.slot, item.uid]));
  const config = prepareExpedition({
    character: { ...first, equipped }, stash: normalizeAccountStash({ inventory }),
    stageId: 'prontera', difficulty: setup.difficulty, roomTrial: true,
    expandedContent: true, resuming: false, gearScore: 0,
  });
  const sim = new DefaultBattleSimulator();
  sim.init({ ...config!, seed: 42 });
  const skill = { ...cold, extraCount: 0, extraBurst: 0, burst: 1, level: 1, cooldownFactor: 1 };
  const bash = { ...skill, id: 'bash' };
  const magnum = { ...skill, id: 'magnum' };
  const input = { moveX: 0, moveY: 0 };
  for (let i = 0; i < 3; i++) {
    sim.setRoomTracks([bash, magnum].slice(0, i));
    for (let tick = 0; tick < 180 * 60 && !sim.roomCombat?.view.cleared && !sim.summary; tick++) {
      sim.stepIntermediate(1000 / 60, input);
    }
    expect(sim.roomCombat?.view.cleared).toBe(true);
    sim.enterRoom(i === 2 ? 'boss' : 'fight', i + 1, 1);
  }
  sim.setRoomTracks([bash, { ...magnum, afterHit: bash.id }]);
  const follower = sim.skills.at(-1)!;
  const entered = sim.elapsedMs;
  const casts = follower.casts;
  for (let tick = 0; tick < 1200 && !sim.summary && follower.casts === casts; tick++) {
    sim.stepIntermediate(1000 / 60, input);
  }
  expect(follower.casts).toBeGreaterThan(casts);
  expect(sim.elapsedMs - entered).toBeLessThan(20_000);
});

describe('房間空場等待', () => {
  const idle = { moveX: 0, moveY: 0 };
  const shield = { ...cold, id: 'psi_mantle', burst: 1, extraBurst: 0, extraCount: 0, cooldownFactor: 1 };

  /** 以實際擊殺進入波次間隙，保留已排程的後續技能。 */
  function betweenPacks(sim: DefaultBattleSimulator, waitMs: number): void {
    for (const monster of [...sim.monsters]) sim.killMonster(monster);
    sim.roomCombat!.nextPackMs = waitMs;
    sim.drainEvents();
  }

  it('空場一秒不先施放自身增益、瞬發攻擊或詠唱，登場步後才起手', () => {
    const sim = start(true);
    sim.setRoomTracks([shield, { ...shield, id: 'magnum' }, cold]);
    betweenPacks(sim, 1000);
    for (let step = 0; step < 20; step++) sim.stepIntermediate(50, idle);
    expect(sim.monsters.length).toBeGreaterThan(0);
    expect(sim.skills.slice(-3).map(slot => slot.casts)).toEqual([0, 0, 0]);
    expect(sim.getState().player.skills.slice(-3).map(slot => slot.cooldownMs)).toEqual([0, 0, 0]);
    expect(sim.skills.some(slot => slot.castingMs > 0)).toBe(false);
    expect(sim.drainEvents().some(event => event.type === 'skill_cast')).toBe(false);
    sim.stepIntermediate(50, idle);
    expect(sim.skills.at(-3)?.casts).toBe(1);
    expect(sim.skills.at(-1)?.castingMs).toBeGreaterThan(0);
  });

  it('失去末隻怪物時撤銷未完成的詠唱，下一波重新讀滿才出手', () => {
    const sim = start(true);
    sim.setRoomTracks([cold]);
    const skill = sim.skills.at(-1)!;
    for (let step = 0; step < 6; step++) sim.stepIntermediate(50, idle);
    expect(skill.castingMs).toBeGreaterThan(0);
    const duration = skill.castingTotalMs;
    betweenPacks(sim, 1000);
    for (let step = 0; step < 20; step++) sim.stepIntermediate(50, idle);
    expect(skill.casts).toBe(0);
    expect(skill.cooldownMs).toBe(0);
    expect(skill.castingMs).toBe(0);
    expect(skill.groundCast).toBeUndefined();
    sim.stepIntermediate(50, idle);
    expect(skill.castingMs).toBeCloseTo(duration - 50);
    expect(skill.casts).toBe(0);
  });

  it('已出手的冷卻照走，未執行的回響不可跨波次偷放', () => {
    const sim = start(true);
    sim.setRoomTracks([{ ...shield, awakening: 'echo' }]);
    const skill = sim.skills.at(-1)!;
    sim.stepIntermediate(50, idle);
    expect(skill.casts).toBe(1);
    const before = skill.cooldownMs;
    betweenPacks(sim, 100);
    for (let step = 0; step < 8; step++) sim.stepIntermediate(50, idle);
    expect(skill.cooldownMs).toBeCloseTo(before - 400);
    expect(sim.drainEvents().some(event => event.type === 'skill_cast' && event.skillId === shield.id)).toBe(false);
  });
  it('尚未登場的不可攻擊目標不提早觸發自身增益，原倒數仍可走完', () => {
    const sim = start(true);
    for (const monster of sim.monsters) monster.phaseGuardUntilMs = sim.elapsedMs + 1000;
    sim.setRoomTracks([shield, cold]);
    const skill = sim.skills.at(-1)!;
    skill.readyOnLearn = false;
    skill.phases = { id: skill.id, castMs: 800, actionMs: 100, cooldownMs: 400 };
    skill.castingTotalMs = 800;
    skill.cooldownMs = 500;
    for (let tick = 0; tick < 19; tick++) sim.stepIntermediate(50, idle);
    expect(sim.skills.at(-2)?.casts).toBe(0);
    expect(skill.cooldownMs).toBe(0);
    expect(skill.castingMs).toBe(0);
    expect(skill.phases.castMs).toBe(800);
    sim.stepIntermediate(50, idle);
    expect(sim.skills.at(-2)?.casts).toBe(1);
    expect(skill.castingMs).toBe(750);
  });

  it('命中建立的連接在下一步失去敵人時不能空放增益或進冷卻', () => {
    const sim = start(true);
    for (const monster of sim.monsters) {
      monster.hp = 100000;
      monster.x = sim.playerX + 34;
      monster.y = sim.playerY;
    }
    sim.setRoomTracks([{ ...shield, id: 'bash' }, { ...shield, afterHit: 'bash' }]);
    sim.stepIntermediate(50, idle);
    const [lead, follow] = sim.skills.slice(-2);
    expect(lead.casts).toBe(1);
    expect(follow.casts).toBe(0);
    betweenPacks(sim, 1000);
    sim.stepIntermediate(50, idle);
    expect(follow.casts).toBe(0);
    expect(follow.cooldownMs).toBe(0);
  });

  it('清房後收起的技能換房再裝回，不能接續舊房未讀完的詠唱', () => {
    const sim = start(true);
    sim.setRoomTracks([cold]);
    sim.stepIntermediate(50, idle);
    const skill = sim.skills.at(-1)!;
    expect(skill.castingMs).toBeGreaterThan(0);
    sim.setRoomTracks([]);
    sim.roomCombat!.packsLeft = 0;
    betweenPacks(sim, 1000);
    sim.stepIntermediate(50, idle);
    expect(sim.roomCombat?.view.cleared).toBe(true);
    sim.enterRoom('fight', 1, 1);
    sim.setRoomTracks([cold]);
    sim.stepIntermediate(50, idle);
    expect(skill.castingMs).toBeCloseTo(skill.castingTotalMs - 50);
  });

});

describe('房間軌道的技能提示', () => {
  it('冰箭術沿用原生發數與目標，只有獨立冷卻套用強化代價，讀取不改計時', () => {
    const sim = start(true);
    sim.setRoomTracks([cold]);
    const slot = sim.skills.at(-1)!;
    const before = slot.cooldownMs;
    const info = sim.getSkillTooltipStats(cold.id)!;
    expect(info.detail).toContainEqual(expect.objectContaining({ labelKey: 'skill.tooltip.targets', value: 3 }));
    expect(info.detail).toContainEqual(expect.objectContaining({ labelKey: 'skill.tooltip.hitsPerTarget', value: 4 }));
    expect(info.beforeTrack?.cooldownMs).toBe(2500);
    expect(info.cooldownMs).toBe(3050);
    expect(slot.cooldownMs).toBe(before);
    expect(slot.phases).toBeUndefined();
  });

  it('二連矢只縮減詠唱，命中連接不需詠唱，回響要預留整段連發時間', () => {
    const sim = start(true);
    sim.setRoomTracks([{ ...cold, id: 'double_strafe', burst: 1, extraBurst: 0, cooldownFactor: 0.5 }]);
    const arrow = sim.getSkillTooltipStats('double_strafe')!;
    expect(arrow.castSeconds).toBe(Math.round(arrow.beforeTrack!.castSeconds * 500) / 1000);
    expect(arrow.cooldownMs).toBe(1000);
    sim.setRoomTracks([{ ...cold, id: 'bash' }, {
      ...cold, burst: 20, extraBurst: 18, cooldownFactor: 0.2, afterHit: 'bash', awakening: 'echo',
    }]);
    const linked = sim.getSkillTooltipStats(cold.id)!;
    expect(linked.castSeconds).toBe(0);
    expect(linked.cooldownMs).toBe(4600);
  });
});
