import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK, settleCharacterRun } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import type { RunSnapshotV1 } from '../saves/run-session/run-snapshot';
import { createTowerProgress, readTowerProgress } from '../modes/endless-tower/progress.rules';
import { towerFloorSpec, towerKillScore } from '../modes/endless-tower/floors.rules';
import { createBattleSimulator } from './battle-simulator';
import type { BattleEvent } from '../events/battle-event';
import type { BattleInitConfig } from './battle-init';
import type { BattleSimulator } from './simulator';
import type { BattleSkillModDelta } from '../characters/stats/stats.types';
import { savePickerHand } from '../progression/run-picker-snapshot';
import { createRuntimeSkillSlot, rollSkillUpgrade } from '../skills/skill-executor';
import { resolveStageScript } from '../spawning/wave-spawner';

const center = 1200;
const idle = { moveX: 0, moveY: 0 };

function config(overrides: Partial<BattleInitConfig> = {}): BattleInitConfig {
  return {
    character: createCharacter(
      { name: 'Acceptance', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'acceptance', createdAt: 1, characters: [] },
    ),
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    mapBounds: { width: 2400, height: 2400, spawnX: center, spawnY: center },
    rng: () => 0.95,
    ...overrides,
  };
}

function restore(settings: BattleInitConfig, changes: Partial<RunSnapshotV1> = {}): BattleSimulator {
  const sim = createBattleSimulator();
  sim.init(settings);
  sim.fromSnapshot({ ...sim.toSnapshot(0), expNext: 1_000_000, ...changes }, settings);
  sim.drainEvents();
  return sim;
}

function monster(id: string, offset: number, hp: number, y = center) {
  return { id, x: center + offset, y, hp, maxHp: hp };
}

function advance(sim: BattleSimulator, duration: number, input = idle): BattleEvent[] {
  const events: BattleEvent[] = [];
  for (let elapsed = 0; elapsed < duration; elapsed += 50) {
    sim.step(Math.min(50, duration - elapsed), input);
    events.push(...sim.drainEvents());
  }
  return events;
}

type DamageEvent = Extract<BattleEvent, { type: 'damage' }>;

function damage(events: readonly BattleEvent[], skillId?: string) {
  return events.filter((event): event is DamageEvent =>
    event.type === 'damage' && !event.isPlayerTarget && (!skillId || event.skillId === skillId),
  );
}

function skillFight(
  skillId: string,
  bosses: RunSnapshotV1['bosses'],
  upgrade?: { aspect: keyof BattleSkillModDelta; roll: number; rarity?: number },
  rng = 0.95,
) {
  const slot = createRuntimeSkillSlot(skillId, false);
  const entry = upgrade ? rollSkillUpgrade(slot, upgrade.rarity ?? 0, () => upgrade.roll) : undefined;
  if (upgrade) expect(entry?.aspect).toBe(upgrade.aspect);
  const hand = entry ? savePickerHand({
    source: 'level', level: 2, rerollsLeft: 0, banishesLeft: 0, rerollCardsLeft: 0, banishUpsLeft: 0, focusesLeft: 0, focusedIds: [], banishedIds: [],
    choices: [{
      id: 'upgrade', kind: 'upgrade_skill', targetId: skillId,
      titleKey: skillId, descriptionKey: skillId, icon: '', ...entry,
    }],
  }) : undefined;
  const sim = restore(config({ isStory: true, rng: () => rng }), {
    weapons: [{ id: slot.id, history: [] }], slots: [slot.id], bosses, hand, pendingLevelUps: entry ? 1 : 0,
  });
  if (entry) {
    expect(sim.getState().phase).toBe('picker');
    const state = sim.choosePickerOption(0);
    expect(state.phase).toBe('running');
    expect(state.player.skills.find((skill) => skill.id === skillId)?.history).toEqual([entry]);
  }
  return sim;
}

