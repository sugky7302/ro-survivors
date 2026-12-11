import { MonsterTier } from '@entities/monster';
import { STORY_BOSS_HP } from '../story/story-data';
import { BattlePickupKind, type BattleState } from '../battle-state';
import { type RuntimeMonster, createRuntimeMonster, toPublicMonsterState } from '../spawning/wave-spawner';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleStoryActions = Pick<BattleSimulationContext,
  | 'addMonster' | 'collectPickup' | 'config' | 'difficulty' | 'elapsedMs' | 'emitShake' | 'events'
  | 'finishBattle' | 'getState' | 'nextEntityId' | 'pickups' | 'playWeddingOrcCue' | 'playerVx'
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
  if (boss?.defId === 'orc_hero' && script.stageId === 'prt_castle' && this.elapsedMs === 0) {
    this.playWeddingOrcCue(boss);
    return this.getState();
  }
  if (boss && (boss.tier === MonsterTier.Mini || boss.tier === MonsterTier.Mvp)) {
    if (boss.defId === 'high_orc') this.storyActor = undefined;
    const health = STORY_BOSS_HP[id];
    if (health) boss.maxHp = boss.hp = health;
    this.addMonster(boss);
    this.events.push({ type: 'boss_announce', defId: id, tier: boss.tier, x, y });
  }
  return this.getState();
}

/** main I8.highOrc @518854：過場打擊只播放演出，實戰從後續對話結束開始。 */
export function playStoryHighOrcCue(this: BattleStoryActions, phase: 'windup' | 'impact', x: number, y: number): BattleState {
  if (!this.config.isStory || this.waveState.script.stageId !== 'prt_castle' || this.summary) return this.getState();
  if (phase === 'windup') {
    const { script } = this.waveState;
    const actor = createRuntimeMonster({
      id: this.nextEntityId++, defId: 'high_orc', x, y, elapsedSec: this.elapsedMs / 1000,
      difficulty: this.difficulty, stageTier: script.stageTier, gemExpMult: script.gemExpMult, elite: false,
    });
    if (actor) {
      actor.facingX = Math.sign(this.playerX - x) || 1;
      actor.facingY = 0;
      this.storyActor = { ...toPublicMonsterState(actor), bossAttackAnimMs: 0 };
    }
  } else if (this.storyActor?.defId === 'high_orc' && this.storyActor.bossAttackAnimMs !== undefined) {
    this.storyActor = { ...this.storyActor, bossAttackAnimMs: undefined };
    this.events.push(
      { type: 'fx', x, y, radius: 38, fx: 'fx_high_orc_impact', strKey: 'fx_high_orc_impact' },
      { type: 'sfx', sound: 'ef_magnumbreak', volume: 0.7 },
    );
    this.emitShake(350, 6);
  }
  return this.getState();
}

/** 排入婚禮劇情使用的獸人動作與音效。 */
export function playWeddingOrcCue(this: BattleStoryActions, orc: RuntimeMonster): void {
  const strike = this.storyActor?.defId === orc.defId;
  this.storyActor = {
    ...toPublicMonsterState(orc),
    ...(strike ? { bossAttackAnimMs: 200 } : {}),
  };
  const { x, y } = orc;
  if (strike) {
    this.events.push(
      { type: 'boss_area_fx', area: { kind: 'circle', x: x + 36, y, radius: 42 }, style: 'slash' },
      { type: 'sfx', sound: 'ef_bash', volume: 0.8 },
    );
    this.emitShake(300, 5);
  } else {
    this.events.push(
      { type: 'fx', x, y, radius: 45, fx: 'fx_smoke', strKey: 'fx_smoke' },
      { type: 'sfx', sound: 'ef_teleportation', volume: 0.6 },
    );
  }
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
