import { describe, expect, it } from 'vitest';
import { characterJob } from '../characters/character.rules';
import type { Character } from '../characters/character.types';
import { getEquipmentById } from '../equipment/equipment.rules';
import { createStarterGear } from '../equipment/loadouts/job-equipment';
import { legacyExpedition } from '../testing/legacy-expedition';
import { DefaultBattleSimulator } from './battle-simulator';
import { stepJump } from './first-run';

/** 用職業的真正起始裝備開局，防止角色選擇畫面提供被武器條件排除的技能。 */
function field(job: Character['job'], core: string, manual = true) {
  const { setup, first } = legacyExpedition();
  const gear = (characterJob(job)?.starterItemIds ?? []).map(id => createStarterGear(String(id), id, first.id));
  const equipped = Object.fromEntries(gear.map(g => [getEquipmentById(g.itemId)!.slot, g.uid]));
  const config = {
    ...setup, seed: 101, stageId: 'prontera', firstExpedition: true, firstRunManual: manual,
    stash: { ...setup.stash, inventory: gear }, character: { ...first, job, equipped, expedition: { core, banished: [] } },
  };
  const sim = new DefaultBattleSimulator();
  sim.init(config);
  return { sim, config };
}

describe('新手首場', () => {
  for (const [job, ...cores] of [
    ['swordsman', 'bash', 'sword_dance'], ['mage', 'firebolt', 'lightning'],
    ['thief', 'envenom', 'throw_stone'], ['archer', 'double_strafe', 'arrow_shower'],
    ['acolyte', 'holy_light', 'holy_smite'], ['merchant', 'mammonite', 'cart_revolution'],
    ['ninja', 'shuriken', 'flaming_petals'], ['taekwon', 'tornado_kick', 'heel_drop'],
    ['gunslinger', 'triple_action', 'rapid_shower'],
  ] as const) {
    for (const core of cores) it(job + ' 首抽包含 ' + core, () => {
      const { sim } = field(job, core);
      expect(sim.firstRun?.core).toBe(core);
      sim.gainRunExp(sim.expNext);
      expect(sim.getState().pendingPicker?.choices.map(choice => choice.targetId)).toContain(core);
    });
  }

  it('對準群聚波利比落單時有效，範圍外不受傷，職業只影響下一次集氣', () => {
    for (const [job, core, capacity] of [
      ['mage', 'firebolt', 16], ['ninja', 'shuriken', 12], ['thief', 'throw_stone', 8],
    ] as const) {
      for (const count of [1, 10]) {
        const { sim } = field(job, core);
        const run = sim.firstRun!;
        run.charge = run.capacity;
        for (let i = 0; i < count; i++) {
          sim.spawnTestMonster({ defId: 'poring', x: sim.playerX + 160, y: sim.playerY + i * 15, hp: 32 });
        }
        // 另一側也在選敵距離內，但和落點相隔 360，不能吃到濺射。
        const far = sim.spawnTestMonster({ defId: 'poring', x: sim.playerX - 200, y: sim.playerY, hp: 32 })!;
        sim.step(1000 / 60, { moveX: 0, moveY: 0, signature: true });
        expect(run.burst?.kills).toBe(Math.min(count, 6));
        expect(sim.monstersById.get(far)?.hp).toBe(32);
        expect(run.capacity).toBe(capacity);
        expect(run.charge).toBe(0);
      }
    }
  });

  it('無試玩參數、既有角色及其他地圖不改變行為', () => {
    const { sim, config } = field('mage', 'firebolt');
    const { firstRunManual: _, ...normal } = config;
    for (const other of [normal, { ...config, stageId: 'pyramid' }, {
      ...config, character: { ...config.character, record: { ...config.character.record, runs: 1 } },
    }]) expect(sim.init(other).firstRun).toBeUndefined();
  });

  it('跳躍落點固定。離圈無傷，留在圈內約扣百分之五，低血量不致死', () => {
    for (const mode of ['escape', 'stay', 'weak']) {
      const { sim } = field('mage', 'firebolt', false);
      const run = sim.firstRun!;
      sim.elapsedMs = 30000;
      if (mode === 'weak') sim.hp = 1;
      const before = sim.hp;
      stepJump(sim, run);
      expect(run.landing?.at).toBe(31600);
      if (mode === 'escape') sim.playerX += 100;
      sim.elapsedMs = 31600;
      stepJump(sim, run);
      expect(before - sim.hp).toBe(mode === 'stay' ? Math.round(sim.stats.maxHp * 0.05) : 0);
      expect(run.feedback?.key).toBe(mode === 'escape' ? 'evaded' : mode === 'stay' ? 'hit' : 'guarded');
    }
  });

  it('舊版兩組同種子首抽與首次示範傷害相同，只有開啟手動的版本可消耗集氣', () => {
    const results = [true, false].map(manual => {
      const { sim } = field('mage', 'firebolt', manual);
      let picked = 0;
      let hit = 0;
      for (let frame = 0; frame < 1800; frame++) {
        const picker = sim.getState().pendingPicker;
        if (picker) {
          picked ||= frame;
          sim.choosePickerOption(Math.max(0, picker.choices.findIndex(c => c.targetId === 'firebolt')));
        }
        const state = sim.step(1000 / 60, { moveX: 0, moveY: 0, signature: !!hit });
        if (state.damageLog.some(d => d.skillId === 'firebolt')) hit ||= frame;
        if (sim.firstRun?.casts) break;
      }
      expect(picked).toBeGreaterThan(0);
      expect(hit).toBeGreaterThanOrEqual(picked);
      expect(hit - picked).toBeLessThan(180);
      expect(sim.firstRun?.introduced).toBe(true);
      expect(sim.firstRun?.casts).toBe(manual ? 1 : 0);
      return [picked, hit];
    });
    expect(results[0]).toEqual(results[1]);
  });
});

