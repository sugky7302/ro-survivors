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

it('心神凝聚的狀態列以技能命名，詳細內容保留 AGI 與 DEX 的實際百分比', () => {
  const [entry] = buildPlayerStatusHud({
    ...player(),
    buffs: [{ id: 'agiDex', value: .12, durationMs: 10000, remainingMs: 4630, stacks: 1 }],
  }, translate);
  expect(entry).toMatchObject({
    id: 'agiDex', isBuff: true, iconUrl: 'assets/icons/ac_concentration.png',
    labelKey: 'skill.concentration.name', countdown: { ratio: .463, expiring: false },
  });
  expect(entry.tooltip?.body?.rows).toContainEqual({ label: 'hud.runTooltip.effect.agiDex', value: '12%' });
});

it('同一素質的重疊增益保留各自倒數，並標示實際生效值', () => {
  const statuses = buildPlayerStatusHud({
    ...player(),
    buffs: [
      { id: 'cloaking.damage', value: .2, durationMs: 6000, remainingMs: 4000, stacks: 1 },
      { id: 'advanced_katar_mastery.damage', value: .12, durationMs: 10000, remainingMs: 9000, stacks: 1 },
      { id: 'advanced_deadly_poison.damage', value: .2, durationMs: 8000, remainingMs: 7000, stacks: 1 },
      { id: 'speed', value: .1, durationMs: 5000, remainingMs: 4000, stacks: 1 },
    ],
  }, translate);
  /** 取出指定增益的重疊說明。 */
  const note = (id: string) => statuses.find((status) => status.id === id)!.tooltip!.body!.rows!
    .find((row) => row.label === 'hud.runTooltip.effective')?.value;
  expect(statuses).toHaveLength(4);
  expect(note('cloaking.damage')).toBeUndefined();
  expect(note('advanced_katar_mastery.damage')).toBe('hud.runTooltip.higherApplies:{"value":"20%"}');
  expect(note('advanced_deadly_poison.damage')).toBe('hud.runTooltip.notStacked');
  expect(note('speed')).toBeUndefined();
});