// soul_linker: xu、DU、Weapon.mod。升級骰出數值後，實際經 picker、施放與碰撞套用。
describe('C2 技能升級實戰', () => {
  it('C2 選擇 +damage 後，同條件下 Bash 命中傷害提高', () => {
    const targets = [monster('poring', 78, 100_000)];
    const base = damage(advance(skillFight('bash', targets), 500), 'bash');
    const upgraded = damage(advance(skillFight('bash', targets, { aspect: 'dmg', roll: 0 }), 500), 'bash');
    expect(base).toHaveLength(1);
    expect(upgraded).toHaveLength(1);
    expect(upgraded[0]?.amount).toBeGreaterThan(base[0]!.amount);
  });

  it('連刺每次出手只對有效目標結算一次傷害與命中聲', () => {
    const near = [monster('poring', 122, 100_000)];
    const events = advance(skillFight('pierce', near), 560);
    expect(events.filter(event => event.type === 'skill_cast' && event.skillId === 'pierce')).toHaveLength(1);
    expect(damage(events, 'pierce')).toHaveLength(1);
    expect(events.filter(event => event.type === 'sfx' && event.sound === 'ef_hit2')).toHaveLength(1);
    const noTargets = advance(skillFight('pierce', []), 560);
    expect(noTargets.some(event => event.type === 'skill_cast' && event.skillId === 'pierce')).toBe(false);
    expect(damage(noTargets, 'pierce')).toHaveLength(0);
  });

  it('C2 選擇 +area 後，Magnum Break 命中原範圍以外的敵人', () => {
    const baseSim = skillFight('magnum', []);
    const upgradedSim = skillFight('magnum', [], { aspect: 'area', roll: 0.4, rarity: 2 });
    for (const sim of [baseSim, upgradedSim]) {
      // 固定目標位置，避免等待首波時因怪物移動而跨過比較的範圍界線。
      sim.spawnTestMonster({ defId: 'poring', x: center + 65, y: center, hp: 100_000, statuses: { stunMs: 1000 } });
      sim.spawnTestMonster({ defId: 'poring', x: center, y: center + 160, hp: 100_000, statuses: { stunMs: 1000 } });
    }
    const base = damage(advance(baseSim, 420), 'magnum');
    const upgraded = damage(advance(upgradedSim, 420), 'magnum');
    expect(base).toHaveLength(1);
    expect(upgraded).toHaveLength(2);
    expect(upgraded.some((hit) => hit.y > center + 145)).toBe(true);
  });

  it('C2 選擇 -cd 後，兩次實際 Bash 施放的間隔縮短', () => {
    const targets = [monster('poring', 64, 100_000)];
    function interval(sim: BattleSimulator) {
      const casts: number[] = [];
      for (let index = 0; index < 125 && casts.length < 2; index++) {
        const state = sim.step(50, idle);
        if (sim.drainEvents().some((event) => event.type === 'skill_cast' && event.skillId === 'bash')) {
          casts.push(state.wave.elapsedMs);
        }
      }
      expect(casts).toHaveLength(2);
      return casts[1]! - casts[0]!;
    }
    expect(interval(skillFight('bash', targets, { aspect: 'cd', roll: 0.3, rarity: 2 })))
      .toBeLessThan(interval(skillFight('bash', targets)));
  });

  it('C2 選擇 +pierce 後，Acid Terror 的單發投射物穿透並傷及第二隻敵人', () => {
    const targets = [monster('poring', 72, 100_000), monster('poring', 140, 100_000)];
    const base = damage(advance(skillFight('acid_terror', targets, undefined, 0.05), 650), 'acid_terror');
    const upgraded = damage(advance(skillFight('acid_terror', targets, { aspect: 'pierce', roll: 0.7, rarity: 4 }, 0.05), 650), 'acid_terror');
    expect(base).toHaveLength(1);
    expect(upgraded).toHaveLength(2);
    expect(upgraded[1]?.x).toBeGreaterThan(upgraded[0]!.x);
  });
});

