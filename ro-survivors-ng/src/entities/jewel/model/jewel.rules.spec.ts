import { describe, expect, it } from 'vitest';

import {
  JEWEL_BREAK_DUST,
  JEWEL_COLORS,
  JEWEL_CRAFT_DUST_COST,
  JEWEL_CRAFT_KAFRA_COST,
  JEWEL_SKILL_TABLE,
  JEWEL_TWO_HANDED_MULTIPLIER,
  breakJewels,
  canSocketJewelInSlot,
  craftJewel,
  formatJewelKey,
  getJewelBreakDust,
  getJewelRequiredJob,
  getJewelSocketCount,
  getJewelValue,
  listCraftableJewelTemplates,
  parseJewelKey,
  rollJewelQuality,
  scoreJewel,
  scoreJewelSlots,
  socketJewel,
  unsocketJewel,
} from '../index';

describe('entities/jewel 靜態資料與鍵值解析', () => {
  it('涵蓋 5 種寶石顏色與 6 大基礎職業完整技能表', () => {
    expect(JEWEL_COLORS).toEqual(['g', 'r', 'y', 'o', 'b']);
    expect(Object.keys(JEWEL_SKILL_TABLE)).toHaveLength(6);
    const totalSkills = Object.values(JEWEL_SKILL_TABLE).reduce(
      (sum, jobMap) => sum + Object.keys(jobMap).length,
      0,
    );
    expect(totalSkills).toBe(54);
  });

  it('parseJewelKey 與 formatJewelKey 正確解析 5 種顏色並拒絕無效鍵值', () => {
    const g = parseJewelKey('g.str.4');
    expect(g).toEqual({ color: 'g', what: 'str', quality: 4 });
    expect(formatJewelKey(g!)).toBe('g.str.4');

    const r = parseJewelKey('r.bash.2');
    expect(r).toEqual({ color: 'r', what: 'bash', quality: 2 });
    expect(getJewelRequiredJob(r!)).toBe('swordsman');

    // 普攻紅寶石不綁職業（全職業適用）
    const rBasic = parseJewelKey('r.basic-mage.3');
    expect(rBasic).toEqual({ color: 'r', what: 'basic-mage', quality: 3 });
    expect(getJewelRequiredJob(rBasic!)).toBeNull();

    // provoke 不可作為傷害紅寶石（dmg=false）
    expect(parseJewelKey('r.provoke.1')).toBeNull();

    // 黃寶石（含舊版相容 legacy pierce）
    const y = parseJewelKey('y.shield_bash.pierce.4');
    expect(y).toEqual({ color: 'y', what: 'shield_bash', util: 'pierce', quality: 4 });
    expect(formatJewelKey(y!)).toBe('y.shield_bash.pierce.4');

    // 超出品質或非法欄位
    expect(parseJewelKey('g.str.5')).toBeNull();
    expect(parseJewelKey('o.invalid.0')).toBeNull();
  });
});

describe('entities/jewel 開孔、相容性、數值與分數規則', () => {
  it('getJewelSocketCount 依階級與聖物品質決定孔數（ub）', () => {
    expect(getJewelSocketCount(1, 5)).toBe(0);
    expect(getJewelSocketCount(2, 4)).toBe(0);
    expect(getJewelSocketCount(3, 0)).toBe(1);
    expect(getJewelSocketCount(3, 4)).toBe(1);
    expect(getJewelSocketCount(3, 5)).toBe(2);
  });

  it('canSocketJewelInSlot 驗證 5 色部位限制', () => {
    expect(canSocketJewelInSlot('g', 'armor')).toBe(true);
    expect(canSocketJewelInSlot('g', 'weapon')).toBe(true);
    expect(canSocketJewelInSlot('r', 'weapon')).toBe(true);
    expect(canSocketJewelInSlot('r', 'shield')).toBe(true);
    expect(canSocketJewelInSlot('r', 'armor')).toBe(false);
    expect(canSocketJewelInSlot('y', 'acc1')).toBe(true);
    expect(canSocketJewelInSlot('y', 'acc2')).toBe(true);
    expect(canSocketJewelInSlot('o', 'head_mid')).toBe(true);
    expect(canSocketJewelInSlot('b', 'shoes')).toBe(true);
  });

  it('getJewelValue 與 scoreJewel 支援雙手 2x 倍率與二轉職業血統匹配', () => {
    const rBash = parseJewelKey('r.bash.4')!;
    expect(getJewelValue(rBash, 1)).toBeCloseTo(0.12, 6);
    expect(getJewelValue(rBash, JEWEL_TWO_HANDED_MULTIPLIER)).toBeCloseTo(0.24, 6);

    // knight 繼承 swordsman 血統，bash 紅寶石在雙手武上得分 round(0.24 * 60) = 14
    expect(scoreJewel('r.bash.4', 'knight', 2)).toBe(14);
    // mage 無法享用 bash 紅寶石 -> 0 分
    expect(scoreJewel('r.bash.4', 'mage', 2)).toBe(0);
    // 普攻紅寶石對跨職業仍生效
    expect(scoreJewel('r.basic-mage.4', 'knight', 1)).toBe(7);

    // 祖母綠 STR 4 級（value=5）對近戰權重 3 -> 15 分
    expect(scoreJewel('g.str.4', 'knight', 1)).toBe(15);
    expect(scoreJewelSlots(['g.str.4', null, 'r.bash.4'], 'knight', 1)).toBe(22);
  });
});

