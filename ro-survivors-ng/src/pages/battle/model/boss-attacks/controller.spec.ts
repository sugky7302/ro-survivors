import { describe, expect, it } from 'vitest';

import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import type { MonsterTier } from '@entities/monster';
import type { BattleEvent } from '../battle-state';
import { createRuntimeMonster } from '../wave-spawner';
import { BossAttackController } from './controller';

function setup(defId: string, seed: number, tier?: MonsterTier, gcdMultiplier = 1) {
  const bounds = { width: 3000, height: 3000, spawnX: 1500, spawnY: 1500 };
  const monster = createRuntimeMonster({
    defId, id: 1, x: 1500, y: 1500, elapsedSec: 0, difficulty: DEFAULT_DIFFICULTY,
    stageTier: 1, gemExpMult: 1, elite: false,
  })!;
  const boss = { ...monster, tier: tier ?? monster.tier };
  const controller = new BossAttackController();
  controller.reset(seed);
  let distance = 0;
  let hasTarget = true;
  let events: BattleEvent[] = [];

  return {
    boss,
    setDistance: (next: number) => { distance = next; },
    setTarget: (next: boolean) => { hasTarget = next; },
    tick(nowMs: number) {
      events = [];
      const locked = controller.update(boss, {
        nowMs, bounds, gcdMultiplier, cadence: 1, allowSummons: true, endless: false,
        target: () => hasTarget ? { x: boss.x - distance, y: boss.y } : undefined,
        hurt: () => undefined,
        emit: (event) => events.push(event),
        spawn: () => true,
        spawnBellGuardian: () => undefined,
      });
      return {
        casts: events.flatMap((event) => event.type === 'boss_cast' ? [event.nameKey] : []),
        shakes: events.filter((event) => event.type === 'shake'),
        locked,
        warnings: controller.view(boss, nowMs)?.bossTelegraphs ?? [],
      };
    },
  };
}

describe('頭目招式排程', () => {
  it('每招冷卻獨立，Luna llena 在 11 秒之前不能連放', () => {
    const fight = setup('eclipse', 3);
    fight.setDistance(600);
    expect(fight.tick(2500).casts).toEqual(['Luna llena']);
    expect(fight.tick(5500).casts).toEqual([]);
    expect(fight.tick(13499).casts).toEqual([]);
    expect(fight.tick(13500).casts).toEqual(['Luna llena']);
  });

  it('初始全域冷卻 2500 ms，Mini 全域冷卻 3000 ms', () => {
    const fight = setup('eclipse', 3);
    expect(fight.tick(2499).casts).toEqual([]);
    expect(fight.tick(2500).casts).toEqual(['Luna llena']);
    expect(fight.tick(5499).casts).toEqual([]);
    expect(fight.tick(5500).casts).toHaveLength(1);
  });

  it('依種子決定個別招式的初始冷卻，最晚在 3000 ms 內就緒', () => {
    const fight = setup('eclipse', 4);
    fight.setDistance(600);
    expect(fight.tick(2500).casts).toEqual([]);
    expect(fight.tick(3000).casts).toEqual(['Luna llena']);
  });

  it('MVP 全域冷卻基值為 2200 ms，套用場景倍率 0.7', () => {
    const fight = setup('eclipse', 3, 'mvp', 0.7);
    expect(fight.tick(2500).casts).toEqual(['Luna llena']);
    expect(fight.tick(4039).casts).toEqual([]);
    expect(fight.tick(4040).casts).toHaveLength(1);
  });

  it('施放前依每招距離檢查，頭目走進距離即可施放', () => {
    const fight = setup('eclipse', 3);
    fight.setDistance(651);
    expect(fight.tick(3000).casts).toEqual([]);
    fight.setDistance(650);
    expect(fight.tick(3050).casts).toEqual(['Luna llena']);
  });

  it('沒有活目標或被定身時保留冷卻，條件解除才施放', () => {
    const fight = setup('toad', 7);
    fight.setTarget(false);
    expect(fight.tick(2500).casts).toEqual([]);
    fight.setTarget(true);
    fight.boss.statuses.stunMs = 1;
    expect(fight.tick(2550).casts).toEqual([]);
    fight.boss.statuses.stunMs = 0;
    expect(fight.tick(2600).casts).toEqual(['Croar']);
  });

  it('扇形的 3200 ms 施放鎖長於全域冷卻', () => {
    const fight = setup('toad', 9);
    expect(fight.tick(2500).casts).toEqual(['Chorro de burbujas']);
    expect(fight.tick(5500)).toMatchObject({ casts: [], locked: true });
    expect(fight.tick(5699)).toMatchObject({ casts: [], locked: true });
    expect(fight.tick(5700).casts).toHaveLength(1);
  });

  it('Skeleton General 的兩種召喚各自計算冷卻', () => {
    const fight = setup('skeleton_general', 0);
    // 在一般招式的範圍之外，驗證兩種召喚仍各自計算冷卻。
    fight.setDistance(675);
    const first = fight.tick(2500).casts;
    const second = fight.tick(5500).casts;
    expect([...first, ...second].sort()).toEqual(['¡A formar!', '¡Arqueros, a mí!'].sort());
    expect(fight.tick(6000).casts).toEqual([]);
  });

  it('Baphomet 的 Embestida 只有第一個塵土落點震動', () => {
    const fight = setup('baphomet', 4);
    fight.setDistance(500);

    const cast = fight.tick(3000);
    expect(cast.casts).toEqual(['Embestida']);
    expect(cast.shakes).toEqual([]);
    expect(fight.tick(4000).shakes).toEqual([]);
    // 預警結束後，衝刺跨過第一個塵土落點（280 ms 的 1/6）才震動。
    expect(fight.tick(4046).shakes).toEqual([]);
    expect(fight.tick(4047).shakes).toEqual([
      { type: 'shake', durationMs: 200, magnitude: 3.375 },
    ]);
    expect(fight.tick(4280).shakes).toEqual([]);
  });

  it('Baphomet 的 Terremoto 在 1700 ms 預警結束時震動', () => {
    const fight = setup('baphomet', 0);
    fight.setDistance(120);

    const cast = fight.tick(3000);
    expect(cast.casts).toEqual(['Terremoto']);
    expect(cast.shakes).toEqual([]);
    expect(fight.tick(4699).shakes).toEqual([]);
    expect(fight.tick(4700).shakes).toEqual([
      { type: 'shake', durationMs: 200, magnitude: 7 },
    ]);
    expect(fight.tick(5000).shakes).toEqual([]);
  });

  it('相同種子產生相同的選招與落點', () => {
    const first = setup('eclipse', 3);
    const second = setup('eclipse', 3);
    for (const time of [2500, 2850, 3200, 3550, 3900, 5000, 5500, 7000]) {
      expect(first.tick(time)).toEqual(second.tick(time));
    }
  });
});
