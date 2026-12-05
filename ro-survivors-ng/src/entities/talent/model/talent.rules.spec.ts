import { describe, expect, it } from 'vitest';

import {
  SPEC_RESET_KAFRA_COST,
  TALENT_BRANCHES_BY_JOB,
  TALENT_CATALOG,
  TALENT_JOB_META,
  TALENT_POINTS_PER_ROW,
  allocateTalent,
  canAllocateTalent,
  canDeallocateTalent,
  deallocateTalent,
  getConflictingPath,
  getJobBranches,
  getJobLineage,
  getJobTalents,
  getRemainingTalentPoints,
  getTalentById,
  getTalentDescription,
  getTalentPointsBudget,
  getTalentTreeColumns,
  hasInvalidJobOrOverBudget,
  isAllocationTreeValid,
  resetJobTalents,
  resetSpecialization,
  sanitizeTalentAllocations,
} from '../index';

describe('entities/talent 靜態資料完整性', () => {
  it('涵蓋全部 23 職業、每職 3 條分支與 1,494 個天賦節點', () => {
    expect(Object.keys(TALENT_JOB_META)).toHaveLength(23);
    expect(Object.keys(TALENT_BRANCHES_BY_JOB)).toHaveLength(23);
    expect(Object.keys(TALENT_CATALOG)).toHaveLength(1494);
    for (const jobId of Object.keys(TALENT_JOB_META)) {
      expect(getJobBranches(jobId)).toHaveLength(3);
      expect(getJobTalents(jobId).length).toBeGreaterThan(0);
      expect(getTalentTreeColumns(jobId)).toBeGreaterThanOrEqual(4);
    }
  });

  it('所有前置參考 req / req2 皆指向存在的天賦節點', () => {
    for (const node of Object.values(TALENT_CATALOG)) {
      if (node.req) expect(TALENT_CATALOG[node.req]).toBeDefined();
      if (node.req2) expect(TALENT_CATALOG[node.req2]).toBeDefined();
    }
  });
});

