import { TestBed } from '@angular/core/testing';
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
import { EXPANDED_RUN_ITEM_LIST, EXPANDED_RUN_ITEM_SPECS } from '@entities/run-item';
import { decodeRunSnapshot, encodeRunSnapshot } from '@entities/run-session';
import { TranslateService } from '@shared/lib/i18n';
import type { AssetManifest } from '@shared/lib/assets';

import { createBattleSimulator } from './battle-simulator';
import type { BattleInitConfig, BattleInput } from './battle-state';
import { buildRunItemHudView, buildSummaryRunItems } from './battle-view-builders';
import { createMulberry32 } from './deterministic-rng';
import { rollChestChoices } from './picker-system';

const IDLE_INPUT: BattleInput = { moveX: 0, moveY: 0 };
const RIGHT_INPUT: BattleInput = { moveX: 1, moveY: 0 };

function makeCharacter(
  statOverrides: Partial<CharacterStats> = {},
  weaponCards: (number | null)[] = [],
): { readonly character: Character; readonly stash: AccountStash } {
  const base = createCharacter(
    {
      name: 'E4Hero',
      job: 'swordsman',
      slot: 0,
      look: DEFAULT_CHARACTER_LOOK,
      stats: initialStats(),
    },
    { id: 'e4-hero-1', createdAt: 1, characters: [] },
  );
  const weaponUid = weaponCards.length > 0 ? 'wep-1' : undefined;
  const inventory = weaponUid
    ? [{ uid: weaponUid, itemId: 1104, quality: 2, cards: weaponCards }]
    : [];
  return {
    character: {
      ...base,
      level: 20,
      jobLevel: 10,
      stats: { ...base.stats, ...statOverrides },
      equipped: weaponUid ? { ...base.equipped, weapon: weaponUid } : base.equipped,
    },
    stash: normalizeAccountStash({ inventory, cards: {} }),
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
    seed: 20261208,
    expandedContent: true,
    ...overrides,
  };
}

function scriptedRng(values: readonly number[], fallback = 0.99): () => number {
  let index = 0;
  return () => (index < values.length ? values[index++]! : fallback);
}

/** 透過正式 RunSnapshot 載入指定局內道具槽位（測試實戰效果與續玩一致路徑）。 */
function withRunItem(
  sim: ReturnType<typeof createBattleSimulator>,
  config: BattleInitConfig,
  slot: 'potion' | 'elixir' | 'blessing' | 'dish',
  itemId: string,
  vals: readonly number[],
  quality = 2,
  extra?: Partial<ReturnType<typeof sim.toSnapshot>>,
): void {
  const snap = sim.toSnapshot();
  sim.fromSnapshot(
    {
      ...snap,
      runItems: [[slot, { item: itemId, vals: [...vals], quality }]],
      ...extra,
    },
    config,
  );
}

function stepUntilMonsterHits(
  sim: ReturnType<typeof createBattleSimulator>,
  maxSteps = 40,
  input: BattleInput = IDLE_INPUT,
): number {
  for (let i = 0; i < maxSteps; i++) {
    sim.step(50, input);
    const hit = sim
      .drainEvents()
      .find((e) => e.type === 'damage' && e.isPlayerTarget && e.skillId.startsWith('mob_'));
    if (hit && hit.type === 'damage') return hit.amount;
  }
  return 0;
}

