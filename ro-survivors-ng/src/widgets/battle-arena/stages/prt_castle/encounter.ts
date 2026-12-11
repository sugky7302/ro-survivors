import type { StageEncounterHooks, StageEncounterHost, StageCueHost } from '../stage-module';
import type { BattleMonsterState } from '../../model/battle-state';

/** 在婚禮演出借用獸人英雄。實戰 High Orc 出現時移除過場演員。 */
function useStoryBossCue(host: StageEncounterHost, boss: BattleMonsterState): boolean {
  if (boss.defId === 'high_orc') host.storyActor = undefined;
  if (boss.defId !== 'orc_hero' || host.elapsedMs !== 0) return false;

  const strike = host.storyActor?.defId === boss.defId;
  host.storyActor = {
    ...boss,
    ...(strike ? { bossAttackAnimMs: 200 } : {}),
  };
  const { x, y } = boss;
  if (strike) {
    host.events.push(
      { type: 'boss_area_fx', area: { kind: 'circle', x: x + 36, y, radius: 42 }, style: 'slash' },
      { type: 'sfx', sound: 'ef_bash', volume: 0.8 },
    );
    host.emitShake(300, 5);
  } else {
    host.events.push(
      { type: 'fx', x, y, radius: 45, fx: 'fx_smoke', strKey: 'fx_smoke' },
      { type: 'sfx', sound: 'ef_teleportation', volume: 0.6 },
    );
  }
  return true;
}

/** 播放 High Orc 預備與打擊演出。實戰首領在精銳過場結束後另行加入。 */
function playStoryBossCue({ simulation: host, playerX, createActor }: StageCueHost, phase: 'windup' | 'impact', x: number, y: number): void {
  if (phase === 'windup') {
    const actor = createActor('high_orc', x, y);
    if (actor) {
      host.storyActor = { ...actor, facingX: Math.sign(playerX - x) || 1, facingY: 0, bossAttackAnimMs: 0 };
    }
  } else if (host.storyActor?.defId === 'high_orc' && host.storyActor.bossAttackAnimMs !== undefined) {
    host.storyActor = { ...host.storyActor, bossAttackAnimMs: undefined };
    host.events.push(
      { type: 'fx', x, y, radius: 38, fx: 'fx_high_orc_impact', strKey: 'fx_high_orc_impact' },
      { type: 'sfx', sound: 'ef_magnumbreak', volume: 0.7 },
    );
    host.emitShake(350, 6);
  }
}

export const castleEncounter: StageEncounterHooks = {
  useStoryBossCue,
  playStoryBossCue,
  storyDeathVolume: (monsterId) => monsterId === 'high_orc' ? 0.8 : undefined,
};