describe('E7 波次與戰局期限', () => {
  it('E7 塔規格為一般波 60 秒與 MVP 波 120 秒，模擬器尚未在 60 秒切換塔波次', () => {
    // main Tz=60、Az=120、ju() 回傳 seconds:h?Az:Tz。
    expect(towerFloorSpec(1)?.seconds).toBe(60);
    expect(towerFloorSpec(10)?.seconds).toBe(120);
    const tower = restore(config({ stageId: 'endless' }), { time: 59.95 });
    advance(tower, 50);
    expect(tower.getState().wave).toMatchObject({ elapsedMs: 60_000, waveIndex: 0 });
    expect(tower.getState().monsters).toHaveLength(0);

    const prontera = restore(config(), { time: 89.9 });
    expect(prontera.step(50, idle).wave.waveIndex).toBe(0);
    expect(prontera.step(50, idle).wave.waveIndex).toBe(1);
  });

  it('最終 MVP 登場後分批移除舊小怪，保留戰績、獎勵及後來生成的普通怪', () => {
    const sim = restore(config({ stageRampRules: true }), {
      time: 719.95, nextBoss: resolveStageScript('prontera').bosses.length - 1,
    });
    const poring = sim.spawnTestMonster({ defId: 'poring', x: 330, y: 330, hp: 2000 });
    const lunatic = sim.spawnTestMonster({ defId: 'lunatic', x: 1960, y: 1960, hp: 2000, elite: true });
    const prior = sim.toSnapshot(0);
    expect(advance(sim, 50)).toContainEqual(expect.objectContaining({ type: 'boss_announce', defId: 'mastering' }));
    const arriving = sim.getState();
    expect(arriving.monsters.some(({ id }) => id === poring)).toBe(true);
    const reinforcement = sim.spawnTestMonster({ defId: 'poring', x: 2020, y: 2020, hp: 2000 });
    const events = advance(sim, 1200);
    const after = sim.getState();
    expect(after.monsters.some(({ id }) => id === poring || id === lunatic)).toBe(false);
    expect(after.monsters.some(({ defId }) => defId === 'mastering')).toBe(true);
    expect(after.monsters.some(({ id }) => id === reinforcement)).toBe(true);
    expect(events.some(({ type }) => type === 'monster_die' || type === 'char_exp')).toBe(false);
    // 時間快轉會讓祭壇依時間出現，不算戰利品。
    const snapshot = sim.toSnapshot(0);
    expect({ ...snapshot, pickups: snapshot.pickups.filter(pickup => pickup['kind'] !== 'shrine') }).toMatchObject({
      kills: prior.kills, exp: prior.exp, charExp: prior.charExp, pickups: prior.pickups, runLoot: prior.runLoot,
    });
  });

  it('缺少新旗標的舊續玩保留普通怪與既有怪物縮放旗標', () => {
    const sim = restore(config(), {
      stageRampRules: undefined, monsterScalingRules: 1,
      time: 719.95, nextBoss: resolveStageScript('prontera').bosses.length - 1,
    });
    const poring = sim.spawnTestMonster({ defId: 'poring', x: 330, y: 330, hp: 2000 });
    advance(sim, 1250);
    expect(sim.getState().monsters.some(({ id }) => id === poring)).toBe(true);
    expect(sim.toSnapshot(0)).toMatchObject({ monsterScalingRules: 1 });
    expect(sim.toSnapshot(0).stageRampRules).toBeUndefined();
  });

  it.each([false, true])('下水道第三分鐘依版本旗標 %s 套用小頭目同組位置', (stageRampRules) => {
    const sim = restore(config({ stageId: 'sewer', stageRampRules }), { time: 179.95 });
    const names: string[] = [];
    for (let tick = 0; tick < 3; tick++) {
      const first = sim.getState().monsters.find(({ defId }) => defId === 'tarou_bite');
      const events = advance(sim, 50);
      const spawn = events.find((e): e is Extract<BattleEvent, { type: 'boss_announce' }> =>
        e.type === 'boss_announce' && e.tier === 'mini');
      expect(spawn).toBeDefined();
      names.push(spawn!.defId);
      if (stageRampRules && first) expect(Math.hypot(spawn!.x - first.x, spawn!.y - first.y)).toBeCloseTo(90);
    }
    expect(names).toEqual(['tarou_bite', 'tarou_plague', 'tarou_burrow']);
  });

  it('E7 MVP 限時與普通關卡總期限到期皆觸發流星雨和敗北', () => {
    // main Co.timeUp 回退 script.runLength+hostLag，Co.meteorRain 從期限開始（0s 預警、0.5s 特效、1.15s 落地）。
    const nextBoss = resolveStageScript('prontera').bosses.length;
    const fight = { nextBoss, hp: 1, bosses: [monster('mastering', 800, 52_000)] };
    const runDeadline = restore(config({ rng: () => 0 }), { ...fight, time: 899.95 });
    const deadlineEvents = advance(runDeadline, 3500);
    expect(deadlineEvents).toEqual(expect.arrayContaining([
      { type: 'announce', key: '¡Se acabó el tiempo! Lluvia de meteoritos' },
      expect.objectContaining({ type: 'fx', fx: 'tex_magic_target' }),
      expect.objectContaining({ type: 'fx', fx: 'str_meteor' }),
      expect.objectContaining({ type: 'damage', isPlayerTarget: true, skillId: 'hazard' }),
      { type: 'battle_end', victory: false },
    ]));
    expect(runDeadline.getState().phase).toBe('defeat');

    const mvpDeadline = restore(config({ rng: () => 0 }), { ...fight, time: 839.95, mvpUntil: 840 });
    expect(advance(mvpDeadline, 3500)).toEqual(expect.arrayContaining([
      { type: 'announce', key: '¡Se acabó el tiempo! Lluvia de meteoritos' },
      expect.objectContaining({ type: 'fx', fx: 'str_meteor' }),
      expect.objectContaining({ type: 'damage', isPlayerTarget: true, skillId: 'hazard' }),
      { type: 'battle_end', victory: false },
    ]));
    expect(mvpDeadline.getState().phase).toBe('defeat');
  });

  it('E7 擊敗最後頭目後仍可撿寶，滿 15 秒才結束並結算勝利', () => {
    // main Co.step：closeAt=lootUntil=time+ny；ny=15。
    const sim = restore(config(), {
      time: 720, nextBoss: resolveStageScript('prontera').bosses.length, mvpUntil: 840,
      pickups: [{ kind: 'zeny', x: center + 260, y: center, value: 42 }],
    });
    expect(sim.step(50, idle).phase).toBe('running');
    expect(sim.getState().pickups[0]?.magnetizing).toBe(true);
    advance(sim, 14_999);
    expect(sim.getState()).toMatchObject({ phase: 'running', loot: { zeny: 42 } });
    expect(advance(sim, 1)).toContainEqual({ type: 'battle_end', victory: true });
    expect(sim.getState().summary).toMatchObject({ victory: true, zenyEarned: 42 });
  });

  it('E7 塔進度能保存最高波次，模擬器的塔關卡目前仍從索引 0 啟動', () => {
    // main constructor this.startWave=t 和 Gg 的 bestWave。
    const progress = readTowerProgress(JSON.parse('{"reached":7,"best":6,"earned":10,"spent":0}'));
    expect(progress).toMatchObject({ reached: 7, best: 6 });
    expect(towerFloorSpec(progress!.reached)?.floor).toBe(7);
    const sim = createBattleSimulator();
    expect(sim.init(config({ stageId: 'endless' })).wave.waveIndex).toBe(0);
  });
});