describe('E4 料理與消耗品靜態資料、四語系、圖示與寶箱池', () => {
  it('收錄裁決的 5 種料理／消耗品（不含綠草解毒湯），並對應既有圖示與正確槽位', () => {
    expect(EXPANDED_RUN_ITEM_LIST.map((item) => item.id)).toEqual([
      'd_mugwort_mochi',
      'b_agi_scroll',
      'e_panacea_broth',
      'd_dragon_stew',
      'p_yggdrasil_brew',
    ]);
    expect(EXPANDED_RUN_ITEM_SPECS['d_mugwort_mochi']?.slot).toBe('dish');
    expect(EXPANDED_RUN_ITEM_SPECS['b_agi_scroll']?.slot).toBe('blessing');
    expect(EXPANDED_RUN_ITEM_SPECS['e_panacea_broth']?.slot).toBe('elixir');
    expect(EXPANDED_RUN_ITEM_SPECS['d_dragon_stew']?.slot).toBe('dish');
    expect(EXPANDED_RUN_ITEM_SPECS['p_yggdrasil_brew']?.slot).toBe('potion');
  });

  it('expandedContent 關閉時寶箱池與 HEAD 黃金一致且不消耗額外亂數；開啟時可抽到全部 5 種 E4 道具', () => {
    const rngOff = createMulberry32(77148);
    const rngDefault = createMulberry32(77148);
    const expandedIds = new Set(EXPANDED_RUN_ITEM_LIST.map((i) => i.id));
    const emptySet = new Set<string>();

    for (let i = 0; i < 60; i++) {
      const a = rollChestChoices({
        discovery: 0.2,
        easyMode: false,
        banishedIds: emptySet,
        focusedIds: emptySet,
        expandedContent: false,
        rng: rngOff,
      });
      const b = rollChestChoices({
        discovery: 0.2,
        easyMode: false,
        banishedIds: emptySet,
        focusedIds: emptySet,
        rng: rngDefault,
      });
      expect(a).toEqual(b);
      for (const c of a) {
        expect(expandedIds.has(c.targetId)).toBe(false);
      }
    }
    // 亂數序列步數完全一致
    expect(rngOff()).toBe(rngDefault());

    // 開啟時 5 種皆可進入候選池
    const rngOn = createMulberry32(88148);
    const seen = new Set<string>();
    for (let i = 0; i < 400 && seen.size < 5; i++) {
      const choices = rollChestChoices({
        discovery: 0.2,
        easyMode: false,
        banishedIds: emptySet,
        focusedIds: emptySet,
        expandedContent: true,
        rng: rngOn,
      });
      for (const c of choices) {
        if (expandedIds.has(c.targetId)) seen.add(c.targetId);
      }
    }
    expect([...seen].sort()).toEqual([...expandedIds].sort());
  });

  it('HUD 局內道具列與結算畫面建構器皆正確輸出 E4 道具圖示、名稱與疊層', async () => {
    TestBed.resetTestingModule();
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    const translate = (key: string, args?: Record<string, string | number>) => i18n.translate(key, args);
    const manifest = {
      items: {
        '554': { icon: 'items/554.png' },
        '607': { icon: 'items/607.png' },
      },
    } as unknown as AssetManifest;

    const slots = {
      dish: { item: 'd_mugwort_mochi', vals: [0.15], quality: 2 },
      potion: { item: 'p_yggdrasil_brew', vals: [0.35, 0.3], quality: 3 },
    };

    const hud = buildRunItemHudView({ runItemSlots: slots }, manifest);
    const filled = hud.slots.filter((entry) => entry.state === 'filled');
    expect(filled.map((entry) => entry.itemId)).toEqual(['p_yggdrasil_brew', 'd_mugwort_mochi']);
    expect(filled[0]?.icon).toBe('assets/items/607.png');
    expect(filled[0]?.nameKey).toBe('Brebaje de Yggdrasil');
    expect(filled[0]?.level).toBe(1);
    expect(filled[1]?.icon).toBe('assets/items/554.png');
    expect(filled[1]?.nameKey).toBe('Mochi de artemisa');

    const summaryItems = buildSummaryRunItems(slots, manifest, translate);
    expect(summaryItems).toEqual([
      { icon: 'assets/items/607.png', title: '天地樹果釀 +1', quality: 3 },
      { icon: 'assets/items/554.png', title: '艾草麻糬', quality: 2 },
    ]);
  });
});