describe('entities/jewel 分解、打造與鑲嵌純函式', () => {
  it('breakJewels 計算粉塵並更新庫存', () => {
    expect(getJewelBreakDust('g.str.0')).toBe(JEWEL_BREAK_DUST[0]);
    expect(getJewelBreakDust('g.str.4')).toBe(JEWEL_BREAK_DUST[4]);
    const res = breakJewels({ 'g.str.0': 3, 'o.crit.4': 1 }, { 'g.str.0': 2, 'o.crit.4': 5 });
    expect(res.brokenCount).toBe(3);
    expect(res.dustGained).toBe(20 * 2 + 160);
    expect(res.stock).toEqual({ 'g.str.0': 1 });
  });

  it('rollJewelQuality 與 craftJewel 遵循費用與機率分佈', () => {
    expect(rollJewelQuality(() => 0)).toBe(0);
    expect(rollJewelQuality(() => 0.99)).toBe(4);
    expect(listCraftableJewelTemplates('r', 'swordsman').length).toBeGreaterThan(0);

    const noDust = craftJewel('g', JEWEL_CRAFT_DUST_COST - 1, JEWEL_CRAFT_KAFRA_COST, {});
    expect(noDust.ok).toBe(false);
    expect(noDust.reason).toBe('insufficient_dust');

    const noKafra = craftJewel('g', JEWEL_CRAFT_DUST_COST, JEWEL_CRAFT_KAFRA_COST - 1, {});
    expect(noKafra.ok).toBe(false);
    expect(noKafra.reason).toBe('insufficient_kafra');

    const ok = craftJewel('g', 250, 2000, {}, { rng: () => 0 });
    expect(ok.ok).toBe(true);
    expect(ok.jewelKey).toBe('g.str.0');
    expect(ok.dustRemaining).toBe(150);
    expect(ok.kafraRemaining).toBe(1000);
    expect(ok.stock['g.str.0']).toBe(1);
  });

  it('socketJewel 與 unsocketJewel 免費插拔並退回舊寶石', () => {
    const s1 = socketJewel([null], { 'r.bash.2': 1, 'r.magnum.3': 1 }, 0, 'r.bash.2', 'weapon');
    expect(s1.changed).toBe(true);
    expect(s1.slots).toEqual(['r.bash.2']);
    expect(s1.stock['r.bash.2']).toBeUndefined();

    const s2 = socketJewel(s1.slots, s1.stock, 0, 'r.magnum.3', 'weapon');
    expect(s2.changed).toBe(true);
    expect(s2.removedJewelKey).toBe('r.bash.2');
    expect(s2.slots).toEqual(['r.magnum.3']);
    expect(s2.stock['r.bash.2']).toBe(1);

    const u = unsocketJewel(s2.slots, s2.stock, 0);
    expect(u.changed).toBe(true);
    expect(u.slots).toEqual([null]);
    expect(u.stock['r.magnum.3']).toBe(1);
  });
});
