import { describe, expect, it } from 'vitest';

import { EMPTY_BUFF_SNAPSHOT } from './damage-pipeline';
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
      icon: '✦',
      animateOnStackChange: true,
    });
    // 沒有時間限制，只顯示層數。
    expect(status!.remainingSec).toBeGreaterThan(1_000_000);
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