describe('entities/talent 血統點數預算與基本加退點規則', () => {
  it('一轉與二轉血統的預算計算正確', () => {
    expect(getJobLineage('knight')).toEqual(['swordsman', 'knight']);
    expect(getTalentPointsBudget('swordsman', 12)).toBe(12);
    // 二轉時，前置一轉樹擁有 50 點滿額上限，二轉自身樹等於當前 jobLevel
    expect(getTalentPointsBudget('knight', 15, 'swordsman')).toBe(50);
    expect(getTalentPointsBudget('knight', 15, 'knight')).toBe(15);
    expect(getTalentPointsBudget('knight', 15, 'mage')).toBe(0);
  });

  it('遵守每層 5 點門檻（JT = 5）與退點後剩餘樹結構合法性', () => {
    const row1 = Object.values(TALENT_CATALOG).find(
      (n) => TALENT_JOB_META[n.job]?.rank === 1 && n.row === 1 && !n.req && !n.req2,
    )!;
    expect(row1).toBeDefined();
    const row0 = getJobTalents(row1.job).filter(
      (n) => n.branch === row1.branch && n.row === 0 && !n.req,
    );
    expect(row0.length).toBeGreaterThanOrEqual(2);

    // 未投滿 5 點前不可點 row 1
    let alloc: Record<string, number> = {};
    expect(canAllocateTalent(row1, row1.job, 20, alloc)).toBe(false);

    // 在 row 0 投入 5 點後即可點 row 1
    let invested = 0;
    for (const n of row0) {
      for (let i = 0; i < n.maxRank && invested < TALENT_POINTS_PER_ROW; i++) {
        const res = allocateTalent(n.id, row1.job, 20, alloc);
        expect(res.changed).toBe(true);
        alloc = res.talents;
        invested++;
      }
    }
    expect(invested).toBe(5);
    expect(canAllocateTalent(row1, row1.job, 20, alloc)).toBe(true);

    const addRow1 = allocateTalent(row1.id, row1.job, 20, alloc);
    expect(addRow1.changed).toBe(true);
    alloc = addRow1.talents;
    expect(isAllocationTreeValid(alloc)).toBe(true);

    // 此時不可退掉 row 0 的任何點（會導致 row 1 失去 5 點前置門檻）
    const investedRow0Node = row0.find((n) => (alloc[n.id] ?? 0) > 0)!;
    expect(canDeallocateTalent(investedRow0Node, alloc)).toBe(false);

    // 先退掉 row 1 後，即可退掉 row 0
    const rmRow1 = deallocateTalent(row1.id, alloc);
    expect(rmRow1.changed).toBe(true);
    expect(canDeallocateTalent(investedRow0Node, rmRow1.talents)).toBe(true);
  });

  it('驗證二轉單分支專精鎖定與專精重置（200 卡普拉）', () => {
    const knightB0 = getJobTalents('knight').find((n) => n.branch === 0 && n.row === 0 && !n.req)!;
    const knightB1 = getJobTalents('knight').find((n) => n.branch === 1 && n.row === 0 && !n.req)!;

    // 首次點二轉分支 0 會自動鎖定 spec = 0
    const res = allocateTalent(knightB0.id, 'knight', 10, {}, undefined);
    expect(res.changed).toBe(true);
    expect(res.spec).toBe(0);
    expect(getRemainingTalentPoints('knight', 10, res.talents, 'knight')).toBe(9);

    // 鎖定 spec = 0 後不可再點分支 1
    expect(canAllocateTalent(knightB1, 'knight', 10, res.talents, res.spec)).toBe(false);

    // 卡普拉不足時不可重置專精
    const failReset = resetSpecialization(res.talents, 'knight', SPEC_RESET_KAFRA_COST - 1, res.spec);
    expect(failReset.ok).toBe(false);
    expect(failReset.reason).toBe('insufficient_kafra');

    // 卡普拉足夠時扣除 200 並清空二轉配點與 spec
    const okReset = resetSpecialization(res.talents, 'knight', 350, res.spec);
    expect(okReset.ok).toBe(true);
    expect(okReset.kafraRemaining).toBe(150);
    expect(okReset.spec).toBeUndefined();
    expect(okReset.talents).toEqual({});
  });

  it('驗證互斥路線衝突檢測（path 前綴相同不同後綴）', () => {
    const pathNodes = getJobTalents('knight').filter((n) => !!n.path);
    const nodeA = pathNodes.find((n) => n.path?.endsWith('.a'))!;
    const prefix = nodeA.path!.slice(0, nodeA.path!.lastIndexOf('.'));
    const nodeB = pathNodes.find(
      (n) => n.branch === nodeA.branch && n.path?.startsWith(`${prefix}.`) && n.path !== nodeA.path,
    )!;
    expect(getConflictingPath(nodeB, { [nodeA.id]: 1 })).toBe(nodeA.path);
    expect(getConflictingPath(nodeB, {})).toBeNull();
  });

  it('sanitizeTalentAllocations 過濾不合法點數、hasInvalidJobOrOverBudget 偵測跨職與超點', () => {
    const swRow0 = getJobTalents('swordsman').find((n) => n.row === 0 && !n.req)!;
    const swRow2 = getJobTalents('swordsman').find((n) => n.row === 2)!;
    const mageRow0 = getJobTalents('mage').find((n) => n.row === 0 && !n.req)!;

    const clean = sanitizeTalentAllocations(
      [
        [swRow2.id, 3], // 缺少前置門檻 -> 應被丟棄
        [swRow0.id, 99], // 應夾限至 maxRank
        [mageRow0.id, 1], // 跨職 -> 應被丟棄
      ],
      'swordsman',
      20,
    );
    expect(clean[swRow0.id]).toBe(swRow0.maxRank);
    expect(clean[swRow2.id]).toBeUndefined();
    expect(clean[mageRow0.id]).toBeUndefined();

    expect(hasInvalidJobOrOverBudget('swordsman', 1, { [swRow0.id]: 2 })).toBe(true);
    expect(hasInvalidJobOrOverBudget('swordsman', 10, { [mageRow0.id]: 1 })).toBe(true);
    expect(hasInvalidJobOrOverBudget('swordsman', 10, clean)).toBe(false);

    // resetJobTalents 僅清指定職業，保留前置職業
    const mixed = { [swRow0.id]: 1, 'knight.0.dummy': 0 };
    expect(resetJobTalents(mixed, 'swordsman')).toEqual({});
    expect(getTalentDescription(getTalentById(swRow0.id)!, 1).length).toBeGreaterThan(0);
  });
});
