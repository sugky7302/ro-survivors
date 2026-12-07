import { describe, expect, it } from 'vitest';
import { normalizeAccountStash, type AccountStash } from '@entities/account-stash';
import {
  DEFAULT_CHARACTER_LOOK,
  createCharacter,
  initialStats,
  type Character,
  type CharacterStats,
} from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import { getMonster } from '@entities/monster';
import { decodeRunSnapshot, encodeRunSnapshot } from '@entities/run-session';
import {
  HARD_CC_IMMUNITY_SEC,
  MONSTER_STATUS_ATTACK_LIST,
} from '@entities/status-effect';

import { createBattleSimulator } from './battle-simulator';
import type { BattleInitConfig, BattleInput } from './battle-state';
import { createMulberry32 } from './deterministic-rng';
import { monsterStatusVisual } from '../lib/battle-scene';

const IDLE_INPUT: BattleInput = { moveX: 0, moveY: 0 };
const RIGHT_INPUT: BattleInput = { moveX: 1, moveY: 0 };

function makeCharacter(statOverrides: Partial<CharacterStats> = {}, job: 'swordsman' | 'mage' = 'swordsman'): {
  readonly character: Character;
  readonly stash: AccountStash;
} {
  const base = createCharacter(
    {
      name: 'StatusHero',
      job,
      slot: 0,
      look: DEFAULT_CHARACTER_LOOK,
      stats: initialStats(),
    },
    { id: 'status-hero-1', createdAt: 1, characters: [] },
  );
  return {
    character: {
      ...base,
      level: 20,
      jobLevel: 10,
      stats: { ...base.stats, ...statOverrides },
    },
    stash: normalizeAccountStash({ inventory: [], cards: {} }),
  };
}

function makeConfig(
  character: Character,
  stash: AccountStash,
  overrides: Partial<BattleInitConfig> = {},
): BattleInitConfig {
  return {
    character,
    stash,
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    seed: 20261207,
    expandedContent: true,
    ...overrides,
  };
}

/** 建立可切換序列值的決定性 RNG：依序回傳 values，用盡後改採 fallback 值。 */
function scriptedRng(values: readonly number[], fallback = 0.99): () => number {
  let index = 0;
  return () => {
    if (index < values.length) return values[index++]!;
    return fallback;
  };
}

/** 讓指定一般怪物在玩家身旁連續推進直到命中玩家。 */
function stepUntilMonsterHits(
  sim: ReturnType<typeof createBattleSimulator>,
  maxSteps = 40,
  input: BattleInput = IDLE_INPUT,
): void {
  for (let i = 0; i < maxSteps; i++) {
    sim.step(50, input);
    const events = sim.drainEvents();
    if (events.some((e) => e.type === 'damage' && e.isPlayerTarget && e.skillId.startsWith('mob_'))) {
      return;
    }
  }
}

