import { hasWalkableLine } from '@engine';
import { MonsterTier } from '../monsters/monster.constants';
import { compareTargetPriority, pickRandomTargets } from '../combat/target-priority';
import type { SkillTargetRef } from '../skills/skill-executor';
import type { RuntimeMonster } from '../spawning/wave-spawner';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleTargeting = Pick<BattleSimulationContext,
  | 'bossAttacks' | 'canTargetMonster' | 'elapsedMs' | 'findSkillCandidates' | 'incomingBoltDamage'
  | 'roomCombat' | 'mapBounds' | 'monsters' | 'playerX' | 'playerY' | 'rng' | 'toSkillTargetRef'
>;

/** 房間制只鎖定看得見的敵人。已命中的持續傷害不因玩家繞到牆後失效。 */
function visibleTarget(host: BattleTargeting, monster: RuntimeMonster, x = host.playerX, y = host.playerY): boolean {
  return host.canTargetMonster(monster) && (!host.roomCombat || hasWalkableLine(
    host.mapBounds.isWalkable, x, y, monster.x, monster.y, host.mapBounds.walkCells,
  ));
}

/** 將執行期怪物轉成技能選取目標需要的資料。 */
export function toSkillTargetRef(this: BattleTargeting, m: RuntimeMonster): SkillTargetRef {
  return {
    id: m.id,
    defId: m.defId,
    x: m.x,
    y: m.y,
    radius: m.radius,
    hp: m.hp,
    maxHp: m.maxHp,
    incomingBoltDamage: this.incomingBoltDamage.get(m),
    isBoss: m.tier !== MonsterTier.Normal,
    isElite: m.elite,
    dead: m.dead,
  };
}

/** 只取一個目標時不排序。相同優先級與距離沿用場上順序。 */
export function findNearestEnemy(this: BattleTargeting, maxRange: number): SkillTargetRef | null {
  const rangeSq = maxRange ** 2;
  let best: RuntimeMonster | undefined;
  let bestDistanceSq = rangeSq;
  for (const monster of this.monsters) {
    const distanceSq = (monster.x - this.playerX) ** 2 + (monster.y - this.playerY) ** 2;
    if (distanceSq > rangeSq || !visibleTarget(this, monster)) continue;
    if (best && (compareTargetPriority(monster, best) || distanceSq - bestDistanceSq) >= 0) continue;
    best = monster;
    bestDistanceSq = distanceSq;
  }
  return best ? this.toSkillTargetRef(best) : null;
}

/** 先檢查玩家射程，同層沿用中心距離與場上順序。 */
export function findNearestEnemies(this: BattleTargeting, count: number, maxRange: number): SkillTargetRef[] {
  if (count > 0 && count <= 8 && Number.isInteger(count) && this.monsters.length >= 32) {
    const rangeSq = maxRange ** 2;
    const top: RuntimeMonster[] = [];
    const distances: number[] = [];
    for (const m of this.monsters) {
      const distance = (m.x - this.playerX) ** 2 + (m.y - this.playerY) ** 2;
      if (distance > rangeSq || !visibleTarget(this, m)) continue;
      let index = top.length;
      while (index > 0 && (compareTargetPriority(m, top[index - 1]!) || distance - distances[index - 1]!) < 0) {
        index--;
      }
      if (index >= count) continue;
      for (let j = Math.min(top.length, count - 1); j > index; j--) {
        top[j] = top[j - 1]!;
        distances[j] = distances[j - 1]!;
      }
      top[index] = m;
      distances[index] = distance;
    }
    return top.map(m => this.toSkillTargetRef(m));
  }
  const candidates = this.findSkillCandidates(maxRange);
  candidates.sort((a, b) => compareTargetPriority(a.monster, b.monster) || a.distanceSq - b.distanceSq);
  return candidates.slice(0, count).map(({ monster }) => this.toSkillTargetRef(monster));
}

/** 傳回以角色為原點的有效目標。射程以怪物中心判定。 */
export function findSkillCandidates(this: BattleTargeting, maxRange: number): Array<{ monster: RuntimeMonster; distanceSq: number }> {
  const rangeSq = maxRange ** 2;
  const candidates: Array<{ monster: RuntimeMonster; distanceSq: number }> = [];
  for (const monster of this.monsters) {
    if (!visibleTarget(this, monster)) continue;
    const distanceSq = (monster.x - this.playerX) ** 2 + (monster.y - this.playerY) ** 2;
    if (distanceSq <= rangeSq) candidates.push({ monster, distanceSq });
  }
  return candidates;
}

/** 搜尋相交的怪物。純範圍傷害保持場上順序。 */
export function findEnemiesInRadius(this: BattleTargeting, x: number, y: number, radius: number, order?: 'priority'): SkillTargetRef[] {
  const out: SkillTargetRef[] = [];
  for (const m of this.monsters) {
    const reach = radius + m.radius;
    const dx = m.x - x;
    const dy = m.y - y;
    if (dx * dx + dy * dy <= reach * reach && visibleTarget(this, m, x, y)) {
      out.push(this.toSkillTargetRef(m));
    }
  }
  return order === 'priority' ? out.sort(compareTargetPriority) : out;
}

/** 在射程內以優先層級分配各次鎖定。同層隨機且不重複。 */
export function findRandomEnemies(this: BattleTargeting, count: number, maxRange: number): SkillTargetRef[] {
  const pool = this.findSkillCandidates(maxRange).map(({ monster }) => monster);
  return pickRandomTargets(pool, count, this.rng).map((monster) => this.toSkillTargetRef(monster));
}

/** 排除死亡、離場暫避及進入不可受擊階段的首領。 */
export function canTargetMonster(this: BattleTargeting, monster: RuntimeMonster): boolean {
  return !monster.dead && !this.bossAttacks.isHidden(monster, this.elapsedMs);
}
