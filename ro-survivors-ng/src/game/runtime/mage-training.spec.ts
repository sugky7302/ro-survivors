import { describe, expect, it } from 'vitest';
import { MageTraining } from './mage-training';

describe('法師出征訓練', () => {
  it('只有武器普攻起步，依序學四張測試卡，複製之間續玩結果與未中斷相同', () => {
    const session = new MageTraining();
    expect(session.view().slots.map(slot => slot.id)).toEqual(['atk_rod']);
    const initial = session.view().slots[0];
    for (let i = 0; i < 4; i++) expect(session.learnNext()).toBe(true);
    expect(session.learnNext()).toBe(false);
    expect(session.view().slots[0]).toEqual(initial);
    expect(session.view().slots.map(slot => slot.id)).toEqual(['atk_rod', 'firebolt', 'coldbolt', 'meteor_storm', 'frost_nova']);
    const before = session.advance(2090);
    expect(before.filter(hit => hit.source === 'copy')).toMatchObject([{ atMs: 2080, linked: true }]);
    const saved = JSON.stringify(session.snapshot());
    expect(session.snapshot().battle?.events.map(event => event.atMs)).toEqual([2100, 2120]);
    const resumed = new MageTraining(JSON.parse(saved));
    const continuous = session.advance(20000);
    expect(resumed.advance(20000)).toEqual(continuous);
    expect(resumed.snapshot()).toEqual(session.snapshot());
    expect(resumed.view()).toEqual(session.view());
    expect(continuous.some(hit => hit.source === 'card' && hit.damage > 0)).toBe(true);
    expect(continuous.some(hit => hit.skill === 'meteor_storm')).toBe(true);
    expect(continuous.some(hit => hit.skill === 'frost_nova')).toBe(true);
    expect(continuous.every(hit => Object.keys(hit.factors!).length === 7)).toBe(true);
    expect(() => new MageTraining({ ...JSON.parse(saved), v: 3 })).toThrow();
  });
});
