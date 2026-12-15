import { describe, expect, it } from 'vitest';
import { addOrRefreshBuff, getBuffSnapshot, tickBuffs } from './battle-buffs';
import { buffStat, sourcedBuffId } from './buff-sources';

/** 建立只含增益列表的最小宿主。 */
function host() {
  const ctx = { buffs: [], derived: undefined, gearEffectRules: 0, gearEffectState: undefined, recomputeStats: () => undefined };
  return ctx as unknown as ThisParameterType<typeof getBuffSnapshot>;
}

describe('刺客增益來源', () => {
  it('只有指定技能與素質使用獨立識別碼', () => {
    expect(sourcedBuffId('damage', 'cloaking')).toBe('cloaking.damage');
    expect(sourcedBuffId('damage', 'advanced_aura_blade')).toBe('damage');
    expect(sourcedBuffId('speed', 'advanced_katar_mastery')).toBe('speed');
    expect(buffStat('cloaking.damage')).toBe('damage');
    expect(buffStat('damage')).toBe('damage');
  });

  it('較長的拳刃修練不會延長較高的偽裝傷害', () => {
    const h = host();
    addOrRefreshBuff.call(h, sourcedBuffId('damage', 'cloaking'), 0.2, 6000);
    addOrRefreshBuff.call(h, sourcedBuffId('damage', 'advanced_katar_mastery'), 0.12, 10000);
    expect(getBuffSnapshot.call(h, 'direct').damage).toBeCloseTo(0.2);
    tickBuffs.call(h, 6100);
    expect(getBuffSnapshot.call(h, 'direct').damage).toBeCloseTo(0.12);
  });

  it('獨立來源與一般增益取最高值，不相加', () => {
    const h = host();
    addOrRefreshBuff.call(h, 'damage', 0.35, 5000);
    addOrRefreshBuff.call(h, sourcedBuffId('damage', 'cloaking'), 0.2, 5000);
    expect(getBuffSnapshot.call(h, 'direct').damage).toBeCloseTo(0.35);
  });

  it('偽裝解除前的爆擊增益與傷害增益互不覆蓋', () => {
    const h = host();
    addOrRefreshBuff.call(h, sourcedBuffId('crit', 'cloaking'), 0.3, 2000);
    addOrRefreshBuff.call(h, sourcedBuffId('crit', 'advanced_katar_mastery'), 0.08, 9000);
    tickBuffs.call(h, 2100);
    expect(getBuffSnapshot.call(h, 'direct').crit).toBeCloseTo(0.08);
  });
});