it('有無招牌共用五波波利，手動技最多清除六隻且不多發寶石與經驗', () => {
  for (const manual of [true, false]) {
    const { sim } = field('mage', 'firebolt', manual);
    const run = sim.firstRun!;
    run.gems = 3;
    const input = { moveX: 0, moveY: 0 };
    for (let i = 0; i < 90; i++) sim.stepIntermediate(1000 / 60, input);
    const pack = sim.monsters.filter(m => m.firstField === 'pack' && !m.dead);
    expect(pack.length).toBeGreaterThanOrEqual(8);
    const before = sim.exp;
    sim.step(1000 / 60, { ...input, signature: true });
    expect(run.casts).toBe(Number(manual));
    expect(run.burst?.kills ?? 0).toBe(manual ? 6 : 0);
    expect(run.burst?.hits ?? 0).toBe(manual ? 6 : 0);
    expect(pack.filter(m => !m.dead)).toHaveLength(pack.length - (manual ? 6 : 0));
    expect(sim.exp).toBe(before);
    expect(sim.pickups).toHaveLength(0);
    for (let i = 2; i <= 5; i++) {
      sim.elapsedMs = run.nextWave!;
      sim.step(1000 / 60, input);
      expect(run.waves).toBe(i);
    }
  }
});

it('波利大王跳躍有預警，招牌造成可見傷害，死亡只開一次免費寶箱', () => {
  const { sim } = field('swordsman', 'bash');
  const run = sim.firstRun!;
  run.jumps = 2;
  sim.elapsedMs = 82000;
  const input = { moveX: 0, moveY: 0 };
  sim.step(1000 / 60, input);
  const chief = sim.monstersById.get(run.bossId!)!;
  expect(chief.firstField).toBe('chief');
  expect(run.landing?.at).toBeCloseTo(sim.elapsedMs + 1600);
  run.charge = run.capacity;
  sim.step(1000 / 60, { ...input, signature: true });
  expect(chief.hp).toBe(chief.maxHp - 70);
  sim.killMonster(chief);
  sim.killMonster(chief);
  expect(sim.pickups.filter(p => p.id === run.prize)).toHaveLength(1);
  expect(run.landing).toBeUndefined();
  for (let i = 0; i < 90 && !sim.pendingPicker; i++) sim.stepIntermediate(1000 / 60, input);
  expect(sim.pendingPicker?.source).toBe('chest');
  expect(sim.zeny).toBe(0);
  expect(run.prize).toBeUndefined();
});

