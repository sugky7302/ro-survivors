import { describe, expect, it } from 'vitest';
import { MonsterTier } from '../monsters/monster.constants';
import { buildBossResult, classifyBattleOutcome } from './battle-boss-result';

/** 建立只含結算所需欄位的首領。 */
function boss(over: Partial<Parameters<typeof buildBossResult>[0][number]> = {}): Parameters<typeof buildBossResult>[0][number] {
  return {
    defId: 'maya', def: { name: 'monster.maya.name' }, tier: MonsterTier.Mvp, hp: 300, maxHp: 1000,
    bornAtSec: 810, dead: false, ...over,
  } as never;
}

describe('classifyBattleOutcome', () => {
  it('撤離優先，其次勝利，再依玩家是否倒下區分死亡與逾時', () => {
    expect(classifyBattleOutcome(false, true, true)).toBe('retreat');
    expect(classifyBattleOutcome(true, false, false)).toBe('victory');
    expect(classifyBattleOutcome(false, false, true)).toBe('death');
    expect(classifyBattleOutcome(false, false, false)).toBe('timeout');
  });
});

describe('buildBossResult', () => {
  it('逾時時換算剩餘血量、有效輸出與通關所需輸出', () => {
    const r = buildBossResult([boss()], 900_000, 900_000)!;
    expect(r.remainingRatio).toBeCloseTo(0.3);
    expect(r.engagedMs).toBe(90_000);
    // 打掉 700 HP / 90 秒；90 秒內要打完 1000 HP 需 11.1 DPS。
    expect(r.effectiveDps).toBe(8);
    expect(r.requiredDps).toBe(11);
  });

  it('沒有首領登場、首領已死或只剩召喚物時回傳 undefined', () => {
    expect(buildBossResult([], 1000)).toBeUndefined();
    expect(buildBossResult([boss({ dead: true })], 1000)).toBeUndefined();
    expect(buildBossResult([boss({ summonerId: 3 })], 1000)).toBeUndefined();
  });

  it('優先選 MVP，無時限關卡不給通關所需輸出', () => {
    const mini = boss({ tier: MonsterTier.Mini, defId: 'toad', maxHp: 99999 });
    const r = buildBossResult([mini, boss()], 900_000)!;
    expect(r.defId).toBe('maya');
    expect(r.requiredDps).toBeUndefined();
  });

  it('剛登場時有效輸出為 0 且血量比例限制在 0..1', () => {
    const r = buildBossResult([boss({ hp: 5000 })], 810_000, 900_000)!;
    expect(r.remainingRatio).toBe(1);
    expect(r.effectiveDps).toBe(0);
  });
});