describe('E8 頭目通告、生命與限時擊殺', () => {
  it('E8 最終 MVP 登場發出通告並設定 120 秒倒數', () => {
    // main Co：mvpUntil=time+tb，HUD timer 取 mvpUntil-time。
    const bosses = resolveStageScript('prontera').bosses;
    expect(bosses.at(-1)).toEqual({ id: 'mastering', t: 720 });
    const sim = restore(config(), { time: 719.9, nextBoss: bosses.length - 1 });
    expect(advance(sim, 50).some((event) => event.type === 'boss_announce')).toBe(false);
    expect(sim.getState().wave.mvpEnrageAtMs).toBeNull();
    expect(advance(sim, 50)).toContainEqual(expect.objectContaining({
      type: 'boss_announce', defId: 'mastering', tier: 'mvp',
    }));
    const wave = sim.getState().wave;
    expect(wave.mvpEnrageAtMs! - wave.elapsedMs).toBe(120_000);
  });

  it('E8 頭目受擊依傷害量扣血，公開狀態提供各頭目的 hp 和 maxHp', () => {
    // main HUD.bosses：bossFills[n].style.width = max(0, hp/maxHp*100)。
    const sim = skillFight('bash', [monster('orc_hero', 76, 22_500)]);
    const startHp = sim.getState().monsters[0]!.hp;
    const hits = damage(advance(sim, 500));
    const bashHits = damage(hits, 'bash');
    const end = sim.getState().monsters[0]!;
    expect(bashHits).toHaveLength(1);
    expect(end.maxHp).toBe(22_500);
    expect(end.hp).toBeCloseTo(startHp - hits.reduce((sum, hit) => sum + hit.amount, 0), 0);
    expect(end.hp / end.maxHp).toBeLessThan(1);
  });

  it('E8 MVP 期限到期發出流星雨通告一次（不狂暴頭目）', () => {
    // main Co.meteorRain：期限到時發出流星雨通告，頭目狂暴改由同組頭目被擊殺觸發（Co.killEnemy）。
    const sim = restore(config(), {
      time: 839.9, nextBoss: resolveStageScript('prontera').bosses.length, mvpUntil: 840,
      bosses: [monster('mastering', 800, 52_000)],
    });
    expect(sim.step(50, idle).wave.mvpEnraged).toBe(false);
    const onDeadline = advance(sim, 50);
    expect(onDeadline).toContainEqual({ type: 'announce', key: '¡Se acabó el tiempo! Lluvia de meteoritos' });
    expect(onDeadline.filter((event) => event.type === 'boss_enrage')).toHaveLength(0);
    expect(sim.getState().monsters[0]?.enraged).toBe(false);
    expect(advance(sim, 500).filter((event) => event.type === 'announce')).toHaveLength(0);
  });

  it('E8 擊殺 Mastering 寫入 MVP 統計，掉落並拾取專屬 4197 卡片', () => {
    // main Co.killEnemy 寫入 mvpsKilled；soul_linker de(4197,"mastering","accessory",1,...)。
    const settings = config({ rng: () => 0 });
    const sim = restore(settings, { bosses: [monster('mastering', 26, 1)] });
    const events = advance(sim, 1000);
    expect(events).toContainEqual(expect.objectContaining({ type: 'monster_die', defId: 'mastering', tier: 'mvp' }));
    expect(events).toContainEqual(expect.objectContaining({ type: 'pickup', kind: 'card', itemId: 4197 }));
    expect(sim.toSnapshot(0)).toMatchObject({ mvpsKilled: ['mastering'], runCards: [4197], bossKills: 1 });
    const summary = sim.abort();
    const character = settleCharacterRun(settings.character, {
      stage: summary.stageId, time: summary.elapsedMs / 1000, kills: summary.kills,
      level: summary.levelReached, win: summary.victory,
      baseExp: summary.baseExpGained, jobExp: summary.jobExpGained, mvps: summary.mvpsDefeated,
    });
    expect(summary.lootCards).toContain(4197);
    expect(character.mvpsDefeated).toContain('mastering');
  });
});

