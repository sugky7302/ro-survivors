import { getMonster } from '../../monsters/monsters.rules';
import { MonsterTier } from '../../monsters/monster.constants';
import type { RunSnapshotV1 } from './run-snapshot';
import { capturePyramidMonster, nonNegativeNumber, restorePyramidMonster, snapshotRecord } from './pyramid-snapshot';
import { nearestWalkablePoint } from '@engine';
import type { BattleMapBounds } from '../../runtime/battle-input';
import {
  type RuntimeMonster,
  createRuntimeMonster,
  T3_CASTER_INTERVAL_SEC,
  recomputeMonsterT3Damage,
} from '../../spawning/wave-spawner';
import type { BattleSimulationContext } from '../../runtime/battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattlePyramidState = Pick<BattleSimulationContext,
  | 'addMonster' | 'bossAttacks' | 'capturePyramidCombat' | 'difficulty' | 'elapsedMs' | 'lootUntilMs'
  | 'mapBounds' | 'monsters' | 'mvpsDefeated' | 'nextEntityId' | 'restorePyramidCombat' | 'waveState'
>;

/** 組合限時狀態和頭目冷卻。續玩時丟棄場上未結算的招式事件。 */
export function capturePyramidCombat(this: BattlePyramidState, monster: RuntimeMonster) {
  return {
    v: 1,
    ...capturePyramidMonster(monster),
    ...this.bossAttacks.snapshotPyramidBrain(monster, this.elapsedMs),
  };
}

/** 恢復金字塔頭目數值。若有行為樹快照，由其恢復控制器及剩餘冷卻。 */
export function restorePyramidCombat(this: BattlePyramidState, monster: RuntimeMonster, raw: unknown, tree?: unknown): void {
  restorePyramidMonster(monster, raw);
  recomputeMonsterT3Damage(monster);
  if (tree === undefined) this.bossAttacks.restorePyramidHitGrace(monster, raw, this.elapsedMs);
}

/** 記錄兩種詞綴單位、生成時程，以及每座圖騰尚未發出脈衝的時間。 */
export function capturePyramidModifiers(this: BattlePyramidState) {
  const seconds = this.elapsedMs / 1000;
  const active = this.monsters.filter((monster) => monster.isT3Unit && !monster.dead);
  /** 擷取重新建立單位所需的現行數值。 */
  const captureUnit = (monster: RuntimeMonster) => ({
    id: monster.defId, x: monster.x, y: monster.y, hp: monster.hp, maxHp: monster.maxHp,
    damage: monster.baseDamage, speedMult: monster.speedMult, combat: this.capturePyramidCombat(monster),
  });
  return {
    v: 1,
    minute: Math.floor(seconds / 60),
    mvp: this.waveState.script.bosses.slice(0, this.waveState.nextBossIndex).some(({ id }) => getMonster(id)?.tier === MonsterTier.Mvp),
    nextTotemAt: Number.isFinite(this.waveState.t3TotemTimerSec) ? this.waveState.t3TotemTimerSec : null,
    nextCasterAt: Number.isFinite(this.waveState.t3CasterTimerSec) ? this.waveState.t3CasterTimerSec : null,
    totems: active.filter((monster) => monster.defId === 't3_totem').map((monster) => ({
      ...captureUnit(monster), pulseIn: Math.max(0, (monster.pyramidTotemPulseAtSec ?? seconds) - seconds),
    })),
    casters: active.filter((monster) => monster.defId === 't3_caster').map(captureUnit),
  };
}

