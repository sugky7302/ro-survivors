import { stageRegistry } from '../../stages/registry';
import { evaluateMonsterFuse, evaluateMonsterHatch, MonsterTier } from '@entities/monster';
import { startFestivalRitual } from '../spawning/festival-rare';
import { nearestWalkablePoint } from '../nearest-walkable';
import { MONSTER_FUSE_SOUNDS } from '../battle-audio';
import { type RuntimeMonster, createRuntimeMonster } from '../spawning/wave-spawner';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleMonsters = Pick<BattleSimulationContext,
  | 'addMonster' | 'dead' | 'difficulty' | 'elapsedMs' | 'endless' | 'events' | 'hurtPlayer'
  | 'mapBounds' | 'monsters' | 'monstersById' | 'nextEntityId' | 'playerX' | 'playerY' | 'scheduled'
  | 'skillAtomsRules' | 'spawnEndlessMonster' | 'spawnMonsterMinion' | 'toSkillTargetRef' | 'waveState'
>;

/** 同步場上順序與識別碼索引。連續命中可以直接查找仍在場的目標。 */
export function addMonster(this: BattleMonsters, monster: RuntimeMonster): void {
  this.monsters.push(monster);
  this.monstersById.set(monster.id, monster);
}

/** 移除死亡目標並保持存活怪物順序，避免改變下一次命中的亂數順序。 */
export function removeDeadMonsters(this: BattleMonsters): void {
  let kept = 0;
  for (const monster of this.monsters) {
    if (monster.dead) {
      // 待發射的元素箭保留原目標最後的位置，供下一步尋找備援。
      if (this.skillAtomsRules) for (const item of this.scheduled) {
        if ('atom' in item && item.atom.kind === 'launch' && item.atom.target.id === monster.id) {
          item.atom.target = this.toSkillTargetRef(monster);
        }
      }
      this.monstersById.delete(monster.id);
    } else this.monsters[kept++] = monster;
  }
  this.monsters.length = kept;
}

/** 嘗試生成遭遇戰的小怪，失敗回傳 undefined。 */
export function spawnEncounterMinion(this: BattleMonsters, defId: string, point: { readonly x: number; readonly y: number }, quiet = false) {
  if (this.endless) return;
  return this.spawnMonsterMinion(defId, point.x, point.y, 1, quiet);
}

/** 建立符合資料與位置的召喚怪物。 */
export function spawnMonsterMinion(this: BattleMonsters, defId: string, x: number, y: number, hpMult: number, quiet = false): RuntimeMonster | undefined {
  const script = this.waveState.script;
  const monster = createRuntimeMonster({
    id: this.nextEntityId++,
    defId,
    x,
    y,
    elapsedSec: this.elapsedMs / 1000,
    difficulty: this.difficulty,
    stageTier: script.stageTier,
    gemExpMult: stageRegistry.resolve(script.stageId)?.expedition?.scaleSummonGems ? script.gemExpMult : 1,
    script,
    elite: false,
  });
  if (!monster) return;
  monster.hp *= hpMult;
  monster.maxHp *= hpMult;
  this.addMonster(monster);
  if (!quiet) this.events.push({
    type: 'monster_spawn',
    monsterId: monster.id,
    defId: monster.defId,
    tier: monster.tier,
    elite: monster.elite,
    x: monster.x,
    y: monster.y,
  });
  return monster;
}

/** 生成頭目召喚物。一般關卡的 MVP 召喚物可留在清場後的戰鬥。 */
export function spawnBossMinion(this: BattleMonsters, defId: string, x: number, y: number, sourceTier: MonsterTier, summonerId?: number): boolean {
  const tower = this.endless;
  if (!tower) {
    const minion = this.spawnMonsterMinion(defId, x, y, 1);
    if (minion) {
      minion.summonerId = summonerId;
      if (sourceTier === MonsterTier.Mvp) minion.mvpSummon = true;
    }
    return true;
  }
  if (tower.state !== 'fight') return false;
  const alive = this.monsters.filter((monster) => !monster.dead).length;
  if (alive >= tower.spec.maximumAlive) return false;
  this.spawnEndlessMonster(tower, defId, 'mob', tower.spec.targetMonsterHp, tower.spec.targetMonsterDamage, 1, x, y);
  return true;
}

/** 卵孵化與自爆引信（對齊 main `Co.hatch`/`Co.blowUp`）。 */
export function updateMonsterBehaviors(this: BattleMonsters): void {
  const elapsedSec = this.elapsedMs / 1000;
  for (const m of [...this.monsters]) {
    if (m.dead) continue;
    const ageSec = elapsedSec - m.bornAtSec;

    // 卵孵化
    const hatch = evaluateMonsterHatch({
      defId: m.defId,
      ageSec,
      waveTimeSec: elapsedSec,
      mobHpMult: 1,
    });
    if (hatch.shouldHatch && hatch.spawnId) {
      this.spawnMonsterMinion(hatch.spawnId, m.x, m.y, hatch.hpMult ?? 1);
      m.dead = true;
      m.hp = 0;
      continue;
    }

    // 引信自爆
    const fuse = evaluateMonsterFuse({
      defId: m.defId,
      ageSec,
      monsterRadius: m.radius,
      monsterDamage: m.damage,
      distToPlayer: Math.hypot(this.playerX - m.x, this.playerY - m.y),
      playerDead: this.dead,
    });
    if (fuse.detonated) {
      // 爆發特效表示引信已觸發。玩家閃避時也要顯示爆發位置。
      this.events.push({
        type: 'boss_area_fx',
        style: fuse.isInk ? 'ink_burst' : 'wave',
        terrainOverlay: true,
        area: { kind: 'ring', x: m.x, y: m.y, radius: fuse.blastRadius, innerRadius: fuse.blastRadius * 0.7 },
      });
      this.events.push({
        type: 'sfx', sound: fuse.isInk ? MONSTER_FUSE_SOUNDS.ink : MONSTER_FUSE_SOUNDS.water,
        volume: 0.45, limit: 3,
      });
      if (fuse.hitsPlayer) {
        this.hurtPlayer(fuse.damage, m, false, undefined, { kind: 'explosion' });
      }
      m.dead = true;
      m.hp = 0;
      continue;
    }
  }
}

/** 在儀式落點登記節慶稀有怪物的進場。 */
export function awakenFestivalRare(this: BattleMonsters, position: { readonly x: number; readonly y: number }): void {
  const { isWalkable, width, height } = this.mapBounds;
  const point = isWalkable ? nearestWalkablePoint(isWalkable, width, height, position.x, position.y) : position;
  this.waveState.festivalRare = startFestivalRitual({ x: point.x, y: point.y }, this.elapsedMs / 1000);
  this.waveState.mvpEnrageAtSec = null;
  this.events.push(
    { type: 'sfx', sound: 'ef_poisonattack', volume: 0.5, limit: 2 },
    { type: 'announce', key: 'battle.ui.somethingStirsBeneathTheLake' },
  );
}
