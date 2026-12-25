import { describe, expect, it, vi } from 'vitest';
import { MONSTER_MELEE_COOLDOWN_SEC } from '../combat/battle-constants';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';
import { MONSTER_ATTACK_ANIMATION_MS, updateMonstersMovementAndAttacks } from './monster-movement';
import {
  createRuntimeMonster, createWaveSpawnerState, findCurrentWave, resolveStageScript, tickWaveSpawner,
  type RuntimeMonster,
} from './wave-spawner';

const player = { x: 2560, y: 2560 };
const bounds = { width: 5120, height: 5120, spawnX: player.x, spawnY: player.y };

/** 固定波次抽樣，記錄一般生成、獸潮與精英使用的亂數和出場資料。 */
function sample(
  elapsedSec: number, slot: string, fraction: number,
  { version = 2, elite = false, horde = false, story = false }:
  { version?: 1 | 2; elite?: boolean; horde?: boolean; story?: boolean } = {},
) {
  const script = resolveStageScript('payon', false, false, true, true, true, true, version);
  const state = createWaveSpawnerState(script, DEFAULT_DIFFICULTY);
  state.nextBossIndex = script.bosses.length;
  state.nextEliteAtSec = elite ? elapsedSec : Infinity;
  state.nextHordeAtSec = horde ? elapsedSec : Infinity;
  state.spawnAcc = horde ? 0 : 1;
  const { wave } = findCurrentWave(script, elapsedSec);
  const roll = (wave.pool.indexOf(slot) + fraction) / wave.pool.length;
  const rng = vi.fn(() => roll);
  const monsters: RuntimeMonster[] = [];
  let id = 0;
  tickWaveSpawner(state, {
    elapsedSec, dtSec: 0, playerX: player.x, playerY: player.y, bounds,
    difficulty: DEFAULT_DIFFICULTY, isStory: story, monsters, rng,
    nextMonsterId: () => ++id, addMonster: monster => monsters.push(monster),
    onBossAnnounce: () => {}, onBossEnrage: () => {}, onHordeAnnounce: () => {},
    onMeteorHurtPlayer: () => {}, emitFx: () => {},
  });
  return { monsters, rngCalls: rng.mock.calls.length, waves: script.waves };
}

describe('斐揚森林的苔燈菇生成', () => {
  it.each([
    [29.99, 'spore', 0.1, 'spore'],
    [30, 'spore', 0, 'moss_lantern'],
    [60, 'spore', 0.249, 'moss_lantern'],
    [60, 'spore', 0.25, 'spore'],
    [85, 'spore', 0.12, 'moss_lantern'],
    [169.99, 'spore', 0.12, 'moss_lantern'],
    [170, 'poporing', 0.12, 'poporing'],
    [45, 'willow', 0.12, 'willow'],
  ])('在 %s 秒由 %s 的 %s 槽抽得 %s，保留槽數、落點與亂數次數',
    (time, id, fraction, expected) => {
      const current = sample(time, id, fraction);
      const legacy = sample(time, id, fraction, { version: 1 });
      expect(current.monsters).toHaveLength(1);
      expect(legacy.monsters).toHaveLength(1);
      expect(current.monsters[0]).toMatchObject({
        defId: expected, x: legacy.monsters[0]!.x, y: legacy.monsters[0]!.y,
      });
      expect(current.waves).toEqual(legacy.waves);
      expect(current.rngCalls).toBe(legacy.rngCalls);
    });

  it.each([{ elite: true }, { horde: true }, { story: true }])('保留非一般狩獵生成 %j', options => {
    const current = sample(120, 'spore', 0.1, options);
    const legacy = sample(120, 'spore', 0.1, { ...options, version: 1 });
    expect(current).toEqual(legacy);
    expect(current.monsters.length).toBeGreaterThan(0);
    expect(current.monsters.every(m => m.defId === 'spore')).toBe(true);
  });
});

/** 建立接觸中的普通怪，記錄玩家和替身的命中結果。 */
function meleeAtContact(id: string, damage: number) {
  const monster = createRuntimeMonster({
    id: 1, defId: id, x: player.x + 18, y: player.y, difficulty: DEFAULT_DIFFICULTY,
    elapsedSec: 60, stageTier: 2, gemExpMult: 1, elite: false,
  })!;
  Object.assign(monster, { damage, attackCooldownMs: 0 });
  const onMonsterMeleeHit = vi.fn();
  const onDecoyHit = vi.fn();
  const update = (decoy = false) => updateMonstersMovementAndAttacks([monster], {
    dtSec: 0, dtMs: 0, playerX: player.x, playerY: player.y, playerDead: false, bounds,
    difficulty: DEFAULT_DIFFICULTY, poisonSlow: 0, rng: () => 0.5,
    ...(decoy && { getDecoy: () => ({ ...player, speed: 1 }), onDecoyHit }),
    onMonsterMeleeHit, onMonsterRangedHit: () => {}, onMonsterShootArrow: () => {},
    emitGroundImpact: () => {},
  });
  return { monster, update, onMonsterMeleeHit, onDecoyHit };
}

describe('苔燈菇的接觸前撞', () => {
  it.each([false, true])('零傷害時啟動前撞與冷卻，玩家和替身皆不受擊（替身 %s）', decoy => {
    const { monster, update, onMonsterMeleeHit, onDecoyHit } = meleeAtContact('moss_lantern', 0);
    update(decoy);
    expect(monster.meleeAnimLeftMs).toBe(MONSTER_ATTACK_ANIMATION_MS);
    expect(monster.attackCooldownMs).toBe(MONSTER_MELEE_COOLDOWN_SEC * 1000);
    expect(onMonsterMeleeHit).not.toHaveBeenCalled();
    expect(onDecoyHit).not.toHaveBeenCalled();
  });

  it('正傷害走既有命中流程，其他零傷害普通怪維持原行為', () => {
    const positive = meleeAtContact('moss_lantern', 3);
    positive.update();
    positive.update();
    expect(positive.onMonsterMeleeHit).toHaveBeenCalledExactlyOnceWith(positive.monster);

    const regular = meleeAtContact('spore', 0);
    regular.update();
    expect(regular.monster.meleeAnimLeftMs).toBeUndefined();
    expect(regular.monster.attackCooldownMs).toBe(0);
    expect(regular.onMonsterMeleeHit).not.toHaveBeenCalled();
  });
});