/** 接回詞綴輪次及圖騰脈衝。已有完整戰況時沿用已還原的場上實體。 */
export function restorePyramidModifiers(this: BattlePyramidState, snapshot: RunSnapshotV1, reachable: BattleMapBounds['isWalkable']): void {
  const { width, height } = this.mapBounds;
  const saved = snapshotRecord(snapshot.pyramidModifiers);
  const valid = saved?.['v'] === 1;
  const seconds = this.elapsedMs / 1000;
  const nextOddMinute = (Math.floor((seconds + 60) / T3_CASTER_INTERVAL_SEC) * T3_CASTER_INTERVAL_SEC) + 60;
  this.waveState.t3TotemTimerSec = valid ? nonNegativeNumber(saved['nextTotemAt'], nextOddMinute) : nextOddMinute;
  if (valid) this.waveState.t3CasterTimerSec = nonNegativeNumber(saved['nextCasterAt'], this.waveState.t3CasterTimerSec);
  if (saved?.['mvp'] === true
    || this.waveState.script.bosses.slice(0, this.waveState.nextBossIndex).some(({ id }) => getMonster(id)?.tier === MonsterTier.Mvp)) {
    this.waveState.t3TotemTimerSec = this.waveState.t3CasterTimerSec = Infinity;
    return;
  }
  if (!valid) return;
  const restored = this.monsters.filter((monster) => monster.isT3Unit && !monster.dead);
  for (const [enabled, key, id] of [
    [this.difficulty.totem, 'totems', 't3_totem'],
    [this.difficulty.caster, 'casters', 't3_caster'],
  ] as const) {
    const units = saved[key];
    if (enabled !== 1 || !Array.isArray(units)) continue;
    for (const raw of units.slice(0, Math.ceil(this.waveState.script.runLengthSec / T3_CASTER_INTERVAL_SEC))) {
      const unit = snapshotRecord(raw);
      if (unit?.['id'] !== id) continue;
      const x = nonNegativeNumber(unit['x'], -1);
      const y = nonNegativeNumber(unit['y'], -1);
      const hp = nonNegativeNumber(unit['hp']);
      const maxHp = nonNegativeNumber(unit['maxHp']);
      if (x < 0 || x >= width || y < 0 || y >= height || !hp || !maxHp) continue;
      // 完整戰況已還原精確數值及實體 ID。詞綴快照補回專用的到期時間。
      const index = restored.findIndex((monster) => monster.defId === id && monster.x === x && monster.y === y);
      const pulseAt = seconds + Math.min(10, nonNegativeNumber(unit['pulseIn']));
      if (index >= 0) {
        const existing = restored[index]!;
        restored.splice(index, 1);
        if (id === 't3_totem') existing.pyramidTotemPulseAtSec = pulseAt;
        if (!this.bossAttacks.hasTree(existing)) {
          this.bossAttacks.restorePyramidHitGrace(existing, unit['combat'], this.elapsedMs);
        }
        continue;
      }
      const position = reachable ? nearestWalkablePoint(reachable, width, height, x, y) : { x, y };
      if (reachable && !reachable(position.x, position.y)) continue;
      const monster = createRuntimeMonster({
        id: this.nextEntityId++, defId: id, ...position, elapsedSec: seconds, difficulty: this.difficulty,
        stageTier: this.waveState.script.stageTier, gemExpMult: this.waveState.script.gemExpMult, elite: true, isT3Unit: true,
      });
      if (!monster) continue;
      monster.maxHp = maxHp;
      monster.hp = Math.min(hp, maxHp);
      monster.baseDamage = nonNegativeNumber(unit['damage'], monster.baseDamage);
      monster.speedMult = Math.min(10, nonNegativeNumber(unit['speedMult'], monster.speedMult));
      if (id === 't3_totem') monster.pyramidTotemPulseAtSec = pulseAt;
      this.restorePyramidCombat(monster, unit['combat']);
      this.addMonster(monster);
    }
  }
}

/** 原作 pyramidLootProtected 涵蓋最後頭目倒地至拾取倒數之間的那一幀。 */
export function pyramidLootProtected(this: BattlePyramidState): boolean {
  const { script, nextBossIndex } = this.waveState;
  if (script.stageId !== 'pyramid') return false;
  if (this.lootUntilMs !== null) return true;
  const last = script.bosses.at(-1);
  return !!last && nextBossIndex >= script.bosses.length && this.mvpsDefeated.includes(last.id)
    && !this.monsters.some((monster) => !monster.dead && monster.tier !== MonsterTier.Normal);
}
