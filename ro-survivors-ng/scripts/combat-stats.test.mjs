import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import '@angular/compiler';
import { createStaticModuleLoader } from './load-static-module.mjs';

// 由測試工具跨層呼叫實際入口，避免讓頁面和元件為測試互相依賴。
test('同一名劍士的精煉配裝可重現面板、圖鑑、戰鬥及訓練預覽', () => {
  const load = createStaticModuleLoader(path.resolve(import.meta.dirname, '..'));
  const { createCharacter, initialStats, DEFAULT_CHARACTER_LOOK } = load('src/game/characters/index.ts');
  const { normalizeAccountStash } = load('src/game/inventory/index.ts');
  const { DEFAULT_DIFFICULTY } = load('src/game/difficulty/index.ts');
  const { computeCharacterStats } = load('src/widgets/character-panel/model/character-panel.rules.ts');
  const { evaluateWikiCalculator } = load('src/widgets/wiki/model/wiki.catalog.ts');
  const { DefaultBattleSimulator } = load('src/game/runtime/battle-simulator.ts');
  const { clonePracticeConfig, practiceStats } = load('src/pages/training-ground/model/practice-config.ts');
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
  assert.equal(practice.stash.inventory.length, 2);
  practice.character.stats.str = 60;
  assert.ok(practiceStats(practice).atk > stats.atk);
  assert.deepEqual({ character, stash }, before);
});