describe('E3 一般怪物對玩家異常狀態（資料與戰鬥整合）', () => {
  it('MONSTER_STATUS_ATTACK_LIST 的每個 ID 皆存在於 141 種怪物目錄且全為一般怪（無頭目）', () => {
    for (const entry of MONSTER_STATUS_ATTACK_LIST) {
      const def = getMonster(entry.monsterId);
      expect(def, `怪物 ${entry.monsterId} 必須存在於目錄`).toBeDefined();
      expect(def?.tier, `怪物 ${entry.monsterId} 不可為頭目`).toBe('normal');
    }
  });

  it('expandedContent 關閉時與原廠行為黃金一致（零狀態施加、不額外消耗 RNG、HP/位置/擊殺全同）', () => {
    const { character, stash } = makeCharacter({ vit: 1, int: 1, agi: 1, luk: 1 });
    const simOffA = createBattleSimulator();
    const simOffB = createBattleSimulator();

    // 使用完全相同的固定種子，驗證關閉擴充時不會被狀態怪物干擾 RNG 或數值
    const rngA = createMulberry32(99144);
    const rngB = createMulberry32(99144);

    simOffA.init(makeConfig(character, stash, { expandedContent: false, rng: rngA }));
    simOffB.init(makeConfig(character, stash, { expandedContent: false, rng: rngB }));

    const origin = simOffA.getState().player;
    simOffA.spawnTestMonster({ defId: 'poison_spore', x: origin.x + 12, y: origin.y, hp: 99999 });
    simOffA.spawnTestMonster({ defId: 'skeleton', x: origin.x - 12, y: origin.y, hp: 99999 });
    simOffB.spawnTestMonster({ defId: 'poison_spore', x: origin.x + 12, y: origin.y, hp: 99999 });
    simOffB.spawnTestMonster({ defId: 'skeleton', x: origin.x - 12, y: origin.y, hp: 99999 });

    for (let i = 0; i < 60; i++) {
      simOffA.step(50, { moveX: 0.5, moveY: 0 });
      simOffB.step(50, { moveX: 0.5, moveY: 0 });
    }

    const stateA = simOffA.getState();
    const stateB = simOffB.getState();
    expect(stateA.player.statuses).toBeUndefined();
    expect(stateA.player.statusImmunityMs).toBeUndefined();
    expect(stateA.player.hp).toBe(stateB.player.hp);
    expect(stateA.player.x).toBe(stateB.player.x);
    expect(stateA.player.y).toBe(stateB.player.y);
    expect(stateA.wave.kills).toBe(stateB.wave.kills);
    expect(rngA()).toBe(rngB());
  });

  it('頭目（mini / mvp）在擴充開啟時不施加擴充異常狀態', () => {
    const { character, stash } = makeCharacter({ vit: 0, int: 0, agi: 0, luk: 0 });
    const sim = createBattleSimulator();
    sim.init(
      makeConfig(character, stash, {
        expandedContent: true,
        // 0.5 > flee(≈0.02) 避免閃避，0.0 < 任何狀態機率，若頭目有上狀態必觸發
        rng: scriptedRng([0.5, 0.0, 0.5, 0.0], 0.0),
      }),
    );
    const p = sim.getState().player;
    // 強制覆寫為 mini 階級，即使 defId 在一般怪名單中也應被 tier !== 'normal' 攔截
    sim.spawnTestMonster({ defId: 'poison_spore', tier: 'mini', x: p.x + 10, y: p.y, hp: 99999 });
    stepUntilMonsterHits(sim);
    expect(sim.getState().player.statuses).toBeUndefined();
  });

  it('一般怪物接觸攻擊施加中毒，受實際 VIT 抗性縮減時長，且中毒不讓 HP 低於 25% 下限並停止自然回血', () => {
    // 1. 低 VIT：毒魔菇接觸命中施加中毒（6.0 s）
    const lowVit = makeCharacter({ vit: 1, int: 1, agi: 1, luk: 1 });
    const sim = createBattleSimulator();
    // 0.05 > 低 AGI/LUK 的 flee（≈0.003）必命中，且 0.05 < 毒魔菇有效中毒率（≈0.098）必中毒
    sim.init(makeConfig(lowVit.character, lowVit.stash, { rng: () => 0.05 }));
    const origin = sim.getState().player;
    sim.spawnTestMonster({ defId: 'poison_spore', x: origin.x + 10, y: origin.y, hp: 99999 });

    stepUntilMonsterHits(sim);
    const poisoned = sim.getState().player.statuses?.find((s) => s.id === 'poison');
    expect(poisoned).toBeDefined();
    // VIT 1 + LUK 1/3 → 抗性約 1.33%，持續約 5.92 s
    expect(poisoned!.remainingMs).toBeGreaterThan(5500);
    expect(poisoned!.remainingMs).toBeLessThanOrEqual(6000);

    // 2. 高 VIT（100 VIT）：完全免疫中毒
    const fullVit = makeCharacter({ vit: 100, int: 1, agi: 1, luk: 1 });
    const simImmune = createBattleSimulator();
    simImmune.init(makeConfig(fullVit.character, fullVit.stash, { rng: () => 0.05 }));
    const p2 = simImmune.getState().player;
    simImmune.spawnTestMonster({ defId: 'poison_spore', x: p2.x + 10, y: p2.y, hp: 99999 });
    stepUntilMonsterHits(simImmune);
    expect(simImmune.getState().player.statuses).toBeUndefined();

    // 3. 中毒每 0.5 秒扣血且絕不低於 25% MaxHP（經快照設定為低血中毒驗證）
    const maxHp = sim.getState().player.maxHp;
    const floorHp = Math.ceil(maxHp * 0.25);
    const snap = sim.toSnapshot(1000);
    const lowHpSim = createBattleSimulator();
    lowHpSim.fromSnapshot(
      {
        ...snap,
        hp: floorHp + 2,
        playerStatuses: [{ id: 'poison', remainingMs: 5000, durationMs: 6000, tickAccMs: 0, stacks: 1 }],
      },
      makeConfig(lowVit.character, lowVit.stash, { rng: createMulberry32(7) }),
    );
    // 推進 2 秒（4 次 0.5 s tick）：HP 只能降到 floorHp，不可低於 25% 且不自然回血
    for (let i = 0; i < 40; i++) lowHpSim.step(50, IDLE_INPUT);
    expect(lowHpSim.getState().player.hp).toBe(floorHp);
    expect(lowHpSim.getState().player.dead).toBe(false);
  });

  it('一般怪物投射物（skel_archer）命中玩家可施加出血，且出血每 0.5 秒扣血並可致死', () => {
    const { character, stash } = makeCharacter({ vit: 1, agi: 1, luk: 1 });
    const sim = createBattleSimulator();
    // 0.05 > flee（≈0.003）必命中，且 0.05 < 邪骸弓箭手有效出血率（≈0.069）必出血
    sim.init(
      makeConfig(character, stash, {
        rng: () => 0.05,
        testInitialSkills: [],
      }),
    );
    const p = sim.getState().player;
    // 將邪骸弓箭手放在遠程射程內（200 px）讓其射出一般投射物
    sim.spawnTestMonster({ defId: 'skel_archer', x: p.x + 180, y: p.y, hp: 99999 });

    let bled = false;
    for (let i = 0; i < 120; i++) {
      sim.step(50, IDLE_INPUT);
      if (sim.getState().player.statuses?.some((s) => s.id === 'bleed')) {
        bled = true;
        break;
      }
    }
    expect(bled).toBe(true);

    // 驗證出血可致死（不受 25% HP 下限保護）
    const snap = sim.toSnapshot(2000);
    const lethalSim = createBattleSimulator();
    lethalSim.fromSnapshot(
      {
        ...snap,
        hp: 2,
        playerStatuses: [{ id: 'bleed', remainingMs: 5000, durationMs: 8000, tickAccMs: 0, stacks: 1 }],
      },
      makeConfig(character, stash, { rng: createMulberry32(9) }),
    );
    for (let i = 0; i < 20; i++) lethalSim.step(50, IDLE_INPUT);
    expect(lethalSim.getState().player.dead).toBe(true);
    expect(lethalSim.getState().player.hp).toBe(0);
  });

  it('硬控（暈眩）期間無法移動與攻擊，解除後享有 2 秒同狀態免疫期防止連續控制', () => {
    const { character, stash } = makeCharacter({ vit: 0, luk: 0 });
    const sim = createBattleSimulator();
    sim.init(
      makeConfig(character, stash, {
        rng: () => 0.01,
        testInitialSkills: ['bash'],
      }),
    );
    const snap = sim.toSnapshot(1000);
    // 透過快照施加 0.5 秒暈眩以精準觀察凍結移動、解除免疫期與免疫期後可再暈眩
    const stunSim = createBattleSimulator();
    stunSim.fromSnapshot(
      {
        ...snap,
        playerStatuses: [{ id: 'stun', remainingMs: 500, durationMs: 1500, tickAccMs: 0, stacks: 1 }],
      },
      makeConfig(character, stash, {
        rng: scriptedRng([0.99, 0.01, 0.99, 0.01, 0.99, 0.01], 0.01),
        testInitialSkills: ['bash'],
      }),
    );

    const startX = stunSim.getState().player.x;
    const startBashCd = stunSim.getState().player.skills.find((s) => s.id === 'bash')?.cooldownMs ?? 0;

    // 暈眩 300 ms 內持續向右移動：座標完全不變、技能冷卻也不推進
    for (let i = 0; i < 6; i++) stunSim.step(50, RIGHT_INPUT);
    expect(stunSim.getState().player.x).toBe(startX);
    expect(stunSim.getState().player.skills.find((s) => s.id === 'bash')?.cooldownMs).toBe(startBashCd);

    // 再推進 250 ms 使暈眩到期 → 立刻進入 2000 ms 硬控免疫期，且恢復移動
    for (let i = 0; i < 5; i++) stunSim.step(50, RIGHT_INPUT);
    const afterExpire = stunSim.getState().player;
    expect(afterExpire.statuses).toBeUndefined();
    expect(afterExpire.statusImmunityMs?.stun).toBeGreaterThan(1800);
    expect(afterExpire.statusImmunityMs?.stun).toBeLessThanOrEqual(HARD_CC_IMMUNITY_SEC * 1000);
    expect(afterExpire.x).toBeGreaterThan(startX);

    // 在 2 秒免疫期內讓邪骸骷髏（skeleton）命中玩家 → 不可再次暈眩
    stunSim.spawnTestMonster({
      defId: 'skeleton',
      x: stunSim.getState().player.x + 8,
      y: stunSim.getState().player.y,
      hp: 99999,
    });
    stepUntilMonsterHits(stunSim, 20);
    expect(stunSim.getState().player.statuses?.some((s) => s.id === 'stun')).toBeFalsy();
  });

  it('睡眠無法行動，受到直接傷害立即驚醒並進入 2 秒睡眠免疫', () => {
    const { character, stash } = makeCharacter({ vit: 0, int: 0, luk: 0 });
    const sim = createBattleSimulator();
    sim.init(makeConfig(character, stash, { rng: createMulberry32(42) }));
    const snap = sim.toSnapshot(1000);

    const sleepSim = createBattleSimulator();
    sleepSim.fromSnapshot(
      {
        ...snap,
        playerStatuses: [{ id: 'sleep', remainingMs: 4000, durationMs: 4000, tickAccMs: 0, stacks: 1 }],
      },
      // rng 0.99 避開閃避與再次催眠，確保驗證「受擊驚醒」
      makeConfig(character, stash, { rng: () => 0.99 }),
    );

    const startX = sleepSim.getState().player.x;
    sleepSim.step(50, RIGHT_INPUT);
    expect(sleepSim.getState().player.x).toBe(startX);
    expect(sleepSim.getState().player.statuses?.some((s) => s.id === 'sleep')).toBe(true);

    // 放一隻一般怪接觸攻擊玩家 → 受擊後睡眠立刻解除並進入 2 秒免疫
    sleepSim.spawnTestMonster({ defId: 'poring', x: startX + 8, y: sleepSim.getState().player.y, hp: 99999 });
    stepUntilMonsterHits(sleepSim, 30);

    const afterHit = sleepSim.getState().player;
    expect(afterHit.statuses?.some((s) => s.id === 'sleep')).toBeFalsy();
    expect(afterHit.statusImmunityMs?.sleep).toBe(HARD_CC_IMMUNITY_SEC * 1000);
  });

  it('沉默封鎖主動技能但保留普通攻擊與移動', () => {
    const { character, stash } = makeCharacter();
    const sim = createBattleSimulator();
    sim.init(makeConfig(character, stash, { testInitialSkills: ['bash'], rng: createMulberry32(55) }));
    const snap = sim.toSnapshot(1000);

    const silenceSim = createBattleSimulator();
    silenceSim.fromSnapshot(
      {
        ...snap,
        playerStatuses: [{ id: 'silence', remainingMs: 4000, durationMs: 4000, tickAccMs: 0, stacks: 1 }],
      },
      makeConfig(character, stash, { testInitialSkills: ['bash'], rng: createMulberry32(55) }),
    );

    const p = silenceSim.getState().player;
    const startX = p.x;
    silenceSim.spawnTestMonster({ defId: 'pupa', x: p.x + 40, y: p.y, hp: 99999 });

    let basicHit = false;
    let bashHit = false;
    for (let i = 0; i < 50; i++) {
      silenceSim.step(50, { moveX: 0.2, moveY: 0 });
      for (const e of silenceSim.drainEvents()) {
        if (e.type === 'damage' && !e.isPlayerTarget) {
          if (e.skillId === 'bash') bashHit = true;
          else basicHit = true;
        }
      }
    }
    expect(silenceSim.getState().player.x).toBeGreaterThan(startX);
    expect(basicHit).toBe(true);
    expect(bashHit).toBe(false);
  });

  it('黑暗降低命中（25% 失誤），詛咒降低移速（0.6x）與攻擊／LUK', () => {
    const { character, stash } = makeCharacter({ luk: 50 });

    // 1. 黑暗命中判定：rng=0.8 >= hitMult(0.75) 時攻擊完全失誤
    const baseSim = createBattleSimulator();
    baseSim.init(makeConfig(character, stash, { rng: () => 0.8 }));
    const snap = baseSim.toSnapshot(1000);

    const blindSim = createBattleSimulator();
    blindSim.fromSnapshot(
      {
        ...snap,
        playerStatuses: [{ id: 'blind', remainingMs: 5000, durationMs: 5000, tickAccMs: 0, stacks: 1 }],
      },
      makeConfig(character, stash, { rng: () => 0.8 }),
    );
    const bp = blindSim.getState().player;
    blindSim.spawnTestMonster({ defId: 'pupa', x: bp.x + 35, y: bp.y, hp: 99999 });
    let blindDamageEvents = 0;
    for (let i = 0; i < 40; i++) {
      blindSim.step(50, IDLE_INPUT);
      blindDamageEvents += blindSim.drainEvents().filter((e) => e.type === 'damage' && !e.isPlayerTarget).length;
    }
    expect(blindDamageEvents).toBe(0);

    // 2. 詛咒移速為正常的 0.6 倍
    const normalMoveSim = createBattleSimulator();
    normalMoveSim.fromSnapshot(snap, makeConfig(character, stash, { rng: () => 0.5 }));
    const curseMoveSim = createBattleSimulator();
    curseMoveSim.fromSnapshot(
      {
        ...snap,
        playerStatuses: [{ id: 'curse', remainingMs: 6000, durationMs: 6000, tickAccMs: 0, stacks: 1 }],
      },
      makeConfig(character, stash, { rng: () => 0.5 }),
    );

    const x0 = normalMoveSim.getState().player.x;
    for (let i = 0; i < 10; i++) {
      normalMoveSim.step(50, RIGHT_INPUT);
      curseMoveSim.step(50, RIGHT_INPUT);
    }
    const normalDist = normalMoveSim.getState().player.x - x0;
    const curseDist = curseMoveSim.getState().player.x - x0;
    expect(normalDist).toBeGreaterThan(0);
    expect(curseDist / normalDist).toBeCloseTo(0.6, 2);
  });

  it('快照序列化與續玩完整保存並恢復玩家擴充異常狀態與硬控免疫倒數', () => {
    const { character, stash } = makeCharacter({ vit: 0, int: 0, luk: 0 });
    const sim = createBattleSimulator();
    sim.init(makeConfig(character, stash, { rng: createMulberry32(144) }));
    const baseSnap = sim.toSnapshot(1000);

    const activeSim = createBattleSimulator();
    activeSim.fromSnapshot(
      {
        ...baseSnap,
        playerStatuses: [
          { id: 'poison', remainingMs: 4200, durationMs: 6000, tickAccMs: 250, stacks: 1 },
          { id: 'curse', remainingMs: 5100, durationMs: 6000, tickAccMs: 0, stacks: 1 },
        ],
        playerStatusImmunityMs: { stun: 1600 },
      },
      makeConfig(character, stash, { rng: createMulberry32(144) }),
    );

    // 走一步 100 ms 後存檔 → JSON 編碼／解碼 → 另一台模擬器續玩
    activeSim.step(50, IDLE_INPUT);
    activeSim.step(50, IDLE_INPUT);
    const saved = activeSim.toSnapshot(2000);
    const decoded = decodeRunSnapshot(encodeRunSnapshot(saved));
    expect(decoded).not.toBeNull();
    expect(decoded!.playerStatuses).toHaveLength(2);
    expect(decoded!.playerStatusImmunityMs?.['stun']).toBe(1500);

    const resumed = createBattleSimulator();
    resumed.fromSnapshot(decoded!, makeConfig(character, stash, { rng: createMulberry32(144) }));
    const resumedPlayer = resumed.getState().player;
    expect(resumedPlayer.statuses?.find((s) => s.id === 'poison')?.remainingMs).toBe(4100);
    expect(resumedPlayer.statuses?.find((s) => s.id === 'curse')?.remainingMs).toBe(5000);
    expect(resumedPlayer.statusImmunityMs?.stun).toBe(1500);

    // 續玩後 tickAccMs=350ms，再推進 200 ms（累計 550 ms >= 500 ms）應觸發一次中毒扣血
    const hpBefore = resumedPlayer.hp;
    for (let i = 0; i < 4; i++) resumed.step(50, IDLE_INPUT);
    expect(resumed.getState().player.hp).toBeLessThan(hpBefore);
  });
});

