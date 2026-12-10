import { describe, expect, it } from 'vitest';

import { EMPTY_BUFF_SNAPSHOT } from './combat/damage-pipeline';
import { buildPlayerStatusHud } from './player-status-hud';
import type { BattlePlayerState } from './battle-state';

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

describe('HUD 狀態列的靈魂充能', () => {
  it('0 層時不顯示，累積後顯示圖示、層數與追加目標說明', () => {
    expect(buildPlayerStatusHud(player(), translate, 0)).toHaveLength(0);

    const [status] = buildPlayerStatusHud(player(), translate, 3);
    expect(status).toMatchObject({
      id: 'soulCharge',
      labelKey: 'hud.status.soulCharge',
      stacks: 3,
      isBuff: true,
      iconUrl: 'assets/icons/mg_soulstrike.png',
      animateOnStackChange: true,
    });
    // 沒有時間限制，只顯示層數。
    expect(status!.countdown).toBeUndefined();
    expect(status!.tooltip).toMatchObject({
      title: 'hud.status.soulCharge',
      body: {
        subtitle: 'hud.runTooltip.buff',
        lines: ['hud.runTooltip.soulChargeEffect:{"n":3}'],
        rows: [{ label: 'hud.runTooltip.stacks', value: '3' }],
      },
    });
  });
});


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
  }, translate, 4, 1000);
  expect(statuses.filter(({ isBuff }) => isBuff).map(({ id }) => id)).toEqual(['speed', 'soulCharge', 'damage']);
  expect(statuses.filter(({ isBuff }) => !isBuff).map(({ id }) => id)).toEqual(['blind', 'poison']);
  expect(statuses.find(({ id }) => id === 'poison')).toMatchObject({
    iconUrl: 'assets/icons/tf_poison.png', stacks: 2, countdown: { ratio: .6, expiring: true },
  });
  expect(statuses.find(({ id }) => id === 'damage')?.stacks).toBeUndefined();
});