describe('初心者原野', () => {
  it('自選職業後首抽核心不示範，也不在技能冷卻時附加傷害', () => {
    const { sim, config } = field('mage', 'firebolt', false);
    sim.init({ ...config, firstRunDemo: false });
    sim.gainRunExp(sim.expNext);
    const choice = sim.pendingPicker!.choices.findIndex(c => c.targetId === 'firebolt');
    expect(choice).toBeGreaterThanOrEqual(0);
    sim.choosePickerOption(choice);
    const target = sim.spawnTestMonster({ defId: 'poring', x: sim.playerX + 160, y: sim.playerY, hp: 100 })!;
    sim.step(1000 / 60, { moveX: 0, moveY: 0, signature: true });
    expect(sim.monstersById.get(target)?.hp).toBe(100);
    expect(sim.firstRun).toMatchObject({ charge: 0, casts: 0, introduced: false });
  });

  it('舊版設定轉職時也會停用招牌與示範', () => {
    const { sim, config } = field('thief', 'envenom');
    sim.init({ ...config, noviceTrial: true });
    expect(sim.firstRun?.manual).toBe(false);
    sim.elapsedMs = 50000;
    const promoted = sim.promoteNovice(field('mage', 'firebolt').config);
    expect(promoted?.firstRun?.manual).toBe(false);
    sim.step(1000 / 60, { moveX: 0, moveY: 0, signature: true });
    expect(sim.firstRun).toMatchObject({ charge: 0, casts: 0, introduced: false });
  });

  it('開場十秒內可擊倒波利並選通用道具，職業技能不提前出現', () => {
    const { sim, config } = field('thief', 'envenom', false);
    sim.init({ ...config, noviceTrial: true });
    for (let i = 0; i < 600 && !sim.pendingPicker; i++) {
      sim.stepIntermediate(1000 / 60, { moveX: 0, moveY: 0, signature: true });
    }
    expect(sim.kills).toBeGreaterThan(0);
    expect(sim.pendingPicker?.choices.length).toBeGreaterThan(0);
    expect(sim.pendingPicker?.choices.some(c => c.kind === 'new_skill')).toBe(false);
    expect(sim.firstRun?.casts).toBe(0);
    expect(sim.promoteNovice(field('mage', 'firebolt').config)).toBeUndefined();
  });

  it('走動撿裝備並選道具後，畫面首次達到 50 秒就能轉職且保留戰利品', () => {
    const { sim, config } = field('thief', 'envenom', false);
    sim.init({ ...config, noviceTrial: true });
    const chosen = { ...field('mage', 'firebolt', false).config, firstRunDemo: false as const };
    sim.pickups.push({
      id: sim.nextEntityId++, kind: 'gear', itemId: 1202, x: sim.playerX + 80, y: sim.playerY,
      value: 1, magnetizing: false, vacuum: false, dead: false,
    });
    // 依戰場的 60 Hz 固定步往返，直接指定整數毫秒會跳過累加誤差。
    for (let frame = 0; frame < 2999; frame++) {
      sim.stepIntermediate(1000 / 60, { moveX: frame % 120 < 60 ? 1 : -1, moveY: 0 });
      if (sim.pendingPicker) sim.choosePickerOption(0);
    }
    expect(sim.getState().wave.elapsedMs).toBe(49983);
    expect(sim.promoteNovice(chosen)).toBeUndefined();
    const before = sim.step(1000 / 60, { moveX: -1, moveY: 0 });
    expect(before.wave.elapsedMs).toBe(50000);
    expect(before.loot.gear).toContainEqual(expect.objectContaining({ itemId: 1202 }));
    expect(Object.keys(before.player.runItems).length).toBeGreaterThan(0);
    const promoted = sim.promoteNovice(chosen);
    expect(promoted?.firstRun?.core, `模擬時間 ${sim.elapsedMs} 毫秒`).toBe('firebolt');
    expect(promoted?.player.runItems).toEqual(before.player.runItems);
    expect(promoted?.loot.gear).toEqual(before.loot.gear);
    expect(sim.promoteNovice(chosen)).toBeUndefined();
  });

  for (const [job, core] of [
    ['swordsman', 'bash'], ['mage', 'firebolt'], ['archer', 'double_strafe'],
    ['acolyte', 'holy_light'], ['merchant', 'mammonite'], ['thief', 'envenom'],
    ['ninja', 'shuriken'], ['taekwon', 'tornado_kick'], ['gunslinger', 'triple_action'],
  ] as const) {
    it(job + ' 轉職保留進度並補滿血，只施放正常技能，頭目仍於第 82 秒登場', () => {
      const { sim, config } = field('thief', 'envenom', false);
      sim.init({ ...config, noviceTrial: true });
      sim.hp = 1;
      sim.level = 3;
      sim.kills = 15;
      sim.elapsedMs = 50000;
      const chosen = { ...field(job, core, false).config, firstRunDemo: false as const };
      expect(sim.promoteNovice(chosen)?.firstRun?.core).toBe(core);
      expect(sim.promoteNovice(chosen)).toBeUndefined();
      expect(sim.config.character.job).toBe(job);
      expect(sim.level).toBe(3);
      expect(sim.kills).toBe(15);
      expect(sim.elapsedMs).toBe(50000);
      expect(sim.hp).toBe(sim.stats.maxHp);
      const skill = sim.skills.find(slot => slot.id === core)!;
      expect(skill).toBeDefined();
      expect(sim.monsters.filter(m => m.firstField === 'pack')).toHaveLength(10);
      const run = sim.firstRun!;
      expect(run.openingUntil).toBeUndefined();
      const before = run.gems;
      sim.pickups.push({
        id: sim.nextEntityId++, kind: 'gem', x: sim.playerX, y: sim.playerY,
        value: 1, dead: false, magnetizing: false, vacuum: false,
      });
      // 持續按住舊按鍵超過原本的示範時間，確認只由職業技能槽出招。
      for (let i = 0; i < 300; i++) {
        sim.stepIntermediate(1000 / 60, { moveX: 0, moveY: 0, signature: true });
        if (sim.pendingPicker) sim.choosePickerOption(0);
      }
      expect(skill.casts).toBeGreaterThan(0);
      expect(run.gems).toBeGreaterThan(before);
      expect(run).toMatchObject({ manual: false, charge: 0, casts: 0, introduced: false });
      expect(run.burst).toBeUndefined();
      sim.elapsedMs = 82000;
      sim.step(1000 / 60, { moveX: 0, moveY: 0 });
      expect(sim.firstRun?.bossId).toBeDefined();
    });
  }
});
