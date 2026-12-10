import { localeFixtureTranslator } from '@shared/lib/i18n/testing';
import { describe, expect, it } from 'vitest';
import { normalizeAccountStash, type AccountStash, type GearInstance } from '@entities/account-stash';
import { EXPANDED_CARD_CATALOG, listExpandedGenericDropCards } from '@entities/card';
import { DEFAULT_CHARACTER_LOOK, createCharacter, initialStats, type Character } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import { getMonsterAttributes } from '@entities/monster';
import { decodeRunSnapshot, encodeRunSnapshot } from '@entities/run-session';

import { CARD_DROP_RATE_BOSS, elementalMultiplier } from './battle-constants';
import { createBattleSimulator } from './simulation/battle-simulator';
import type { BattleInitConfig } from './battle-state';
import { buildDropRevealItemView, buildSummaryLootItems } from './battle-view-builders';
import {
  EMPTY_BUFF_SNAPSHOT,
  computeMonsterDamageToPlayer,
  computeSkillDamage,
  createEmptyMonsterStatuses,
} from './combat/damage-pipeline';
import { createMulberry32 } from './deterministic-rng';
import { rollMonsterDeathDrops } from './loot/loot-system';
import { computeBattleStats } from './player/player-init';
import { createRuntimeMonster } from './spawning/wave-spawner';

function makeHeroAndStash(options: {
  readonly job?: 'swordsman' | 'mage';
  readonly weaponCards?: readonly (number | null)[];
  readonly shieldCards?: readonly (number | null)[];
  readonly garmentCards?: readonly (number | null)[];
} = {}): { readonly character: Character; readonly stash: AccountStash } {
  const base = createCharacter(
    {
      name: 'Tester',
      job: options.job ?? 'swordsman',
      slot: 0,
      look: DEFAULT_CHARACTER_LOOK,
      stats: initialStats(),
    },
    { id: 'exp-battle-hero', createdAt: 1, characters: [] },
  );

  const inventory: GearInstance[] = [];
  const equipped: Record<string, string> = {};

  if (options.weaponCards) {
    inventory.push({
      uid: 'eq-weapon',
      itemId: 1104, // Falchion (weapon)
      quality: 3,
      affixes: [],
      cards: [...options.weaponCards],
      refine: 0,
      ilvl: 1,
      tier: 1,
    });
    equipped['weapon'] = 'eq-weapon';
  }
  if (options.shieldCards) {
    inventory.push({
      uid: 'eq-shield',
      itemId: 2102, // Guard (shield)
      quality: 3,
      affixes: [],
      cards: [...options.shieldCards],
      refine: 0,
      ilvl: 1,
      tier: 1,
    });
    equipped['shield'] = 'eq-shield';
  }
  if (options.garmentCards) {
    inventory.push({
      uid: 'eq-garment',
      itemId: 2503, // Muffler (garment)
      quality: 3,
      affixes: [],
      cards: [...options.garmentCards],
      refine: 0,
      ilvl: 1,
      tier: 1,
    });
    equipped['garment'] = 'eq-garment';
  }

  const character: Character = {
    ...base,
    stats: { str: 25, agi: 10, vit: 20, int: 25, dex: 15, luk: 10 },
    equipped,
  };
  const stash = normalizeAccountStash({ inventory });
  return { character, stash };
}

function makeBattleConfig(
  character: Character,
  stash: AccountStash,
  extra: Partial<BattleInitConfig> = {},
): BattleInitConfig {
  return {
    character,
    stash,
    stageId: 'prontera',
    difficulty: { ...DEFAULT_DIFFICULTY },
    seed: 13801,
    rng: createMulberry32(13801),
    ...extra,
  };
}

