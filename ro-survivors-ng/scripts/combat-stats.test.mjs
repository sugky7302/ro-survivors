import assert from 'node:assert/strict';
import path from 'node:path';
import test from 'node:test';
import '@angular/compiler';
import { createStaticModuleLoader } from './load-static-module.mjs';

// 由測試工具跨層呼叫實際入口，避免讓頁面和元件為測試互相依賴。
test('同一名劍士的精煉配裝可重現面板、圖鑑、正式戰鬥及訓練局的數值與傷害明細', () => {
  const load = createStaticModuleLoader(path.resolve(import.meta.dirname, '..'));
  const { combatPower, createCharacter, initialStats, DEFAULT_CHARACTER_LOOK } = load('src/game/characters/index.ts');
  const { normalizeAccountStash } = load('src/game/inventory/index.ts');
  const { DEFAULT_DIFFICULTY } = load('src/game/difficulty/index.ts');
  const { computeCharacterStats } = load('src/game/equipment/index.ts');
  const { evaluateWikiCalculator } = load('src/web/ui/wiki/model/wiki.catalog.ts');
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
  // 戰鬥保留小數，角色面板只在顯示時取整。劍士初始 130 HP，升級 29 次後套用 VIT。
  assert.deepEqual([stats.atk, stats.atkRanged, stats.matk].map(value => Number(value.toFixed(4))), [56.6, 50.6, 8.5]);
  assert.equal(stats.maxHp, Math.round((130 + 29 * 5) * 1.05));
  assert.deepEqual([derived.atk, derived.atkRanged, derived.matk, derived.maxHp],
    [Math.round(stats.atk), Math.round(stats.atkRanged), Math.round(stats.matk), stats.maxHp]);
  // 圖鑑沒有等級欄位，使用 Lv.1 與 100 基礎生命。扣掉實戰每四級增加的雙攻。
  const levelAttack = Math.floor(character.level / 4);
  assert.deepEqual([wiki.meleeAtk, wiki.rangedAtk, wiki.matk],
    [stats.atk, stats.atkRanged, stats.matk].map(value => Math.round(value - levelAttack)));
  assert.equal(wiki.maxHp, 105);
  assert.equal(wiki.fleePct, derived.fleePct);
  assert.equal(wiki.critPct, derived.critChancePct);
  assert.equal(wiki.doubleCastPct, derived.doubleChancePct);
  assert.equal(wiki.powerMelee, Number(combatPower(stats.atk - levelAttack, 1).toFixed(4)));
  assert.equal(derived.powerMelee, Number(combatPower(stats.atk, 1).toFixed(2)));
  const { buildStatView, buildHudView, buildDpsView } = load('src/web/ui/arena-panels/index.ts');
  const options = {
    seed: 43, debugEvents: false, walkGrid: null, isWalkable: () => true,
    fieldBounds: { width: 2400, height: 2400, spawnX: 1200, spawnY: 1200, isWalkable: () => true },
  };
  const config = {
    character, stash, stageId: 'prontera', difficulty: DEFAULT_DIFFICULTY,
    standaloneBalanceRules: true, expansionGearRules: true, expandedContent: false,
  };
  const formal = startExpedition(config, options);
  const story = startExpedition({ ...config, isStory: true }, options);
  const training = startExpedition(practiceBattleConfig(practice), options);
  assert.equal(formal.simulator.training, undefined);
  assert.ok(training.simulator.training);
  assert.deepEqual(training.state.player.stats, stats);
  assert.deepEqual(formal.state.player.stats, stats);
  assert.deepEqual(training.simulator.statBreakdown(), formal.simulator.statBreakdown());
  // 訓練與劇情沿用相同排程。正式遠征獨立採三段計時，攻速以實戰普攻提示核對。
  assert.deepEqual(training.simulator.attackSpeedBreakdown(), story.simulator.attackSpeedBreakdown());
  const speed = formal.simulator.attackSpeedBreakdown();
  const basic = formal.simulator.getSkillTooltipStats('atk_sword');
  assert.ok(Math.abs(speed.attacksPerSecond - 1000 / basic.cooldownMs) < 1e-8);
  // 在首波接近前讓同一名劍士攻擊同位置、同血量的波利。
  formal.simulator.spawnTestMonster({ defId: 'poring', x: 1200, y: 1240, hp: 10000 });
  story.simulator.spawnTestMonster({ defId: 'poring', x: 1200, y: 1240, hp: 10000 });
  /** 用相同固定步取樣兩個頁面使用的戰鬥面板。 */
  const panels = ({ simulator, base }, frames = 30) => {
    for (let i = 0; i < frames; i++) simulator.step(1000 / 60, { moveX: 0, moveY: 0 });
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
  assert.deepEqual(actual, panels(story));
  // 遠征需等待完整普攻間隔及命中延遲，另核對 HUD、傷害明細與 DPS 總和。
  const field = panels(formal, 72);
  assert.equal(field.maxHp, actual.maxHp);
  assert.ok(field.dps.totalDamage > 0);
  assert.equal(field.dps.totalDamage, field.damage.reduce((sum, row) => sum + row.totalDamage, 0));
  assert.equal(practice.stash.inventory.length, 2);
  practice.character.stats.str = 60;
  assert.ok(practiceStats(practice).atk > stats.atk);
  assert.deepEqual({ character, stash }, before);
});
