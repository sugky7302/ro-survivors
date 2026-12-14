import { expect, it } from 'vitest';
import { legacyExpedition } from '../testing/legacy-expedition';
import { createBattleSimulator } from './battle-simulator';

it('舊局忽略待選神祇並保留待選升級，讀取不改寫舊檔', () => {
  const { snapshot, setup } = legacyExpedition();
  const before = JSON.stringify(snapshot);
  const runs = [createBattleSimulator(), createBattleSimulator()];
  for (const sim of runs) {
    sim.fromSnapshot(snapshot, setup);
    expect(sim.getState().pendingPicker?.source).toBe('level');
    expect(sim.toSnapshot(500).runItems).toEqual(snapshot.runItems.filter(([key]) => key !== 'deity'));
    expect(sim.getState().player.runItemSlots['deity']).toBeUndefined();
  }
  expect(runs[0].toSnapshot(500)).toEqual(runs[1].toSnapshot(500));
  expect(JSON.stringify(snapshot)).toBe(before);
});

it('跨過舊里程碑不會插入進化、強化普攻或消耗一般升級', () => {
  const { setup } = legacyExpedition();
  const sim = createBattleSimulator();
  sim.init(setup);
  for (const level of [20, 30, 40]) {
    sim.fromSnapshot({ ...sim.toSnapshot(0), level, pendingLevelUps: 1, skillDeityPending: 1, autoDeity: 1 }, setup);
    const pending = sim.openSkillDeityPicker();
    expect(pending.pendingPicker?.source).toBe('level');
    expect(pending.player.skillDeityRank).toBe(0);
    expect(sim.chooseSkillDeity(pending.player.skills[0].id).pendingPicker).toEqual(pending.pendingPicker);
    sim.choosePickerOption(0);
    expect(sim.getState().pendingPicker).toBeNull();
    expect(sim.toSnapshot(1).skillDeityPending).toBeUndefined();
  }
});
