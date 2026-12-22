import { maxSkillSlotsForRank } from '../combat/combat.constants';
import { decodeRunSnapshot, encodeRunSnapshot } from '../saves/run-session/snapshot-codec';
import { expect, it } from 'vitest';
import { resolveStageScript } from '../spawning/wave-spawner';
import { EXPANDED_STAGES, STAGES, currentHuntStage } from '../stages/stages.catalog';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from './battle-simulator';

it('各圖保留本身時程，九張十二分鐘狩獵圖在第九分鐘進入決戰', () => {
  const short = [];
  for (const original of [...STAGES, ...EXPANDED_STAGES]) {
    const stage = currentHuntStage(original);
    const script = resolveStageScript(stage.id, true, true, true, true, true, true, 2);
    expect(script.runLengthSec, stage.id).toBe(stage.runLength);
    expect(script.bosses.every(b => b.t <= script.runLengthSec), stage.id).toBe(true);
    if (stage.runLength !== 720) continue;
    short.push(stage.id);
    // 研究所的六隻首領兩兩成對登場。
    expect(script.bosses.map(b => b.t), stage.id)
      .toEqual(stage.id === 'biolab_b1' ? [180, 180, 360, 360, 540, 540] : [180, 360, 540]);
    expect(script.bosses.at(-1)?.id).toBe(stage.mvp?.id);
    expect(540 + script.mvpTimeSec).toBeLessThanOrEqual(720);
  }
  expect(short.sort()).toEqual(['biolab_b1', 'clock_tower', 'geffen_dungeon', 'gl_knt01', 'gl_prison1', 'glast_heim', 'maze', 'orc_village', 'pyramid']);
});

it.each(['prt_castle', 'louyang', 'endless', 'mvp_arena', 'pyramid'])(
  '%s 沿用模式限制，二轉滿五招後只強化，沒有首圖事件或舊寶箱道具', stageId => {
    const { setup } = legacyExpedition();
    const sim = new DefaultBattleSimulator();
    const config = {
      ...setup, stageId, expandedContent: true, firstExpedition: true, isStory: stageId === 'prt_castle',
      character: { ...setup.character, job: 'wizard' as const, promotion: 'wizard' as const, spec: 0 },
    };
    sim.init(config);
    expect(sim.waveState.fieldRoute).toBeUndefined();
    const pool = sim.config.expeditionPlan!.pool;
    expect(pool.some(skill => skill.id === 'sightrasher')).toBe(['louyang', 'pyramid'].includes(stageId));
    expect(pool.every(skill => sim.isRunSkillAllowed(skill.id))).toBe(true);
    expect(sim.skills.map(s => s.isBasic)).toEqual([true]);
    expect(sim.rollCurrentLevelChoices().every(c => c.kind === 'new_skill')).toBe(true);
    sim.init({ ...config, testInitialSkills: pool.slice(0, 5).map(skill => skill.id) });
    expect(sim.skillSlots).toHaveLength(5);
    const hand = sim.rollCurrentLevelChoices();
    expect(hand).toHaveLength(3);
    expect(hand.every(c => c.kind === 'upgrade_skill')).toBe(true);
    const chest = sim.rollCurrentChestChoices();
    expect(chest).toHaveLength(3);
    expect(chest.every(c => c.kind === 'run_item' && !c.targetId.startsWith('g_'))).toBe(true);
  },
);

it('一轉四格，二轉及進階二轉五格，保留未來三轉第六格', () => {
  expect([1, 2, 3].map(maxSkillSlotsForRank)).toEqual([4, 5, 6]);
  const { first, second, advanced, setup } = legacyExpedition();
  for (const character of [first, second, advanced]) {
    const limit = character === first ? 4 : 5;
    const sim = new DefaultBattleSimulator();
    const config = { ...setup, stageId: 'prontera', character, seed: 42 };
    sim.init(config);
    for (let i = 0; i < limit; i++) {
      sim.applyCheat({ kind: 'levelup' });
      const pick = sim.pendingPicker!.choices.findIndex(c => c.kind === 'new_skill');
      expect(pick).toBeGreaterThanOrEqual(0);
      sim.choosePickerOption(pick);
    }
    const ids = sim.skills.map(skill => skill.id);
    expect(ids).toHaveLength(limit + 1);
    const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(1)))!;
    sim.fromSnapshot(saved, config);
    expect(sim.skills.map(skill => skill.id)).toEqual(ids);
    expect(sim.skillSlots).toHaveLength(limit);
    const extra = sim.config.expeditionPlan!.pool.find(skill => !ids.includes(skill.id))!.id;
    const weapons = saved.weapons;
    const invalid = [
      { ...saved, weapons: [...weapons, { ...weapons[1], id: extra }], slots: [...saved.slots, extra] },
      { ...saved, weapons: [...weapons, weapons[1]] },
      { ...saved, slots: [] },
      { ...saved, slots: [...saved.slots.slice(1), saved.slots[1]] },
      { ...saved, weapons: [...weapons, weapons[0]] },
    ];
    for (const snapshot of invalid) {
      expect(() => sim.fromSnapshot(snapshot, config)).toThrow(/技能/);
      expect(sim.skills.map(skill => skill.id)).toEqual(ids);
    }
    expect(sim.rollCurrentLevelChoices().map(c => c.kind)).toEqual(Array(3).fill('upgrade_skill'));
  }
});

it('新舊普攻提示與同次面板分項使用相同的實戰間隔', () => {
  const { setup } = legacyExpedition();
  for (const phasedSkills of [false, true]) {
    const sim = new DefaultBattleSimulator();
    sim.init({ ...setup, stageId: 'prontera', phasedSkills, overflowRules: true, seed: 42 });
    const sample = sim.statWindowBreakdown();
    expect(sample.rows).toEqual(sim.statBreakdown());
    expect(sample.speed).toEqual(sim.attackSpeedBreakdown());
    const info = sim.getSkillTooltipStats(sim.skills[0].id)!;
    expect(sample.speed!.attacksPerSecond).toBeCloseTo(1000 / info.cooldownMs);
  }
});