describe('E3 玩家對怪物異常狀態（睡眠／詛咒／沉默、頭目／不死免疫與場景視覺）', () => {
  it('expandedContent 關閉時不施加任何睡眠／詛咒／沉默，也不消耗額外 RNG（黃金一致）', () => {
    const { character, stash } = makeCharacter();
    const rngA = createMulberry32(14601);
    const rngB = createMulberry32(14601);

    const simPlain = createBattleSimulator();
    const simWithInflictors = createBattleSimulator();
    simPlain.init(makeConfig(character, stash, { expandedContent: false, rng: rngA }));
    simWithInflictors.init(
      makeConfig(character, stash, {
        expandedContent: false,
        rng: rngB,
        testStatusInflictors: [
          { statusId: 'sleep', chance: 1 },
          { statusId: 'curse', chance: 1 },
          { statusId: 'silence', chance: 1 },
        ],
      }),
    );

    const p = simPlain.getState().player;
    simPlain.spawnTestMonster({ defId: 'poring', x: p.x + 28, y: p.y, hp: 50000 });
    simWithInflictors.spawnTestMonster({ defId: 'poring', x: p.x + 28, y: p.y, hp: 50000 });

    for (let i = 0; i < 40; i++) {
      simPlain.step(50, IDLE_INPUT);
      simWithInflictors.step(50, IDLE_INPUT);
    }

    const mobA = simPlain.getState().monsters[0]!;
    const mobB = simWithInflictors.getState().monsters[0]!;
    expect(mobB.statuses.sleepMs).toBeUndefined();
    expect(mobB.statuses.curseMs).toBeUndefined();
    expect(mobB.statuses.silenceMs).toBeUndefined();
    expect(mobB.hp).toBe(mobA.hp);
    expect(rngA()).toBe(rngB());
  });

  it('一般怪物中睡眠後無法移動與攻擊，受下一次直接傷害時立刻驚醒，頭目與不死怪免疫睡眠', () => {
    const { character, stash } = makeCharacter();
    const sim = createBattleSimulator();
    // 1. 驗證施加睡眠、頭目免疫、不死免疫
    sim.init(
      makeConfig(character, stash, {
        expandedContent: true,
        rng: () => 0.01,
        testStatusInflictors: [{ statusId: 'sleep', chance: 1 }],
      }),
    );
    const p = sim.getState().player;
    const poringId = sim.spawnTestMonster({ defId: 'poring', x: p.x + 28, y: p.y, hp: 50000 })!;
    const bossId = sim.spawnTestMonster({ defId: 'poring', tier: 'mvp', x: p.x + 30, y: p.y, hp: 50000 })!;
    const zombieId = sim.spawnTestMonster({ defId: 'zombie', x: p.x + 30, y: p.y, hp: 50000 })!;

    // 推進到基本攻擊命中
    for (let i = 0; i < 30; i++) {
      sim.step(50, IDLE_INPUT);
      const mob = sim.getState().monsters.find((m) => m.id === poringId);
      if ((mob?.statuses.sleepMs ?? 0) > 0) break;
    }

    const afterHit = sim.getState().monsters;
    const poring = afterHit.find((m) => m.id === poringId)!;
    const boss = afterHit.find((m) => m.id === bossId)!;
    const zombie = afterHit.find((m) => m.id === zombieId)!;
    expect(poring.statuses.sleepMs).toBeGreaterThan(0);
    expect(monsterStatusVisual(poring.statuses)?.id).toBe('sleep');
    expect(boss.statuses.sleepMs).toBeUndefined();
    expect(zombie.statuses.sleepMs).toBeUndefined();

    // 2. 睡眠期間怪物停止移動與近戰攻擊；下一次受擊立刻驚醒（不攜帶再次催眠詞綴）
    const wakeSim = createBattleSimulator();
    wakeSim.init(makeConfig(character, stash, { expandedContent: true, rng: () => 0.4, testInitialSkills: [] }));
    const wp = wakeSim.getState().player;
    const sleeperId = wakeSim.spawnTestMonster({
      defId: 'poring',
      x: wp.x + 180,
      y: wp.y,
      hp: 50000,
      statuses: { sleepMs: 4000 },
    })!;
    const startMobX = wakeSim.getState().monsters.find((m) => m.id === sleeperId)!.x;
    for (let i = 0; i < 6; i++) wakeSim.step(50, IDLE_INPUT);
    expect(wakeSim.getState().monsters.find((m) => m.id === sleeperId)!.x).toBe(startMobX);

    // 貼近讓普攻命中 → 睡眠立刻解除（sleepMs 歸 0 並自公開快照省略）
    const wakeHitSim = createBattleSimulator();
    wakeHitSim.init(makeConfig(character, stash, { expandedContent: true, rng: () => 0.4 }));
    const hp0 = wakeHitSim.getState().player;
    const wakeTargetId = wakeHitSim.spawnTestMonster({
      defId: 'poring',
      x: hp0.x + 25,
      y: hp0.y,
      hp: 50000,
      statuses: { sleepMs: 4000 },
    })!;
    let woke = false;
    for (let i = 0; i < 40; i++) {
      wakeHitSim.step(50, IDLE_INPUT);
      const hit = wakeHitSim.drainEvents().some((e) => e.type === 'damage' && !e.isPlayerTarget);
      if (hit) {
        woke = wakeHitSim.getState().monsters.find((m) => m.id === wakeTargetId)?.statuses.sleepMs === undefined;
        break;
      }
    }
    expect(woke).toBe(true);
  });

  it('詛咒降低怪物移速（0.6x）與對玩家攻擊力（0.75x），沉默阻止遠程怪發射投射物，且場景視覺可辨識', () => {
    const { character, stash } = makeCharacter({ vit: 1, agi: 1, luk: 1 });

    // 1. 詛咒移速比對（普通波利 vs 詛咒波利）
    const normalSim = createBattleSimulator();
    const cursedSim = createBattleSimulator();
    normalSim.init(makeConfig(character, stash, { expandedContent: true, rng: () => 0.99, testInitialSkills: [] }));
    cursedSim.init(makeConfig(character, stash, { expandedContent: true, rng: () => 0.99, testInitialSkills: [] }));
    const p = normalSim.getState().player;
    const nId = normalSim.spawnTestMonster({ defId: 'poring', x: p.x + 200, y: p.y, hp: 50000 })!;
    const cId = cursedSim.spawnTestMonster({
      defId: 'poring',
      x: p.x + 200,
      y: p.y,
      hp: 50000,
      statuses: { curseMs: 6000 },
    })!;
    expect(monsterStatusVisual(cursedSim.getState().monsters.find((m) => m.id === cId)!.statuses)?.id).toBe('curse');

    for (let i = 0; i < 10; i++) {
      normalSim.step(50, IDLE_INPUT);
      cursedSim.step(50, IDLE_INPUT);
    }
    const normalTravel = p.x + 200 - normalSim.getState().monsters.find((m) => m.id === nId)!.x;
    const cursedTravel = p.x + 200 - cursedSim.getState().monsters.find((m) => m.id === cId)!.x;
    expect(normalTravel).toBeGreaterThan(0);
    expect(cursedTravel / normalTravel).toBeCloseTo(0.6, 2);

    // 2. 詛咒降低怪物接觸傷害（高傷怪確保扣血差異明顯）
    const dmgNormal = createBattleSimulator();
    const dmgCurse = createBattleSimulator();
    dmgNormal.init(makeConfig(character, stash, { expandedContent: true, rng: () => 0.99, testInitialSkills: [] }));
    dmgCurse.init(makeConfig(character, stash, { expandedContent: true, rng: () => 0.99, testInitialSkills: [] }));
    const dp = dmgNormal.getState().player;
    dmgNormal.spawnTestMonster({ defId: 'bigfoot', x: dp.x + 10, y: dp.y, hp: 50000 });
    dmgCurse.spawnTestMonster({ defId: 'bigfoot', x: dp.x + 10, y: dp.y, hp: 50000, statuses: { curseMs: 6000 } });
    const hpStart = dmgNormal.getState().player.hp;
    stepUntilMonsterHits(dmgNormal, 30);
    stepUntilMonsterHits(dmgCurse, 30);
    const takenNormal = hpStart - dmgNormal.getState().player.hp;
    const takenCurse = hpStart - dmgCurse.getState().player.hp;
    expect(takenNormal).toBeGreaterThan(0);
    expect(takenCurse).toBeLessThan(takenNormal);

    // 3. 沉默封鎖遠程一般怪（skel_archer）發射箭矢
    const silenceSim = createBattleSimulator();
    silenceSim.init(makeConfig(character, stash, { expandedContent: true, rng: () => 0.5, testInitialSkills: [] }));
    const sp = silenceSim.getState().player;
    const archerId = silenceSim.spawnTestMonster({
      defId: 'skel_archer',
      x: sp.x + 200,
      y: sp.y,
      hp: 50000,
      statuses: { silenceMs: 5000 },
    })!;
    expect(monsterStatusVisual(silenceSim.getState().monsters.find((m) => m.id === archerId)!.statuses)?.id).toBe(
      'silence',
    );
    let monsterArrows = 0;
    for (let i = 0; i < 60; i++) {
      silenceSim.step(50, IDLE_INPUT);
      monsterArrows += silenceSim.getState().projectiles.filter((proj) => proj.owner === 'monster').length;
    }
    expect(monsterArrows).toBe(0);
  });

  it('續玩快照保留擴充模式設定，續玩後對怪物異常狀態施加維持生效', () => {
    const { character, stash } = makeCharacter();
    const sim = createBattleSimulator();
    sim.init(
      makeConfig(character, stash, {
        expandedContent: true,
        rng: () => 0.01,
        testStatusInflictors: [{ statusId: 'curse', chance: 1 }],
      }),
    );
    const saved = decodeRunSnapshot(encodeRunSnapshot(sim.toSnapshot(1500)))!;
    expect(saved.expandedContent).toBe(true);

    const resumed = createBattleSimulator();
    // 即使呼叫端設定改為 false，快照鎖定的 expandedContent: true 仍維持生效
    resumed.fromSnapshot(
      saved,
      makeConfig(character, stash, {
        expandedContent: false,
        rng: () => 0.01,
        testStatusInflictors: [{ statusId: 'curse', chance: 1 }],
      }),
    );
    const rp = resumed.getState().player;
    const mobId = resumed.spawnTestMonster({ defId: 'poring', x: rp.x + 26, y: rp.y, hp: 50000 })!;
    for (let i = 0; i < 30; i++) {
      resumed.step(50, IDLE_INPUT);
      if ((resumed.getState().monsters.find((m) => m.id === mobId)?.statuses.curseMs ?? 0) > 0) break;
    }
    expect(resumed.getState().monsters.find((m) => m.id === mobId)?.statuses.curseMs).toBeGreaterThan(0);
  });
});
