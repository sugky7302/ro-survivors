import { createRuntimeMonster, type RuntimeMonster, type WaveSpawnerState } from '../../spawning/wave-spawner';
import type { BattleMapBounds } from '../../runtime/battle-input';
import type { DifficultyConfig } from '../../difficulty/difficulty.types';
import { planDummySlots, type TrainingPoint } from './dummy-slots';
import { DEFAULT_DUMMY_SETUP, MAX_TRAINING_DUMMIES, PracticeTarget } from './training-tools';

/** 訓練目標只需要場地、玩家位置與怪物索引。 */
interface TargetHost {
  readonly playerX: number;
  readonly playerY: number;
  readonly mapBounds: BattleMapBounds;
  readonly monstersById: ReadonlyMap<number, RuntimeMonster>;
  readonly elapsedMs: number;
  readonly difficulty: DifficultyConfig;
  readonly waveState: WaveSpawnerState;
  nextEntityId: number;
  /** 同步登錄怪物和索引。 */
  addMonster(monster: RuntimeMonster): void;
  /** 同步移除已死亡的目標與索引。 */
  removeDeadMonsters(): void;
}

/** 每局獨立的訓練目標。替換、清除與死亡重生只在模擬步開始時生效。 */
export class PracticeTargets {
  private slots: { point: TrainingPoint; id?: number }[] = [];
  private pending = true;
  private count = 1;
  private hp = DEFAULT_DUMMY_SETUP.hp;
  private target: PracticeTarget = PracticeTarget.Poring;

  /** 蟻后使用完整的首領行為，波利保留固定靶模式。 */
  get activeCombat(): boolean { return this.target === PracticeTarget.Maya; }

  /** 讀取已提交的目標數量，讓更新血量時也能沿用尚未套用的數量。 */
  get requestedCount(): number { return this.count; }

  /** 以最後一次有效要求為準。數量為零時清除整組目標。 */
  replace(count: number, hp: number, target: PracticeTarget = PracticeTarget.Poring): boolean {
    if (!Number.isInteger(count) || count < 0 || count > MAX_TRAINING_DUMMIES ||
        !Number.isSafeInteger(hp) || hp < 1) return false;
    if (target === PracticeTarget.Maya && count !== 1) return false;
    this.target = target;
    this.count = count;
    this.hp = hp;
    this.pending = true;
    return true;
  }

  /** 依選項生成固定波利或共用首領定義的蟻后。切換時先回收上一組目標。 */
  tick(host: TargetHost): void {
    // 指令可能在兩個模擬步之間擊殺目標。先清除舊索引才能在這一步補位。
    if (!this.pending && this.slots.some(slot => slot.id !== undefined && host.monstersById.get(slot.id)?.dead)) {
      host.removeDeadMonsters();
    }
    if (this.pending) {
      for (const { id } of this.slots) {
        const monster = id === undefined ? undefined : host.monstersById.get(id);
        if (monster) monster.dead = true;
      }
      host.removeDeadMonsters();
      this.slots = targetPoints(host, this.count).map(point => ({ point }));
      this.pending = false;
    }
    for (const slot of this.slots) {
      if (slot.id !== undefined && host.monstersById.has(slot.id)) continue;
      const monster = createRuntimeMonster({
        id: host.nextEntityId++, defId: this.target, ...slot.point, elapsedSec: host.elapsedMs / 1000,
        difficulty: host.difficulty, stageTier: host.waveState.script.stageTier,
        gemExpMult: host.waveState.script.gemExpMult, elite: false, isT3Unit: false,
      });
      if (!monster) continue;
      if (!this.activeCombat) monster.hp = monster.maxHp = this.hp;
      host.addMonster(monster);
      slot.id = monster.id;
    }
  }
}

/** 優先在玩家附近排靶。遇到邊界或障礙物時，改用其他方向的可走格。 */
function targetPoints(host: TargetHost, count: number): TrainingPoint[] {
  const origin = { x: host.playerX, y: host.playerY };
  const { width, height, isWalkable } = host.mapBounds;
  const points: TrainingPoint[] = [];
  for (const facing of [{ x: 0, y: 1 }, { x: 0, y: -1 }, { x: 1, y: 0 }, { x: -1, y: 0 }]) {
    for (const point of planDummySlots(count, origin, facing, 40)) {
      const { x, y } = point;
      if (x < 0 || x >= width || y < 0 || y >= height || isWalkable?.(x, y) === false) continue;
      if (points.some(p => p.x === x && p.y === y)) continue;
      points.push(point);
      if (points.length === count) return points;
    }
  }
  return points;
}