describe('E3 方案 A 原作卡片 #4024 浮游生物卡片戰鬥整合', () => {
  it('expandedContent 關閉時插有 #4024 卡片也不施加睡眠且與未插狀態規則一致；開啟時可令一般怪睡眠，不死怪免疫', () => {
    const { character, stash } = makeCharacter({ str: 5, agi: 1, vit: 5, int: 1, dex: 20, luk: 1 }, [4024]);

    // 關閉擴充：即使 RNG 固定回傳 0 也不會觸發睡眠
    const simOff = createBattleSimulator();
    simOff.init(makeConfig(character, stash, { expandedContent: false, rng: () => 0.001 }));
    const pOff = simOff.getState().player;
    const poringOffId = simOff.spawnTestMonster({ defId: 'poring', x: pOff.x + 28, y: pOff.y, hp: 50000 });
    for (let i = 0; i < 30; i++) simOff.step(50, IDLE_INPUT);
    const poringOff = simOff.getState().monsters.find((m) => m.id === poringOffId);
    expect(poringOff?.statuses.sleepMs ?? 0).toBe(0);

    // 開啟擴充：攻擊波利會掛上 sleepMs > 0；不死屬性 orc_skeleton 免疫睡眠
    const simOn = createBattleSimulator();
    simOn.init(makeConfig(character, stash, { expandedContent: true, rng: () => 0.001 }));
    const pOn = simOn.getState().player;
    const poringOnId = simOn.spawnTestMonster({ defId: 'poring', x: pOn.x + 28, y: pOn.y, hp: 50000 });
    let slept = false;
    for (let i = 0; i < 40; i++) {
      simOn.step(50, IDLE_INPUT);
      const m = simOn.getState().monsters.find((x) => x.id === poringOnId);
      if ((m?.statuses.sleepMs ?? 0) > 0) {
        slept = true;
        break;
      }
    }
    expect(slept).toBe(true);

    const simUndead = createBattleSimulator();
    simUndead.init(makeConfig(character, stash, { expandedContent: true, rng: () => 0.001 }));
    const pU = simUndead.getState().player;
    const undeadId = simUndead.spawnTestMonster({ defId: 'orc_skeleton', x: pU.x + 28, y: pU.y, hp: 50000 });
    for (let i = 0; i < 30; i++) simUndead.step(50, IDLE_INPUT);
    const undead = simUndead.getState().monsters.find((m) => m.id === undeadId);
    expect(undead?.statuses.sleepMs ?? 0).toBe(0);
  });
});

