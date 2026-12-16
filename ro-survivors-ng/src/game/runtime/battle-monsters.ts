import { stageRegistry } from '../stages/gameplay-registry';
import { evaluateMonsterFuse, evaluateMonsterHatch, MONSTER_SUMMON_SPECS } from '../monsters/monster-behaviors.rules';
import { MonsterTier } from '../monsters/monster.constants';
import { MONSTER_FUSE_SOUNDS } from '../events/battle-sound-cues';
import { type RuntimeMonster, createRuntimeMonster } from '../spawning/wave-spawner';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleMonsters = Pick<BattleSimulationContext,
  | 'addMonster' | 'bossAttacks' | 'config' | 'dead' | 'difficulty' | 'elapsedMs' | 'endless' | 'events' | 'getSpawnDifficulty' | 'hurtPlayer'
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
    if (this.config.bossPhaseRules && !monster.dead && monster.summonerId !== undefined) {
      const owner = this.monstersById.get(monster.summonerId);
      // 撤離或腳本移除也會讓召喚者消失。回收不視為玩家擊殺。
      if (!owner || owner.dead) {
        monster.dead = true;
        monster.hp = 0;
        this.bossAttacks.cancel(monster);
      }
    }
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
    difficulty: this.getSpawnDifficulty(),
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

/** 依召喚者與實際生成類型套用強度。生成失敗不播放召喚特效。 */
export function spawnBossMinion(this: BattleMonsters, defId: string, x: number, y: number, sourceTier: MonsterTier, summonerId?: number): boolean {
  const tower = this.endless;
  if (!tower) {
    const owner = summonerId !== undefined ? this.monstersById.get(summonerId) : undefined;
    if (this.config.bossPhaseRules && summonerId !== undefined && (!owner || owner.dead)) return false;
    const minion = this.spawnMonsterMinion(defId, x, y, 1);
    if (!minion) return false;
    minion.summonerId = summonerId;
    if (sourceTier === MonsterTier.Mvp) minion.mvpSummon = true;
    if (this.config.bossPhaseRules && owner) {
      const power = MONSTER_SUMMON_SPECS.find((spec) =>
        spec.bossId === owner.defId && spec.minionId === defId)?.power ?? 1;
      if (power > 1) {
        minion.hp = minion.maxHp = Math.max(1, Math.round(minion.maxHp * power));
        minion.damage = minion.baseDamage = Math.max(1, Math.round(minion.damage * power));
      }
    }
    return true;
  }
  if (tower.state !== 'fight') return false;
  const alive = this.monsters.filter((monster) => !monster.dead).length;
  if (alive >= tower.spec.maximumAlive) return false;
  this.spawnEndlessMonster(tower, defId, 'mob', tower.spec.targetMonsterHp, tower.spec.targetMonsterDamage, 1, x, y);
  return true;
}

/** 推進孵化與自爆引信。狩獵召喚的卵孵化後仍占用原召喚者的名額。 */
export function updateMonsterBehaviors(this: BattleMonsters): void {
  const elapsedSec = this.elapsedMs / 1000;
  for (const m of [...this.monsters]) {
    if (m.dead) continue;
    // 先相減毫秒再換算，避免剛滿八秒的卵因浮點誤差延後一個模擬步。
    const ageSec = (this.elapsedMs - m.bornAtSec * 1000) / 1000;

    // 卵孵化
    const hatch = evaluateMonsterHatch({
      defId: m.defId,
      ageSec,
      waveTimeSec: elapsedSec,
      mobHpMult: 1,
    });
    if (hatch.shouldHatch && hatch.spawnId) {
      // 兵蟻沿用本局的生成曲線，避免再乘一次孵化時的時間成長。
      const multiplier = m.defId === 'ant_egg' ? 1 : hatch.hpMult ?? 1;
      const child = this.spawnMonsterMinion(hatch.spawnId, m.x, m.y, multiplier);
      if (child && this.config.bossPhaseRules && m.summonerId !== undefined) {
        child.summonerId = m.summonerId;
        child.mvpSummon = m.mvpSummon;
      }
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
