import { settleField } from '../loot/field-rewards';
import { elixirBonus } from '../run-items/expedition-items';
import { stageRegistry } from '../stages/gameplay-registry';
import { isFestivalRarePending } from '../modes/festival';
import { MonsterTier } from '../monsters/monster.constants';
import { stageJobRank } from '../stages/stage.rules';
import { toEndlessSummary } from '../modes/endless-tower/endless-tower';
import { classifyBattleOutcome, buildBossResult } from './battle-boss-result';
import { FIELD_DEADLINE_MS } from '../stages/first-expedition';
import { VICTORY_LOOT_GRACE_SEC } from '../combat/battle-constants';
import { BattlePickupKind } from '../events/loot';
import type { BattleSimulationContext } from './battle-simulation-context';
import { ASSASSIN_TRIAL_MS } from '../talents/assassin-trials';
import { GUNPOWDER_BASH_TRIAL_MS } from '../talents/gunpowder-bash';

/** 本模組需要的單局狀態與回呼。 */
type BattleFinish = Pick<BattleSimulationContext,
  | 'bossKills' | 'buildDamageLogSnapshot' | 'canCollectMeat' | 'charBaseExpGained' | 'charJobExpGained'
  | 'charJobStageCap' | 'cheat' | 'combo' | 'config' | 'dead' | 'elapsedMs' | 'endless' | 'events' | 'finishBattle'
  | 'incomingDamage' | 'kafra' | 'kills' | 'killsByMonster' | 'level' | 'lootBalls' | 'lootCards'
  | 'lootEggs' | 'lootGear' | 'lootJewels' | 'lootUntilMs' | 'monsters' | 'mvpsDefeated' | 'pendingPicker'
  | 'stats' | 'seed' | 'runItemSlots' | 'phase' | 'pickups' | 'removeDeadMonsters' | 'summary' | 'victoryGraceMs' | 'waveState' | 'zeny'
>;

/** 依戰況推進勝利等待與結算狀態。 */
export function checkVictoryCondition(this: BattleFinish, dtMs: number): void {
  const trialLength = (this.config.gunpowderBashTrial || this.config.wizardTalentsTrial) ? GUNPOWDER_BASH_TRIAL_MS
    : this.config.assassinTrial ? ASSASSIN_TRIAL_MS : undefined;
  if (trialLength !== undefined && this.elapsedMs >= trialLength) {
    this.finishBattle(true, false);
    return;
  }
  if (this.config.isStory || this.endless) return;
  const allBossesSpawned = this.waveState.nextBossIndex >= this.waveState.script.bosses.length
    && !isFestivalRarePending(this.waveState.festivalRare);
  const anyBossAlive = this.monsters.some((m) => !m.dead && (m.tier === MonsterTier.Mini || m.tier === MonsterTier.Mvp));

  if (this.victoryGraceMs === null && allBossesSpawned && this.waveState.script.bosses.length > 0 && !anyBossAlive) {
    this.victoryGraceMs = VICTORY_LOOT_GRACE_SEC * 1000;
    this.lootUntilMs = Math.round(this.elapsedMs + VICTORY_LOOT_GRACE_SEC * 1000);
    if (stageRegistry.resolve(this.waveState.script.stageId)?.expedition?.clearMobsOnVictory) {
      // 原作 clearMobs 直接清場，不計擊殺或掉落。
      for (const monster of this.monsters) {
        if (monster.dead || monster.tier !== MonsterTier.Normal) continue;
        monster.dead = true;
        monster.hp = 0;
        this.events.push({ type: 'fx', x: monster.x, y: monster.y, radius: 22, fx: 'fx_smoke' });
      }
      this.removeDeadMonsters();
    }
    // 勝利後全圖吸取地上所有經驗與戰利品
    for (const p of this.pickups) {
      if (!p.dead && p.kind !== BattlePickupKind.Chest && p.kind !== BattlePickupKind.Shrine) {
        p.magnetizing = p.kind !== BattlePickupKind.Meat || this.canCollectMeat();
        p.vacuum = true;
      }
    }
    return;
  }

  if (this.victoryGraceMs !== null) {
    this.victoryGraceMs -= dtMs;
    if (this.victoryGraceMs <= 0) {
      this.finishBattle(true, false);
    }
  }
}