describe('E4 五種擴充料理與消耗品實戰效果與續玩整合', () => {
  it('1. 艾草麻糬（d_mugwort_mochi）：同時降低擴充異常狀態施加機率與持續時間', () => {
    const { character, stash } = makeCharacter({ vit: 1, int: 1, agi: 1, luk: 1 });
    // poison_spore 基礎中毒率 10%（0.10）：無抗性時 roll 0.08 命中；+20% 艾草麻糬抗性後有效率 ~0.0792，roll 0.085 抵抗
    const runProbe = (withMochi: boolean, statusRoll: number) => {
      const sim = createBattleSimulator();
      const cfg = makeConfig(character, stash, {
        rng: scriptedRng([0.99, statusRoll], statusRoll),
      });
      sim.init(cfg);
      if (withMochi) {
        withRunItem(sim, cfg, 'dish', 'd_mugwort_mochi', [0.2], 3);
      }
      const origin = sim.getState().player;
      sim.spawnTestMonster({ defId: 'poison_spore', x: origin.x + 10, y: origin.y, hp: 99999 });
      stepUntilMonsterHits(sim);
      return sim.getState().player.statuses?.find((s) => s.id === 'poison');
    };

    // roll = 0.085：無麻糬命中，有 20% 麻糬被抵抗
    expect(runProbe(false, 0.085)).toBeDefined();
    expect(runProbe(true, 0.085)).toBeUndefined();

    // 兩者皆命中（roll = 0.01）時，有艾草麻糬的持續時間較短
    const basePoison = runProbe(false, 0.01);
    const mochiPoison = runProbe(true, 0.01);
    expect(basePoison).toBeDefined();
    expect(mochiPoison).toBeDefined();
    expect(mochiPoison!.durationMs).toBeLessThan(basePoison!.durationMs);
  });

  it('2. 敏捷祝福卷軸（b_agi_scroll）：提升移速與 FLEE，並使詛咒減速效果減半', () => {
    const { character, stash } = makeCharacter({ vit: 1, int: 1, agi: 1, luk: 1 });
    const simBase = createBattleSimulator();
    const cfgBase = makeConfig(character, stash, { rng: () => 0.99 });
    simBase.init(cfgBase);

    const simAgi = createBattleSimulator();
    const cfgAgi = makeConfig(character, stash, { rng: () => 0.99 });
    simAgi.init(cfgAgi);
    withRunItem(simAgi, cfgAgi, 'blessing', 'b_agi_scroll', [0.15], 3);

    const baseStats = simBase.getState().player.stats;
    const agiStats = simAgi.getState().player.stats;
    // 移速經原作遞減曲線後顯著提升，FLEE 準確 +6%
    expect(agiStats.speedMult).toBeGreaterThan(baseStats.speedMult + 0.13);
    expect(agiStats.flee).toBeCloseTo(baseStats.flee + 0.06, 5);

    // 比較未詛咒 vs 詛咒（moveSpeedMult = 0.6，減速 40%）下移動速度比例：
    // 無卷軸應為 0.60；持有卷軸應減半成 0.80
    const measureMoveSpeed = (withScroll: boolean, cursed: boolean) => {
      const sim = createBattleSimulator();
      const cfg = makeConfig(character, stash, { rng: () => 0.99 });
      sim.init(cfg);
      const extra = cursed
        ? {
            playerStatuses: [
              { id: 'curse', remainingMs: 5000, durationMs: 5000, tickAccMs: 0, stacks: 1 },
            ],
          }
        : undefined;
      if (withScroll) {
        withRunItem(sim, cfg, 'blessing', 'b_agi_scroll', [0.15], 3, extra);
      } else if (extra) {
        sim.fromSnapshot({ ...sim.toSnapshot(), ...extra }, cfg);
      }
      sim.step(50, RIGHT_INPUT);
      return sim.getState().player.vx;
    };

    const baseNormalVx = measureMoveSpeed(false, false);
    const baseCursedVx = measureMoveSpeed(false, true);
    expect(baseCursedVx / baseNormalVx).toBeCloseTo(0.6, 3);

    const scrollNormalVx = measureMoveSpeed(true, false);
    const scrollCursedVx = measureMoveSpeed(true, true);
    expect(scrollCursedVx / scrollNormalVx).toBeCloseTo(0.8, 3);
  });

  it('3. 萬能藥膳（e_panacea_broth）：中毒、出血與石化持續傷害依品質減免（0.5 即減半）且保留中毒 25% 下限', () => {
    const { character, stash } = makeCharacter({ vit: 5, int: 1, agi: 1, luk: 1 });

    const measureDotTick = (statusId: 'poison' | 'bleed' | 'petrify', withBroth: boolean) => {
      const sim = createBattleSimulator();
      const cfg = makeConfig(character, stash, { rng: () => 0.99 });
      sim.init(cfg);
      const snap = sim.toSnapshot();
      const statusEntry = { id: statusId, remainingMs: 4000, durationMs: 4000, tickAccMs: 0, stacks: 1 };
      if (withBroth) {
        withRunItem(sim, cfg, 'elixir', 'e_panacea_broth', [0.5], 3, {
          playerStatuses: [statusEntry],
        });
      } else {
        sim.fromSnapshot({ ...snap, playerStatuses: [statusEntry] }, cfg);
      }
      // 推進 600ms 觸發 1 次 0.5s DoT
      let dotDamage = 0;
      for (let i = 0; i < 12; i++) {
        sim.step(50, IDLE_INPUT);
        for (const e of sim.drainEvents()) {
          if (e.type === 'damage' && e.isPlayerTarget && e.skillId === `status_${statusId}`) {
            dotDamage += e.amount;
          }
        }
      }
      return dotDamage;
    };

    for (const statusId of ['poison', 'bleed', 'petrify'] as const) {
      const baseDmg = measureDotTick(statusId, false);
      const reducedDmg = measureDotTick(statusId, true);
      expect(baseDmg, `${statusId} 基準 DoT 應 > 0`).toBeGreaterThan(0);
      expect(reducedDmg, `${statusId} 滿品質萬能藥膳應減半`).toBe(Math.max(1, Math.round(baseDmg * 0.5)));
    }
  });

  it('4. 龍息元素燉鍋（d_dragon_stew）：減免水／火／風／地四屬性怪物傷害，不影響無屬性與不死屬性', () => {
    const { character, stash } = makeCharacter({ vit: 1, int: 1, agi: 1, luk: 1 });

    const measureHit = (monsterDefId: string, withStew: boolean) => {
      const sim = createBattleSimulator();
      const cfg = makeConfig(character, stash, { rng: () => 0.99 });
      sim.init(cfg);
      if (withStew) {
        withRunItem(sim, cfg, 'dish', 'd_dragon_stew', [0.2], 3);
      }
      const origin = sim.getState().player;
      sim.spawnTestMonster({ defId: monsterDefId, x: origin.x + 10, y: origin.y, hp: 99999 });
      return stepUntilMonsterHits(sim);
    };

    // 水（obeaune）、火（elder_willow）、風（goblin_1）、地（orc_warrior）皆應減傷 20%
    for (const elemMob of ['obeaune', 'elder_willow', 'goblin_1', 'orc_warrior']) {
      const baseHit = measureHit(elemMob, false);
      const stewHit = measureHit(elemMob, true);
      expect(baseHit).toBeGreaterThan(0);
      expect(stewHit, `${elemMob} 應受龍息元素燉鍋減傷`).toBeLessThan(baseHit);
    }

    // 無屬性（the_paper）與不死屬性（orc_skeleton）傷害不受影響
    for (const nonElemMob of ['the_paper', 'orc_skeleton']) {
      const baseHit = measureHit(nonElemMob, false);
      const stewHit = measureHit(nonElemMob, true);
      expect(baseHit).toBeGreaterThan(0);
      expect(stewHit, `${nonElemMob} 不應受四屬性燉鍋減傷`).toBe(baseHit);
    }
  });

  it('5. 天地樹果釀（p_yggdrasil_brew）：HP <= 20% 時自動回復 35% MaxHP 並清除所有異常狀態，每局限一次且續玩不重置', () => {
    const { character, stash } = makeCharacter({ vit: 10, int: 1, agi: 1, luk: 1 });
    const sim = createBattleSimulator();
    const cfg = makeConfig(character, stash, { rng: () => 0.99 });
    sim.init(cfg);

    const maxHp = sim.getState().player.maxHp;
    const thresholdHp = Math.floor(maxHp * 0.2);
    const startHp = thresholdHp + 8;
    // 掛上天地樹果釀（中位品質 35%）以及兩個擴充異常狀態（中毒 + 黑暗）
    withRunItem(sim, cfg, 'potion', 'p_yggdrasil_brew', [0.35], 2, {
      hp: startHp,
      playerStatuses: [
        { id: 'poison', remainingMs: 5000, durationMs: 5000, tickAccMs: 0, stacks: 1 },
        { id: 'blind', remainingMs: 5000, durationMs: 5000, tickAccMs: 0, stacks: 1 },
      ],
    });
    expect(sim.getState().player.statuses?.length).toBe(2);
    expect(sim.getState().player.yggdrasilBrewUsed).toBeUndefined();

    // 放一隻 orc_skeleton（基礎傷 18）把血打到 <= 20% MaxHP（但不致死）
    const origin = sim.getState().player;
    sim.spawnTestMonster({ defId: 'orc_skeleton', x: origin.x + 10, y: origin.y, hp: 99999 });

    let healedEventAmount = 0;
    for (let i = 0; i < 40; i++) {
      sim.step(50, IDLE_INPUT);
      for (const e of sim.drainEvents()) {
        if (e.type === 'heal') healedEventAmount += e.amount;
      }
      if (sim.getState().player.yggdrasilBrewUsed) break;
    }

    const afterTrigger = sim.getState().player;
    expect(afterTrigger.yggdrasilBrewUsed).toBe(true);
    expect(afterTrigger.statuses).toBeUndefined();
    expect(healedEventAmount).toBe(Math.round(maxHp * 0.35));
    expect(afterTrigger.hp).toBeGreaterThan(thresholdHp + Math.round(maxHp * 0.25));

    // 快照序列化 → 反序列化續玩：必須保留 p_yggdrasil_brew 與 yggdrasilBrewUsed = 1，不可再次觸發
    const rawJson = encodeRunSnapshot(sim.toSnapshot(1700000000000));
    const decoded = decodeRunSnapshot(rawJson);
    expect(decoded).not.toBeNull();
    expect(decoded?.yggdrasilBrewUsed).toBe(1);

    const resumed = createBattleSimulator();
    resumed.fromSnapshot(
      {
        ...decoded!,
        hp: startHp,
        playerStatuses: [
          { id: 'blind', remainingMs: 5000, durationMs: 5000, tickAccMs: 0, stacks: 1 },
        ],
      },
      cfg,
    );
    expect(resumed.getState().player.yggdrasilBrewUsed).toBe(true);
    expect(resumed.getState().player.runItemSlots.potion?.item).toBe('p_yggdrasil_brew');

    const rOrigin = resumed.getState().player;
    resumed.spawnTestMonster({ defId: 'orc_skeleton', x: rOrigin.x + 10, y: rOrigin.y, hp: 99999 });
    let resumedHeal = 0;
    for (let i = 0; i < 40; i++) {
      resumed.step(50, IDLE_INPUT);
      for (const e of resumed.drainEvents()) {
        if (e.type === 'heal') resumedHeal += e.amount;
      }
      if (resumed.getState().player.hp <= Math.round(maxHp * 0.2)) break;
    }
    expect(resumedHeal).toBe(0);
    // 已觸發過所以不再清除黑暗狀態
    expect(resumed.getState().player.statuses?.some((s) => s.id === 'blind')).toBe(true);
  });
});
