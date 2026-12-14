import { MonsterTier } from '../monsters/monster.constants';
import { resolveStageStory, stageRegistry } from '../stages/gameplay-registry';
import { BattlePickupKind } from '../events/loot';
import type { BattleState } from './battle-state';
import { type RuntimeMonster, createRuntimeMonster, toPublicMonsterState } from '../spawning/wave-spawner';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleStoryActions = Pick<BattleSimulationContext,
  | 'monsters' | 'monstersById' | 'addMonster' | 'collectPickup' | 'config' | 'difficulty' | 'elapsedMs' | 'emitShake' | 'events'
  | 'finishBattle' | 'getState' | 'nextEntityId' | 'pickups' | 'playerVx'
  | 'playerVy' | 'playerX' | 'playerY' | 'storyActor' | 'summary' | 'waveState'
>;

/** 更新劇情指定的玩家位置及朝向。 */
export function moveStoryPlayer(this: BattleStoryActions, x: number, y: number): BattleState {
  if (this.config.isStory && !this.summary) {
    this.storyActor = undefined;
    this.playerX = x;
    this.playerY = y;
    this.playerVx = 0;
    this.playerVy = 0;
  }
  return this.getState();
}

/** 在指定座標建立劇情首領。 */
export function spawnStoryBoss(this: BattleStoryActions, id: string, x: number, y: number): BattleState {
  if (!this.config.isStory || this.summary) return this.getState();
  const { script } = this.waveState;
  const boss = createRuntimeMonster({
    id: this.nextEntityId++, defId: id, x, y, elapsedSec: this.elapsedMs / 1000,
    difficulty: this.difficulty, stageTier: script.stageTier, gemExpMult: script.gemExpMult, elite: false,
  });
  const useStoryCue = stageRegistry.resolve(script.stageId)?.encounter?.useStoryBossCue;
  if (boss && useStoryCue?.(this, toPublicMonsterState(boss))) return this.getState();
  if (boss && (boss.tier === MonsterTier.Mini || boss.tier === MonsterTier.Mvp)) {
    const story = resolveStageStory(script.stageId);
    const health = story?.bossHp?.[id];
    const duelDamage = story?.duelDamage?.[id];
    if (health) boss.maxHp = boss.hp = health;
    if (duelDamage !== undefined) {
      // 轉場撤走墓園追兵，不觸發擊殺獎勵。
      for (const monster of this.monsters) monster.dead = true;
      this.monsters.length = 0;
      this.monstersById.clear();
      boss.damage = boss.baseDamage = duelDamage;
    }
    this.addMonster(boss);
    this.events.push({ type: 'boss_announce', defId: id, tier: boss.tier, x, y });
  }
  return this.getState();
}

/** 依關卡在原本的模擬階段播放首領演出。 */
export function playStoryHighOrcCue(this: BattleStoryActions, phase: 'windup' | 'impact', x: number, y: number): BattleState {
  if (!this.config.isStory || this.summary) return this.getState();
  const { script } = this.waveState;
  stageRegistry.resolve(script.stageId)?.encounter?.playStoryBossCue?.({
    simulation: this,
    playerX: this.playerX,
    createActor: (id, x, y) => {
      const actor = createRuntimeMonster({
        id: this.nextEntityId++, defId: id, x, y, elapsedSec: this.elapsedMs / 1000,
        difficulty: this.difficulty, stageTier: script.stageTier, gemExpMult: script.gemExpMult, elite: false,
      });
      return actor ? toPublicMonsterState(actor) : undefined;
    },
  }, phase, x, y);
  return this.getState();
}

/** 完成劇情段落並還原後續戰鬥狀態。 */
export function completeStory(this: BattleStoryActions): BattleState {
  if (this.config.isStory && !this.summary) {
    for (const pickup of this.pickups) {
      if (!pickup.dead && pickup.kind !== BattlePickupKind.Chest) this.collectPickup(pickup, true);
    }
    this.finishBattle(true, false);
  }
  return this.getState();
}