describe('E10 掉落與拾取', () => {
  it('E10 怪物死亡落下 Zeny 和裝備，實際拾取後進入本局帳本', () => {
    // main Co.killEnemy、Co.updatePickups、Co.collect。
    const sim = restore(config({ rng: () => 0 }), {
      bosses: [monster('poring', 110, 1)], weapons: [{ id: 'bash', history: [] }],
    });
    let death: BattleEvent[] = [];
    for (let frame = 0; frame < 8 && !death.some((event) => event.type === 'monster_die'); frame++) {
      death = advance(sim, 50);
    }
    expect(death).toContainEqual(expect.objectContaining({ type: 'monster_die', defId: 'poring' }));
    expect(sim.getState().pickups).toEqual(expect.arrayContaining([
      expect.objectContaining({ kind: 'zeny', value: expect.any(Number) }),
      expect.objectContaining({ kind: 'gear', itemId: 1202 }),
    ]));
    const picked = advance(sim, 1000);
    expect(picked).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'pickup', kind: 'zeny' }),
      expect.objectContaining({ type: 'pickup', kind: 'gear', itemId: 1202 }),
    ]));
    expect(sim.getState().loot.zeny).toBeGreaterThan(0);
    expect(sim.getState().loot.gear).toContainEqual(expect.objectContaining({ itemId: 1202 }));
  });

  it('E10 拾取半徑加成讓原範圍外的 Zeny 吸附並進帳', () => {
    // main Co.updatePickups；p_pickup 每點增 32 拾取半徑。
    const pile = { kind: 'zeny', x: center + 145, y: center, value: 17 };
    const withoutPotion = restore(config(), { pickups: [pile] });
    advance(withoutPotion, 600);
    expect(withoutPotion.getState().loot.zeny).toBe(0);
    expect(withoutPotion.getState().pickups).toMatchObject([{ magnetizing: false }]);

    const withPotion = restore(config(), { pickups: [pile], runItems: [['p_pickup', { vals: [1] }]] });
    expect(withPotion.getState().player.stats.pickupRadius - withoutPotion.getState().player.stats.pickupRadius).toBe(32);
    expect(withPotion.step(50, idle).pickups[0]?.magnetizing).toBe(true);
    expect(advance(withPotion, 550)).toContainEqual(expect.objectContaining({ type: 'pickup', kind: 'zeny', value: 17 }));
    expect(withPotion.getState().loot.zeny).toBe(17);
  });

  it('E10 寶箱餘額不足時保留，商人 12% 折扣使價格從 30 降到 26 Zeny', () => {
    // main Co.chestCost：round((30+25*t+1.5*t*t)*(1-stats.chestDiscount))。
    const chest = { kind: 'chest', x: center, y: center, value: 0 };
    const regular = restore(config(), { pickups: [chest], zeny: 26 });
    expect(regular.step(50, idle)).toMatchObject({ phase: 'running', loot: { zeny: 26, chestsOpened: 0 } });
    expect(regular.getState().pickups).toMatchObject([{ kind: 'chest' }]);

    const original = config();
    const merchant = config({
      character: { ...original.character, job: 'merchant' },
      testInitialTalentEffects: { 'merchant.0.good_eye': 3 },
    });
    const discount = restore(merchant, { pickups: [chest], zeny: 26 });
    expect(discount.getState().player.stats.chestDiscount).toBeCloseTo(0.12);
    expect(discount.step(50, idle)).toMatchObject({
      phase: 'picker', pendingPicker: { source: 'chest', chestCost: 26 }, loot: { zeny: 0, chestsOpened: 1 },
    });
    expect(discount.choosePickerOption(0).phase).toBe('running');
    expect(discount.getState().pickups).toHaveLength(0);
  });

  it('E10 傳說裝備保留稀有度並發出 drop_reveal 揭曉事件', () => {
    // main Co.collect 進入 state="reveal" 並發送 onDrop；drop-reveal 依佇列顯示。
    const sim = restore(config(), { pickups: [{ kind: 'loot', x: center, y: center, ref: 1202, quality: 4 }] });
    const events = advance(sim, 50);
    expect(events).toEqual(expect.arrayContaining([
      expect.objectContaining({ type: 'pickup', kind: 'gear', itemId: 1202 }),
      expect.objectContaining({ type: 'drop_reveal', kind: 'gear', itemId: 1202, quality: 4, tier: 1 }),
    ]));
    expect(sim.getState().loot.gear).toMatchObject([{ itemId: 1202, quality: 4 }]);
  });
});

