import { describe, expect, it } from 'vitest';

import { type BattlePlayerState } from '@game';
import { EMPTY_BUFF_SNAPSHOT } from '@game/stages';
import { buildPlayerStatusHud } from './player-status-hud';

/** 只回傳 key 的翻譯替身，args 以 JSON 附在後面方便檢查層數。 */
const translate = (key: string, args?: Record<string, string | number>) =>
  args ? `${key}:${JSON.stringify(args)}` : key;

/** 建立僅供狀態列使用的最小玩家狀態。 */
function player(): BattlePlayerState {
  return {
    hp: 100,
    maxHp: 100,
    exp: 0,
    expNext: 10,
    level: 20,
    buffs: [],
    stats: EMPTY_BUFF_SNAPSHOT as unknown as BattlePlayerState['stats'],
  } as unknown as BattlePlayerState;
}

it('增益與異常依有效套用時間排序，只為有效期及實際層數提供徽章資料', () => {
  const statuses = buildPlayerStatusHud({
    ...player(),
    buffs: [
      { id: 'damage', value: .2, durationMs: 8000, remainingMs: 3000, stacks: 1 },
      { id: 'speed', value: .2, durationMs: 5000, remainingMs: 4500, stacks: 1 },
    ],
    statuses: [
      { id: 'poison', durationMs: 5000, remainingMs: 3000, stacks: 2 },
      { id: 'blind', durationMs: 5000, remainingMs: 4900, stacks: 1 },
      { id: 'curse', durationMs: 5000, remainingMs: 0, stacks: 1 },
    ],
  }, translate);
  expect(statuses.filter(({ isBuff }) => isBuff).map(({ id }) => id)).toEqual(['speed', 'damage']);
  expect(statuses.filter(({ isBuff }) => !isBuff).map(({ id }) => id)).toEqual(['blind', 'poison']);
  expect(statuses.find(({ id }) => id === 'poison')).toMatchObject({
    iconUrl: 'assets/icons/tf_poison.png', stacks: 2, countdown: { ratio: .6, expiring: true },
  });
  expect(statuses.find(({ id }) => id === 'damage')?.stacks).toBeUndefined();
});

it('能量外套增益顯示護盾量、圖示與剩餘時間倒數', () => {
  const [status] = buildPlayerStatusHud({
    ...player(),
    buffs: [{ id: 'psiMantle', value: 320, durationMs: 15000, remainingMs: 12000, stacks: 1 }],
  }, translate);
  expect(status).toMatchObject({ id: 'psiMantle', isBuff: true, iconUrl: 'assets/icons/mg_energycoat.png' });
  expect(status!.countdown).toMatchObject({ ratio: .8 });
});
