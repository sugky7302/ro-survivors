/**
 * 以正式戰鬥模擬核對輸出模型。怪物不會死亡且幾乎不造成傷害，因此只比較持續輸出。
 *   node scripts/balance-model/validate.mjs [分片] [總分片數] [種子數]
 */
import { createProfiles, load, PHASES, primaryStat } from './profiles.mjs';
import { compare, measure } from './power.mjs';
import { toPt } from './unit.mjs';

const { DefaultBattleSimulator } = load('src/game/runtime/battle-simulator.ts');
const { getWorldEntryForStage } = load('src/game/stages/world-map.catalog.ts');
const { prepareHunt } = load('src/game/modes/expedition/hunt.ts');
const { arenaVersionRules, expeditionConfigs } = load('src/game/modes/expedition/expedition-config.ts');
const { DEFAULT_DIFFICULTY } = load('src/game/difficulty/difficulty.catalog.ts');

/** 量測暖身後的每秒傷害。只計普攻與核心技能，和模型範圍一致。 */
export function simulateOutput(profile, seed, seconds = 60) {
  const stageId = 'prontera';
  const hunt = prepareHunt(getWorldEntryForStage(stageId, true), DEFAULT_DIFFICULTY);
  const { initial } = expeditionConfigs({
    character: { ...profile.character, expedition: { core: profile.core ?? null, banished: [] } }, stageId, stash: profile.stash,
    difficulty: DEFAULT_DIFFICULTY, expandedContent: true, ...(hunt && { hunt }), standaloneBalanceRules: true,
    gearEffectRules: 2, skillLevelAffixRules: true, overflowRules: true, combatBalanceRules: true,
  }, { seed, rules: arenaVersionRules(), debugEvents: false, walkGrid: null, isWalkable: () => true });
  const sim = new DefaultBattleSimulator();
  sim.init({ ...initial, ...(profile.core && { testInitialSkills: [{ id: profile.core, level: 1 }] }) });
  const { script } = sim.waveState;
  script.mobHpMult = (script.mobHpMult ?? 1) * 1e6;
  script.mobAtkMult = (script.mobAtkMult ?? 1) * 1e-6;
  const warmup = 20;
  let damage = 0;
  const original = sim.applyRawDamageToMonster.bind(sim);
  sim.applyRawDamageToMonster = (monster, amount, ...rest) => {
    if (sim.elapsedMs >= warmup * 1000) damage += amount;
    return original(monster, amount, ...rest);
  };
  for (let tick = 0; tick < (warmup + seconds) * 60 && !sim.summary; tick++) {
    sim.stepIntermediate(1000 / 60, { moveX: 0, moveY: 0 });
    sim.drainEvents();
    // 怪物不死亡，正常情況下不會升級。若仍出現選卡就中止，避免混入其他加成。
    if (sim.pendingPicker) throw new Error('驗證場次不應出現選卡。');
  }
  return damage / seconds;
}

if (import.meta.main) {
  const [index = 0, shards = 1, seeds = 2] = process.argv.slice(2).map(Number);
  for (const [order, profile] of createProfiles(undefined, [PHASES[0], PHASES[2]]).entries()) {
    if (order % shards !== index) continue;
    const stat = primaryStat(profile.job);
    const changed = { ...profile, character: { ...profile.character,
      stats: { ...profile.character.stats, [stat]: profile.character.stats[stat] + 30 } } };
    let before = 0;
    let after = 0;
    for (let seed = 1; seed <= seeds; seed++) {
      before += simulateOutput(profile, seed) / seeds;
      after += simulateOutput(changed, seed) / seeds;
    }
    const start = measure(profile);
    console.log(JSON.stringify({ id: profile.id, model: +start.crowd.toFixed(1), sim: +before.toFixed(1),
      modelPt: +compare(start, measure(changed, start.rawHit)).crowd.toFixed(1),
      simPt: before > 0 && after > 0 ? +toPt(after, before).toFixed(1) : null }));
  }
}
