import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import '@angular/compiler';
import { createStaticModuleLoader } from './load-static-module.mjs';

// 由測試工具跨層呼叫實際入口，避免讓頁面和元件為測試互相依賴。
test('同一名劍士的精煉配裝可重現面板、圖鑑、正式戰鬥及訓練局的數值與傷害明細', () => {
  const load = createStaticModuleLoader(path.resolve(import.meta.dirname, '..'));
  const { createCharacter, initialStats, DEFAULT_CHARACTER_LOOK } = load('src/game/characters/index.ts');
  const { normalizeAccountStash } = load('src/game/inventory/index.ts');
  const { DEFAULT_DIFFICULTY } = load('src/game/difficulty/index.ts');
  const { computeCharacterStats } = load('src/widgets/character-panel/model/character-panel.rules.ts');
  const { evaluateWikiCalculator } = load('src/widgets/wiki/model/wiki.catalog.ts');
  const { DefaultBattleSimulator } = load('src/game/runtime/battle-simulator.ts');
  const { clonePracticeConfig, practiceStats, practiceBattleConfig, startExpedition } = load('src/game/stages/index.ts');
  const { gearSummary } = load('src/game/equipment/index.ts');
  const character = {
    ...createCharacter({
      name: 'StatsHero', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK,
      stats: { ...initialStats(), str: 8, agi: 6, vit: 5, dex: 3, luk: 2 },
    }, { id: 'stats-hero-1', createdAt: 1, characters: [] }),
    level: 30, equipped: { weapon: 'wep-1', armor: 'arm-1' },
  };
  const stash = normalizeAccountStash({ inventory: [
    { uid: 'wep-1', itemId: 1104, quality: 3, refine: 2, cards: [4004] },
    { uid: 'arm-1', itemId: 2357, quality: 2, cards: [] },
    { uid: 'unused', itemId: 1201, cards: [] },
  ] });
  const before = structuredClone({ character, stash });
  const practice = clonePracticeConfig(character, stash, { pets: {} }, {}, false);
  const simulation = new DefaultBattleSimulator();
  simulation.init({
    character, stash, stageId: 'prontera', difficulty: DEFAULT_DIFFICULTY,
    isStory: true, standaloneBalanceRules: true, rng: () => 0.5,
    mapBounds: { width: 2400, height: 2400, spawnX: 1200, spawnY: 1200, isWalkable: () => true },
  });
  const { stats } = simulation.getState().player;
  assert.deepEqual(practiceStats(practice), stats);
  const { primary, derived } = computeCharacterStats(character, stash);
  const [weapon, armor] = stash.inventory.map(gearSummary);
  const wiki = evaluateWikiCalculator({
    ...primary, jobRank: 1, gearAtk: weapon.atk, gearMatk: weapon.matk ?? 0, gearDef: armor.def,
  });
  assert.deepEqual([stats.atk, stats.atkRanged, stats.matk, stats.maxHp], [64, 57, 3, 143]);
  assert.deepEqual([derived.atk, derived.atkRanged, derived.matk, derived.maxHp],
    [stats.atk, stats.atkRanged, stats.matk, stats.maxHp]);
  assert.deepEqual([wiki.meleeAtk, wiki.rangedAtk, wiki.matk], [stats.atk, stats.atkRanged, stats.matk]);
  assert.equal(wiki.maxHp, 110);
  assert.equal(wiki.fleePct, derived.fleePct);
  assert.equal(wiki.critPct, derived.critChancePct);
  assert.equal(wiki.doubleCastPct, derived.doubleChancePct);
  assert.equal(derived.powerMelee, Math.round(wiki.powerMelee * 100) / 100);
  const { buildStatView, buildHudView, buildDpsView } = load('src/web/ui/arena-panels/index.ts');
  const options = {
    seed: 43, debugEvents: false, walkGrid: null, isWalkable: () => true,
    fieldBounds: { width: 2400, height: 2400, spawnX: 1200, spawnY: 1200, isWalkable: () => true },
  };
  const formal = startExpedition({
    character, stash, stageId: 'prontera', difficulty: DEFAULT_DIFFICULTY,
    standaloneBalanceRules: true, expansionGearRules: true, expandedContent: false,
  }, options);
  const training = startExpedition(practiceBattleConfig(practice), options);
  assert.equal(formal.simulator.training, undefined);
  assert.ok(training.simulator.training);
  assert.deepEqual(training.state.player.stats, stats);
  assert.deepEqual(formal.state.player.stats, stats);
  assert.deepEqual(training.simulator.statBreakdown(), formal.simulator.statBreakdown());
  assert.deepEqual(training.simulator.attackSpeedBreakdown(), formal.simulator.attackSpeedBreakdown());
  // 在首波接近前讓同一名劍士攻擊同位置、同血量的波利。
  formal.simulator.spawnTestMonster({ defId: 'poring', x: 1200, y: 1240, hp: 10000 });
  /** 用相同固定步取樣兩個頁面使用的戰鬥面板。 */
  const panels = ({ simulator, base }) => {
    for (let i = 0; i < 30; i++) simulator.step(1000 / 60, { moveX: 0, moveY: 0 });
    const state = simulator.getState();
    const context = {
      simulator, state, baseInitConfig: base, stageId: 'prontera', mapId: 'prt_fild08',
      translate: { t: key => key, locale: () => 'zh-tw', translate: key => key },
      label: key => key, scene: null, manifest: null, statsOpen: true, showDps: true,
      zenyIconUrl: '', minimapUrl: '', portraitUrl: '',
    };
    const { hp, maxHp, level, playerName, skills } = buildHudView(context, state);
    return {
      hp, maxHp, level, playerName, skills, stats: buildStatView(context),
      damage: state.damageLog, dps: buildDpsView(state.damageLog, state.wave.elapsedMs / 1000),
    };
  };
  const actual = panels(training);
  assert.ok(actual.dps.totalDamage > 0);
  assert.deepEqual(actual, panels(formal));
  assert.equal(practice.stash.inventory.length, 2);
  practice.character.stats.str = 60;
  assert.ok(practiceStats(practice).atk > stats.atk);
  assert.deepEqual({ character, stash }, before);
});