describe('E12 擊殺連擊與計分', () => {
  function enterTower(floorsMode: boolean) {
    const settings = config({ stageId: 'endless', seed: 20261202, rng: undefined });
    const sim = createBattleSimulator();
    sim.init({
      ...settings,
      character: {
        ...settings.character,
        promotion: 'knight',
        stats: { str: 999, agi: 99, vit: 200, int: 10, dex: 99, luk: 20 },
      },
      towerProgress: {
        ...createTowerProgress(),
        ups: { damage: 99, speed: 12, hp: 10 },
        skills: ['magnum'],
      },
      towerStartFloor: 1,
      towerMaxFloor: 10,
      towerFloorsMode: floorsMode,
    });

    for (let picks = 0; sim.getState().phase === 'picker' && picks < 3; picks++) {
      const picker = sim.getState().pendingPicker;
      expect(['deity', 'tower']).toContain(picker?.source);
      sim.choosePickerOption(0);
    }
    expect(sim.getState().phase).toBe('running');
    // 塔的舊預選不再直接授予技能。此測試只驗證學會範圍技後的連擊。
    expect(sim.getState().player.skills.map(skill => skill.id)).not.toContain('magnum');
    sim.applyCheat({ kind: 'skill', id: 'magnum', level: 1 });
    sim.drainEvents();
    return sim;
  }

  function waitForTowerCombo(sim: BattleSimulator, target: number) {
    // 固定塔內敵人的距離與血量，讓連擊驗收只取決於擊殺及計時順序。
    for (let i = 0; i < target; i++) {
      const angle = 2 * Math.PI * i / target;
      sim.spawnTestMonster({ defId: 'poring', x: center + 50 * Math.cos(angle), y: center + 50 * Math.sin(angle), hp: 1 });
    }
    for (let elapsed = 0; elapsed < 25_000; elapsed += 50) {
      const previous = sim.getState().endless!;
      const current = sim.step(50, idle).endless!;
      const kills = sim.drainEvents().filter((event) => event.type === 'monster_die');
      if (current.combo >= target) return { previous, current, kills };
    }
    throw new Error('塔內未取得足夠連擊');
  }

  it('E12 連續擊殺使連擊遞增，3 秒到期後歸零並保留最高連擊', () => {
    // main tS=3、cA=20。
    const sim = restore(config({ isStory: true }), {
      weapons: [{ id: 'magnum', history: [] }],
      bosses: [monster('poring', 70, 1), monster('lunatic', -65, 1)],
    });
    expect(advance(sim, 420).filter((event) => event.type === 'monster_die')).toHaveLength(2);
    expect(sim.getState().combo).toMatchObject({ count: 2, best: 2, maxTimerMs: 3000 });
    advance(sim, 2999);
    expect(sim.getState().combo.count).toBe(2);
    advance(sim, 1);
    expect(sim.getState().combo).toMatchObject({ count: 0, best: 2 });
    expect(sim.abort().bestCombo).toBe(2);
  });

  it('E12 塔內每 20 連擊提高計分倍率，結算保存分數與最佳連擊', () => {
    // main @422813：擊殺先加連擊，再以當下倍率計分。
    expect(towerKillScore('mob', 1, 20)).toBe(11);
    expect(towerKillScore('mini', 1, 20)).toBe(440);
    expect(towerKillScore('mvp', 1, 20)).toBe(2750);

    const sim = enterTower(false);
    const { previous, current, kills } = waitForTowerCombo(sim, 20);
    expect(current.combo).toBe(previous.combo + kills.length);
    const expectedScores = Array.from({ length: kills.length }, (_, index) => {
      const combo = previous.combo + index + 1;
      return Math.min(30, 10 + Math.floor(combo / 20));
    });
    expect(current.score - previous.score).toBe(expectedScores.reduce((sum, score) => sum + score, 0));
    expect(current.comboMult).toBeCloseTo(expectedScores.at(-1)! / 10);
    expect(sim.abort().endless).toMatchObject({ score: current.score, bestCombo: current.bestCombo });
  });

  it.each([
    { mode: '無盡波次', floorsMode: false, floorsNext: null },
    { mode: '樓層選卡', floorsMode: true, floorsNext: 1 },
  ])('E12 $mode 的塔連擊三秒後歸零', ({ floorsMode, floorsNext }) => {
    // main @409542、@422813：兩種入塔模式都以 tS 重新填滿倒數。
    const sim = enterTower(floorsMode);
    const { current } = waitForTowerCombo(sim, 2);
    expect(sim.getState().combo.maxTimerMs).toBe(3000);
    expect(current.floorsNext).toBe(floorsNext);
    // 此擊殺在技能階段發生，同一模擬步接著消耗 50 ms。
    expect(current).toMatchObject({ state: 'fight', comboLeftMs: 2950 });

    sim.setPaused(true);
    advance(sim, 3000);
    expect(sim.getState().endless?.comboLeftMs).toBe(2950);
    sim.setPaused(false);

    expect(advance(sim, 2949, { moveX: 0, moveY: -1 }).filter((event) => event.type === 'monster_die')).toHaveLength(0);
    expect(sim.getState().endless).toMatchObject({ combo: current.combo, comboLeftMs: 1 });
    expect(sim.step(1, idle).endless).toMatchObject({ combo: 0, comboLeftMs: 0, bestCombo: current.bestCombo });
  });
});
