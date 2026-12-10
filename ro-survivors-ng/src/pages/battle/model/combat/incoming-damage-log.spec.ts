import { describe, expect, it } from 'vitest';
import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@entities/character';
import { DEFAULT_DIFFICULTY } from '@entities/difficulty';
import { localeFixtureTranslator } from '@shared/lib/i18n/testing';
import { createBattleSimulator } from '../simulation/battle-simulator';
import type { BattleInitConfig } from '../battle-state';
import { IncomingDamageLog } from './incoming-damage-log';
import { buildIncomingDamageView } from '../incoming-damage-view';

const melee = { kind: 'melee', monsterId: 'thief_bug' } as const;
const boss = { kind: 'boss', monsterId: 'golden_thief_bug', skillKey: 'Mandíbulas de oro' } as const;

describe('承受傷害來源排名', () => {
  it('同一來源加總，保持降序，最後一擊與累計最高的來源獨立', () => {
    const log = new IncomingDamageLog();
    log.record(melee, 22);
    log.record(boss, 17);
    log.record(melee, 11);
    log.record(boss, 0);
    log.markFatal(boss, 17);
    const view = buildIncomingDamageView(log.summary(), localeFixtureTranslator('zh-TW'));
    expect(view.rows.map(row => [row.label, row.damage, row.ratio])).toEqual([
      [expect.stringContaining('接觸攻擊'), 33, .66],
      ['黃金蟲 · 黃金大顎', 17, .34],
    ]);
    expect(view.fatal).toEqual({ label: '黃金蟲 · 黃金大顎', damage: 17 });
    expect(view.total).toBe(50);
  });

  it('可累計續玩前的受擊，缺少舊資料時標明統計從續玩後開始', () => {
    const log = new IncomingDamageLog();
    log.record(melee, 12);
    const resumed = new IncomingDamageLog();
    resumed.restore(log.snapshot());
    resumed.record(melee, 4);
    expect(resumed.summary()).toMatchObject({ partial: false, rows: [{ source: melee, damage: 16 }] });
    resumed.restore(undefined);
    resumed.record(melee, 4);
    expect(resumed.summary()).toMatchObject({ partial: true, rows: [{ source: melee, damage: 4 }] });
  });

  it('實際碰撞可致死，超過剩餘 HP 的傷害只計入剩餘 HP', () => {
    const character = createCharacter(
      { name: '測試角色', job: 'mage', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'incoming-damage', createdAt: 1, characters: [] },
    );
    const config: BattleInitConfig = {
      character, stash: normalizeAccountStash({}), stageId: 'prontera',
      difficulty: DEFAULT_DIFFICULTY, isStory: true, rng: () => .99,
      mapBounds: { width: 1200, height: 1200, spawnX: 600, spawnY: 600 },
    };
    const simulator = createBattleSimulator();
    simulator.init(config);
    const snapshot = simulator.toSnapshot();
    simulator.fromSnapshot({ ...snapshot, hp: 1 }, config);
    const { x, y } = simulator.getState().player;
    simulator.spawnTestMonster({ defId: melee.monsterId, x: x + 1, y });
    for (let i = 0; i < 100 && !simulator.getState().summary; i++) {
      simulator.step(50, { moveX: 0, moveY: 0 });
    }
    const log = simulator.getState().summary?.incomingDamage;
    const hit = simulator.drainEvents().find(event => event.type === 'damage' && event.isPlayerTarget);
    expect(log?.partial).toBe(false);
    expect(log?.fatal?.source).toMatchObject(melee);
    expect(log?.fatal?.damage).toBeGreaterThanOrEqual(1);
    expect(log?.fatal?.damage).toBeLessThan(hit?.type === 'damage' ? hit.amount : 0);
    expect(log?.rows).toEqual([log?.fatal]);
  });
});