/** 產生全局獎勵摘要，並保留職業經驗因關卡衰減或四捨五入歸零的原因。 */
export function finishBattle(this: BattleFinish, victory: boolean, aborted: boolean): void {
  this.phase = victory ? 'victory' : 'defeat';
  this.lootUntilMs = null;
  this.pendingPicker = null;
  const jobExpGained = Math.round(this.charJobExpGained);
  const { jobCap, stageTier } = this.waveState.script;
  const roundedToZero = jobExpGained === 0 && this.charJobExpGained > 0;
  // 舊快照可能已將少量職業經驗取整為零，仍可從關卡門檻及基本經驗解釋結果。
  const zeroJobExpStageCap = jobExpGained === 0 && this.charBaseExpGained > 0
    && jobCap !== undefined && this.config.character.jobLevel >= this.charJobStageCap
    ? { level: jobCap, rank: stageJobRank(stageTier) } : undefined;
  const field = this.waveState.fieldRoute || this.config.hunt ? settleField({
    stage: this.waveState.script.stageId, hunt: this.config.hunt, seed: this.seed, kills: this.kills,
    gear: this.lootGear, victory: victory && !aborted, mvps: this.mvpsDefeated,
    firstShard: this.waveState.fieldRoute?.shardEarned,
    auto: this.config.difficulty.autoSalvage === 1,
    protectedUids: this.config.roomTrial ? this.config.roomSmithAttempts : undefined,
    materials: this.stats.luckDiscoveryBonus + elixirBonus(this.runItemSlots, 'greed'),
    exalted: elixirBonus(this.runItemSlots, 'exalted'),
  }) : undefined;
  const outcome = classifyBattleOutcome(victory, aborted, this.dead);
  // 勝利或撤離不需要解釋失敗原因；無時限的關卡不計通關所需輸出。
  const boss = outcome === 'death' || outcome === 'timeout'
    ? buildBossResult(this.monsters, this.elapsedMs, this.waveState.fieldRoute ? FIELD_DEADLINE_MS : undefined)
    : undefined;
  this.summary = {
    victory,
    aborted,
    outcome,
    ...(boss && { boss }),
    ...(this.cheat && { cheat: this.cheat }),
    stageId: this.waveState.script.stageId,
    elapsedMs: Math.round(this.elapsedMs),
    levelReached: this.level,
    kills: this.kills,
    bossKills: this.bossKills,
    bestCombo: this.combo.best,
    baseExpGained: Math.round(this.charBaseExpGained),
    jobExpGained,
    ...(roundedToZero && { jobExpRoundedToZero: true as const }),
    ...(zeroJobExpStageCap !== undefined && { zeroJobExpStageCap }),
    zenyEarned: this.zeny + (field?.zeny ?? 0),
    kafraEarned: this.kafra,
    mvpsDefeated: [...this.mvpsDefeated],
    lootGear: field?.gear ?? [...this.lootGear],
    ...(field && { fieldRewards: field.rewards }),
    lootCards: [...this.lootCards],
    lootEggs: [...this.lootEggs],
    lootJewels: [...this.lootJewels],
    runBalls: [...this.lootBalls],
    killsByMonster: { ...this.killsByMonster },
    damageBySkill: this.buildDamageLogSnapshot(),
    ...(!victory && !aborted && { incomingDamage: this.incomingDamage.summary() }),
    ...(this.endless ? { endless: toEndlessSummary(this.endless) } : {}),
  };
  this.events.push({ type: 'battle_end', victory });
}