describe('擴充內容接線至戰鬥（E1 屬性相剋、E2 擴充卡片、頭目掉落與續玩鎖定）', () => {
  it('非擴充模式（預設 false）下，同一種子與操作之完整戰鬥結果完全不受裝備上的擴充卡片影響', () => {
    const plain = makeHeroAndStash({ weaponCards: [null, null], shieldCards: [null] });
    const withExpandedCards = makeHeroAndStash({ weaponCards: [4126, 4126], shieldCards: [4340] });

    const runTenSeconds = (cfg: BattleInitConfig) => {
      const sim = createBattleSimulator();
      sim.init(cfg);
      for (let i = 0; i < 200; i++) {
        const angle = (i % 40) * 0.15;
        const state = sim.step(50, { moveX: Math.cos(angle), moveY: Math.sin(angle) });
        if (state.phase === 'picker') {
          sim.choosePickerOption(0);
        }
      }
      const s = sim.getState();
      return {
        phase: s.phase,
        elapsedMs: s.wave.elapsedMs,
        hp: s.player.hp,
        maxHp: s.player.maxHp,
        level: s.player.level,
        exp: s.player.exp,
        kills: s.wave.kills,
        zeny: s.loot.zeny,
        cards: s.loot.cards,
        monsterCount: s.monsters.length,
        monsterHps: s.monsters.map((m) => [m.defId, m.hp]),
        damageLog: s.damageLog.map((d) => [d.skillId, d.totalDamage]),
      };
    };

    const baseline = runTenSeconds(makeBattleConfig(plain.character, plain.stash));
    const explicitFalse = runTenSeconds(
      makeBattleConfig(withExpandedCards.character, withExpandedCards.stash, { expandedContent: false }),
    );

    expect(explicitFalse).toEqual(baseline);
    expect(elementalMultiplier('ghost', 'ink_snake', false)).toBe(1);
    expect(elementalMultiplier('ghost', 'ink_serpent', false)).toBe(1);
    expect(elementalMultiplier('fire', 'fabre', false)).toBe(1.5);
  });

  it('擴充模式開啟時改用 RO 10×10×4 屬性表，不同屬性等級影響傷害倍率', () => {
    // 確認目標屬性等級：poring = Water Lv1、kraken = Water Lv4、ghostring = Ghost Lv4
    expect(getMonsterAttributes('poring')).toMatchObject({ element: 'water', elementLevel: 1 });
    expect(getMonsterAttributes('kraken')).toMatchObject({ element: 'water', elementLevel: 4 });
    expect(getMonsterAttributes('ghostring')).toMatchObject({ element: 'ghost', elementLevel: 4 });

    // 風屬性對水 Lv1 = 1.50x、對水 Lv4 = 2.00x（非擴充模式兩者皆為 1.5x）
    expect(elementalMultiplier('wind', 'poring', false)).toBe(1.5);
    expect(elementalMultiplier('wind', 'kraken', false)).toBe(1.5);
    expect(elementalMultiplier('wind', 'poring', true)).toBe(1.5);
    expect(elementalMultiplier('wind', 'kraken', true)).toBe(2);

    // 無屬性對念 Lv4（Ghostring）：非擴充模式 1x，擴充模式依 RO 表為 0x
    expect(elementalMultiplier('neutral', 'ghostring', false)).toBe(1);
    expect(elementalMultiplier('neutral', 'ghostring', true)).toBe(0);

    // 透過 computeSkillDamage 驗證實際傷害隨屬性等級變化
    const { character, stash } = makeHeroAndStash({ job: 'mage' });
    const { stats, derived } = computeBattleStats({
      character,
      stash,
      runLevel: 1,
      passives: {},
      runItems: {},
      expandedContent: true,
    });
    const common = {
      rawDamage: 200,
      skillId: 'lightning_bolt',
      isBasic: false,
      element: 'wind',
      stats,
      derived,
      buffs: EMPTY_BUFF_SNAPSHOT,
      playerJobId: 'mage',
      lowHp: false,
      playerStill: false,
      comboDmgMult: 1,
      easyMode: false,
      monsterIsBoss: false,
      monsterIsElite: false,
      monsterStatuses: createEmptyMonsterStatuses(),
      expandedContent: true,
      rng: () => 0.5,
    };

    const vsWaterLv1 = computeSkillDamage({ ...common, monsterDefId: 'poring' });
    const vsWaterLv4 = computeSkillDamage({ ...common, monsterDefId: 'kraken' });
    expect(vsWaterLv1.elementMult).toBe(1.5);
    expect(vsWaterLv4.elementMult).toBe(2);
    expect(vsWaterLv4.amount).toBeGreaterThan(vsWaterLv1.amount);
  });

  it('擴充模式開啟時米洛斯卡片（4126）對大型怪物增傷 15%，關閉時忽略', () => {
    const plain = makeHeroAndStash({ weaponCards: [null] });
    const minorous = makeHeroAndStash({ weaponCards: [4126] });

    const plainExpanded = computeBattleStats({
      character: plain.character,
      stash: plain.stash,
      runLevel: 1,
      passives: {},
      runItems: {},
      expandedContent: true,
    });
    const minorousExpanded = computeBattleStats({
      character: minorous.character,
      stash: minorous.stash,
      runLevel: 1,
      passives: {},
      runItems: {},
      expandedContent: true,
    });
    const minorousOff = computeBattleStats({
      character: minorous.character,
      stash: minorous.stash,
      runLevel: 1,
      passives: {},
      runItems: {},
      expandedContent: false,
    });

    expect(minorousExpanded.stats.atk).toBe(plainExpanded.stats.atk + 5);
    expect(minorousOff.stats.atk).toBe(plainExpanded.stats.atk);
    expect(minorousExpanded.loadout.expandedAttackModifiers).toHaveLength(1);
    expect(minorousOff.loadout.expandedAttackModifiers).toHaveLength(0);

    // 固定 rawDamage 驗證對大型怪（bigfoot）套用 1.15x，對中型怪（poring）不套用
    const hitParams = {
      rawDamage: 200,
      skillId: 'bash',
      isBasic: false,
      element: 'neutral',
      stats: plainExpanded.stats,
      derived: plainExpanded.derived,
      buffs: EMPTY_BUFF_SNAPSHOT,
      playerJobId: 'swordsman',
      lowHp: false,
      playerStill: false,
      comboDmgMult: 1,
      easyMode: false,
      monsterIsBoss: false,
      monsterIsElite: false,
      monsterStatuses: createEmptyMonsterStatuses(),
      expandedContent: true,
      rng: () => 0.5,
    };

    const plainVsLarge = computeSkillDamage({
      ...hitParams,
      monsterDefId: 'bigfoot',
      expandedCardAttackModifiers: [],
    });
    const minorousVsLarge = computeSkillDamage({
      ...hitParams,
      monsterDefId: 'bigfoot',
      expandedCardAttackModifiers: minorousExpanded.loadout.expandedAttackModifiers,
    });
    const plainVsMedium = computeSkillDamage({
      ...hitParams,
      monsterDefId: 'poring',
      expandedCardAttackModifiers: [],
    });
    const minorousVsMedium = computeSkillDamage({
      ...hitParams,
      monsterDefId: 'poring',
      expandedCardAttackModifiers: minorousExpanded.loadout.expandedAttackModifiers,
    });

    expect(minorousVsLarge.amount).toBe(Math.round(plainVsLarge.amount * 1.15));
    expect(minorousVsMedium.amount).toBe(plainVsMedium.amount);
  });

  it('擴充模式開啟時玩偶熊（4340）對不死種族減傷 30%，配獸人腐屍（4071）跨乘區達 0.49x', () => {
    const plain = makeHeroAndStash({ shieldCards: [null], garmentCards: [null] });
    const teddy = makeHeroAndStash({ shieldCards: [4340], garmentCards: [null] });
    const teddyAndOrcZombie = makeHeroAndStash({ shieldCards: [4340], garmentCards: [4071] });

    const baseStats = computeBattleStats({
      character: plain.character,
      stash: plain.stash,
      runLevel: 1,
      passives: {},
      runItems: {},
      expandedContent: true,
    }).stats;
    const teddyMods = computeBattleStats({
      character: teddy.character,
      stash: teddy.stash,
      runLevel: 1,
      passives: {},
      runItems: {},
      expandedContent: true,
    }).loadout.expandedDefenseModifiers;
    const comboMods = computeBattleStats({
      character: teddyAndOrcZombie.character,
      stash: teddyAndOrcZombie.stash,
      runLevel: 1,
      passives: {},
      runItems: {},
      expandedContent: true,
    }).loadout.expandedDefenseModifiers;

    const hurtBase = {
      rawDamage: 200,
      trueDamage: false,
      stats: baseStats,
      buffs: EMPTY_BUFF_SNAPSHOT,
      shield: 0,
      rng: () => 0.99, // 不閃避
    };

    const noCardVsZombie = computeMonsterDamageToPlayer({
      ...hurtBase,
      expandedContent: true,
      attackerDefId: 'zombie',
      expandedCardDefenseModifiers: [],
    });
    const teddyVsZombie = computeMonsterDamageToPlayer({
      ...hurtBase,
      expandedContent: true,
      attackerDefId: 'zombie',
      expandedCardDefenseModifiers: teddyMods,
    });
    const teddyVsPoring = computeMonsterDamageToPlayer({
      ...hurtBase,
      expandedContent: true,
      attackerDefId: 'poring',
      expandedCardDefenseModifiers: teddyMods,
    });
    const comboVsZombie = computeMonsterDamageToPlayer({
      ...hurtBase,
      expandedContent: true,
      attackerDefId: 'zombie',
      expandedCardDefenseModifiers: comboMods,
    });
    const offVsZombie = computeMonsterDamageToPlayer({
      ...hurtBase,
      expandedContent: false,
      attackerDefId: 'zombie',
      expandedCardDefenseModifiers: comboMods,
    });

    // zombie（不死種族＋不死屬性）：單戴玩偶熊 0.70x，搭獸人腐屍 0.49x；打波利（植物／水）不減傷；關閉模式不減傷
    expect(teddyVsZombie.hpDamage).toBeLessThan(noCardVsZombie.hpDamage);
    expect(teddyVsZombie.hpDamage / noCardVsZombie.hpDamage).toBeCloseTo(0.7, 1);
    expect(comboVsZombie.hpDamage / noCardVsZombie.hpDamage).toBeCloseTo(0.49, 1);
    expect(teddyVsPoring.hpDamage).toBe(noCardVsZombie.hpDamage);
    expect(offVsZombie.hpDamage).toBe(noCardVsZombie.hpDamage);
  });

  it('擴充模式下擊倒 Mini／MVP 頭目依原作頭目機率額外平均抽選 6 張泛用擴充卡片，且結算與揭曉正常顯示', () => {
    const expandedIds = new Set(listExpandedGenericDropCards().map((c) => c.id));
    const boss = createRuntimeMonster({
      id: 1,
      defId: 'eclipse', // Mini boss
      x: 100,
      y: 100,
      elapsedSec: 150,
      difficulty: { ...DEFAULT_DIFFICULTY },
      stageTier: 1,
      gemExpMult: 1,
      elite: false,
    })!;
    const normalMob = createRuntimeMonster({
      id: 2,
      defId: 'poring',
      x: 100,
      y: 100,
      elapsedSec: 10,
      difficulty: { ...DEFAULT_DIFFICULTY },
      stageTier: 1,
      gemExpMult: 1,
      elite: false,
    })!;

    // 非擴充模式：永遠不抽擴充卡片
    let nextId = 1;
    const offDrop = rollMonsterDeathDrops({
      monster: boss,
      difficulty: { ...DEFAULT_DIFFICULTY },
      stageTier: 1,
      isStory: false,
      isSeason: false,
      elapsedSec: 150,
      lastMeatAtSec: 0,
      playerHp: 100,
      playerMaxHp: 100,
      discovery: 0,
      extraGemChance: 0,
      potionDropMult: 1,
      zenyMult: 1,
      expandedContent: false,
      rng: () => CARD_DROP_RATE_BOSS * 0.5,
      nextPickupId: () => nextId++,
    });
    expect(offDrop.pickups.filter((p) => p.kind === 'card' && expandedIds.has(p.itemId ?? -1))).toHaveLength(0);

    // 擴充模式 + 普通怪：不抽擴充卡片
    const mobDrop = rollMonsterDeathDrops({
      monster: normalMob,
      difficulty: { ...DEFAULT_DIFFICULTY },
      stageTier: 1,
      isStory: false,
      isSeason: false,
      elapsedSec: 10,
      lastMeatAtSec: 0,
      playerHp: 100,
      playerMaxHp: 100,
      discovery: 0,
      extraGemChance: 0,
      potionDropMult: 1,
      zenyMult: 1,
      expandedContent: true,
      rng: () => 0.0001,
      nextPickupId: () => nextId++,
    });
    expect(mobDrop.pickups.filter((p) => p.kind === 'card' && expandedIds.has(p.itemId ?? -1))).toHaveLength(0);

    // 擴充模式 + Mini 頭目（固定種子序列）：命中 CARD_DROP_RATE_BOSS 時依序均勻抽到 6 張擴充卡
    const seen = new Set<number>();
    const sortedExpected = [...expandedIds].sort((a, b) => a - b);
    for (let slot = 0; slot < sortedExpected.length; slot++) {
      // 第 1 次 rng 為原作頭目掉卡（給 0.99 未中），第 2 次為擴充掉卡判定（給 0.005 命中），第 3 次為 6 張索引
      const rolls = [0.99, CARD_DROP_RATE_BOSS * 0.5, (slot + 0.1) / sortedExpected.length];
      let cursor = 0;
      const onDrop = rollMonsterDeathDrops({
        monster: boss,
        difficulty: { ...DEFAULT_DIFFICULTY },
        stageTier: 1,
        isStory: false,
        isSeason: false,
        elapsedSec: 150,
        lastMeatAtSec: 0,
        playerHp: 100,
        playerMaxHp: 100,
        discovery: 0,
        extraGemChance: 0,
        potionDropMult: 1,
        zenyMult: 1,
        expandedContent: true,
        rng: () => rolls[cursor++] ?? 0.99,
        nextPickupId: () => nextId++,
      });
      const expCards = onDrop.pickups.filter((p) => p.kind === 'card' && expandedIds.has(p.itemId ?? -1));
      expect(expCards).toHaveLength(1);
      seen.add(expCards[0]!.itemId!);
    }
    expect([...seen].sort((a, b) => a - b)).toEqual(sortedExpected);

    // 驗證揭曉與結算檢視能正確呈現擴充卡片名稱與 expansion/cards/<id>.png 立繪
    const cardId = 4126;
    expect(EXPANDED_CARD_CATALOG[cardId]).toBeDefined();
    const reveal = buildDropRevealItemView(
      { type: 'drop_reveal', id: 'reveal-1', kind: 'card', itemId: cardId, quality: 3 },
      null,
      localeFixtureTranslator('zh-TW'),
      'zh-TW',
    );
    expect(reveal.name).toBe('米洛斯卡片');
    expect(reveal.artUrl).toBe('expansion/cards/4126.png');

    const summaryLoot = buildSummaryLootItems(
      { lootGear: [], lootCards: [cardId], lootJewels: [], runBalls: [], lootEggs: [] },
      null,
      localeFixtureTranslator('zh-TW'),
      'zh-TW',
    );
    expect(summaryLoot.cards).toHaveLength(1);
    expect(summaryLoot.cards[0]).toMatchObject({
      title: '米洛斯卡片',
      icon: 'expansion/cards/4126.png',
    });
  });

  it('快照與續玩保存開局時的 expandedContent 旗標，不因續玩時設定變更而切換', () => {
    const { character, stash } = makeHeroAndStash({ weaponCards: [4126] });

    // 情境 1：以 expandedContent: true 開局 → 存快照 → 設定改成 false 後續玩，仍維持 true
    const simOn = createBattleSimulator();
    simOn.init(makeBattleConfig(character, stash, { expandedContent: true }));
    simOn.step(50, { moveX: 0, moveY: 0 });
    const snapOnRaw = encodeRunSnapshot(simOn.toSnapshot(1733450000000));
    const snapOn = decodeRunSnapshot(snapOnRaw)!;
    expect(snapOn.expandedContent).toBe(true);

    const resumedOn = createBattleSimulator();
    resumedOn.fromSnapshot(snapOn, makeBattleConfig(character, stash, { expandedContent: false }));
    expect(resumedOn.toSnapshot(1733450000001).expandedContent).toBe(true);
    // 米洛斯卡片 +5 ATK 在續玩中仍然生效
    const plainAtk = computeBattleStats({
      character,
      stash,
      runLevel: 1,
      passives: {},
      runItems: {},
      expandedContent: false,
    }).stats.atk;
    expect(resumedOn.getState().player.stats.atk).toBe(plainAtk + 5);

    // 情境 2：以 expandedContent: false 開局 → 存快照 → 設定改成 true 後續玩，仍維持 false
    const simOff = createBattleSimulator();
    simOff.init(makeBattleConfig(character, stash, { expandedContent: false }));
    simOff.step(50, { moveX: 0, moveY: 0 });
    const snapOff = decodeRunSnapshot(encodeRunSnapshot(simOff.toSnapshot(1733450000000)))!;
    expect(snapOff.expandedContent).toBe(false);

    const resumedOff = createBattleSimulator();
    resumedOff.fromSnapshot(snapOff, makeBattleConfig(character, stash, { expandedContent: true }));
    expect(resumedOff.toSnapshot(1733450000001).expandedContent).toBe(false);
    expect(resumedOff.getState().player.stats.atk).toBe(plainAtk);
  });
});
