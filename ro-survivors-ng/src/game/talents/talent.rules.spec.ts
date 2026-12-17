import { describe, expect, it } from 'vitest';
import { getJob } from '../jobs';
import { getSkill } from '../skills';
import secondJob from './data/second-job-talents.data.json';
import original from './data/talents.data.json';
import {
  TALENT_BRANCHES_BY_JOB,
  TALENT_CATALOG,
  TALENT_JOB_META,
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
  isPoolTalent,
  isSecondJobTalent,
  meetsRowRequirement,
  resetJobTalents,
  sanitizeTalentAllocations,
  talentCost,
  talentRarity,
  talentDescriptionKey,
  talentRowRequirement
} from './index';

describe('game/talents 靜態資料完整性', () => {
  it('職業階級與血統符合職業目錄，二轉擴充節點不會覆蓋原有節點', () => {
    for (const [id, meta] of Object.entries(TALENT_JOB_META)) {
      const job = getJob(meta.id);
      expect(job?.id).toBe(id);
      expect(job?.rank).toBe(meta.rank);
      expect(job?.base).toBe(meta.base);
    }
    for (const id of Object.keys(secondJob.nodes)) {
      expect(Object.hasOwn(original.nodes, id), id).toBe(false);
      expect(isSecondJobTalent(id), id).toBe(true);
      expect(getJob(TALENT_CATALOG[id]!.job)?.rank).toBe(2);
    }
  });

  it('學習、開局和修飾效果引用已登記的技能', () => {
    const skills = new Set<string>();
    for (const node of Object.values(TALENT_CATALOG)) {
      if (node.learn) skills.add(node.learn);
      if (node.start) skills.add(node.start.skill);
      // 普攻與元素修飾作用於整類攻擊，沒有獨立技能識別碼。
      if (node.mod && !['basic', 'elem:fire', 'elem:water'].includes(node.mod.skill)) {
        skills.add(node.mod.skill);
      }
    }
    for (const id of skills) expect(getSkill(id)?.id, id).toBe(id);
  });

  it('涵蓋全部 23 職業、每職 3 條分支與 1,576 個天賦節點', () => {
    expect(Object.keys(TALENT_JOB_META)).toHaveLength(23);
    expect(Object.keys(TALENT_BRANCHES_BY_JOB)).toHaveLength(23);
    expect(Object.keys(TALENT_CATALOG)).toHaveLength(1576);
    for (const { id: jobId } of Object.values(TALENT_JOB_META)) {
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

describe('game/talents 血統點數預算與基本加退點規則', () => {
  it.each([
    'mage.0.firewall_cd', 'mage.0.eternal_fire', 'mage.2.storm_cd', 'mage.2.napalm_area',
    'mage.2.double_cast', 'mage.2.arcane_power', 'mage.1.winter_skin', 'mage.1.frost_armor',
    'swordsman.2.hard_skin', 'swordsman.0.warrior_reach', 'thief.1.sand_area',
    'archer.0.serrated', 'knight.1.s1b3', 'merchant.0.vend_efficient', 'wizard.1.s2bf',
    'swordsman.1.adrenaline', 'acolyte.0.grace_dmg', 'thief.0.poison', 'archer.1.live_flame',
  ])('純數值卡 %s 不再顯示、扣點或接受解鎖', id => {
    const node = TALENT_CATALOG[id]!;
    expect(getJobTalents(node.job)).not.toContain(node);
    expect(getRemainingTalentPoints(node.job, 1, { [id]: 1 })).toBe(1);
    expect(allocateTalent(id, node.job, 50, {}).changed).toBe(false);
  });

  it.each([
    'mage.0.combustion', 'merchant.1.rush_stun', 'swordsman.1.berserk', 'mage.2.lord_of_storms',
    'advanced_spiral.mastery', 'mage.0.orbit_flames', 'mage.2.echo', 'thief.1.dagger',
  ])('保留技能解鎖、混合加成與特殊機制 %s', id => {
    expect(isPoolTalent(TALENT_CATALOG[id]!)).toBe(true);
  });

  it.each([
    ['mage.1.glaciation', 1], ['mage.0.warmth', 2], ['mage.2.echo', 3], ['mage.1.frozen_bolt', 3],
    ['mage.1.slow', 4], ['mage.0.meteor', 5],
  ] as const)('%s 依稀有度一次扣除 %i 點，退點後恢復全額', (id, cost) => {
    const node = TALENT_CATALOG[id]!;
    expect(talentRarity(node)).toBe(cost - 1);
    expect(talentCost(node)).toBe(cost);
    expect(allocateTalent(id, 'mage', cost - 1, {}).changed).toBe(false);
    const paid = allocateTalent(id, 'mage', cost, {}).talents;
    expect(paid).toEqual({ [id]: cost });
    expect(getRemainingTalentPoints('mage', cost, paid)).toBe(0);
    expect(getRemainingTalentPoints('mage', cost, deallocateTalent(id, paid).talents)).toBe(cost);
    expect(sanitizeTalentAllocations([[id, cost - 1]], 'mage', 50)).toEqual({});
  });

  it('一轉與二轉血統的預算計算正確', () => {
    expect(getJobLineage('knight')).toEqual(['swordsman', 'knight']);
    expect(getTalentPointsBudget('swordsman', 12)).toBe(12);
    // 二轉時，前置一轉樹擁有 50 點滿額上限，二轉自身樹等於當前 jobLevel
    expect(getTalentPointsBudget('knight', 15, 'swordsman')).toBe(50);
    expect(getTalentPointsBudget('knight', 15, 'knight')).toBe(15);
    expect(getTalentPointsBudget('knight', 15, 'mage')).toBe(0);
  });

  it('卡池無列門檻，解鎖只付一次，取消全額退回', () => {
    const id = 'mage.1.glaciation';
    const first = allocateTalent(id, 'mage', 1, {});
    expect(first.talents).toEqual({ [id]: 1 });
    expect(isAllocationTreeValid(first.talents)).toBe(true);
    expect(allocateTalent(id, 'mage', 50, first.talents).changed).toBe(false);
    expect(canDeallocateTalent(TALENT_CATALOG[id], first.talents)).toBe(true);
    expect(deallocateTalent(id, first.talents).talents).toEqual({});
    expect(getRemainingTalentPoints('mage', 1, first.talents)).toBe(0);
    expect(allocateTalent('mage.1.eternal_winter', 'mage', 1, {}).changed).toBe(false);
    expect(allocateTalent('mage.1.eternal_winter', 'mage', 2, {}).talents).toEqual({ 'mage.1.eternal_winter': 2 });
  });

  it('二轉三類共享預算，舊專精不影響配點', () => {
    const knightB0 = getJobTalents('knight').find((n) => n.branch === 0 && n.row === 0 && !n.req)!;
    const knightB1 = getJobTalents('knight').find((n) => n.branch === 1 && n.row === 0 && !n.req)!;
    const first = allocateTalent(knightB0.id, 'knight', 2, {});
    expect(first.spec).toBeUndefined();
    expect(allocateTalent(knightB1.id, 'knight', 2, first.talents, 0).changed).toBe(true);
    expect(allocateTalent(knightB1.id, 'knight', 1, first.talents, 0).changed).toBe(false);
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
        [swRow2.id, 3], // 舊列不再要求前置點數。
        [swRow0.id, 99], // 多餘等級退點。
        [mageRow0.id, 1], // 跨職 -> 應被丟棄
      ],
      'swordsman',
      20,
    );
    expect(clean[swRow0.id]).toBe(1);
    expect(clean[swRow2.id]).toBe(1);
    expect(clean[mageRow0.id]).toBeUndefined();

    expect(hasInvalidJobOrOverBudget('swordsman', 1, { [swRow0.id]: 2 })).toBe(true);
    expect(hasInvalidJobOrOverBudget('swordsman', 10, { [mageRow0.id]: 1 })).toBe(true);
    expect(hasInvalidJobOrOverBudget('swordsman', 10, clean)).toBe(false);

    // resetJobTalents 僅清指定職業，保留前置職業
    const mixed = { [swRow0.id]: 1, 'knight.0.dummy': 0 };
    expect(resetJobTalents(mixed, 'swordsman')).toEqual({});
  });
});

describe('天賦等級說明', () => {
  it('使用資料中的語言 key 並限制等級範圍', () => {
    const node = getTalentById('swordsman.0.sword_mastery')!;
    expect(getTalentDescription(node)).toBe('talent.swordsman0SwordMastery.description.1');
    expect(talentDescriptionKey(node, 0)).toBe(node.descriptionKeys[0]);
    expect(talentDescriptionKey(node, node.maxRank + 1)).toBe(node.descriptionKeys[node.maxRank - 1]);
  });
});

describe('騎乘職業的天賦列需求（上游 6641016，U8）', () => {
  // 原作 `talentRowRequirement`（soul_linker `function gm(` 區段）：
  // 只有 knight 與 crusader 的第 0 分支不同 → 第 2 列 2 點、第 5 列 19 點；其餘 row * 5。
  const ordinary = [0, 5, 10, 15, 20, 25, 30, 35, 40, 45];
  const mounted = [0, 2, 10, 15, 19, 25, 30, 35, 40, 45];

  it('只有騎士與十字軍第 0 分支的第 2、5 列不同', () => {
    const jobs = [
      'novice', 'swordsman', 'knight', 'crusader', 'wizard', 'sage', 'hunter', 'bard',
      'priest', 'monk', 'assassin', 'rogue', 'blacksmith', 'alchemist', 'taekwon',
      'ninja', 'gunslinger', 'star_gladiator', 'soul_linker',
    ] as const;
    for (const job of jobs) {
      for (let branch = 0; branch < 3; branch++) {
        const actual = Array.from({ length: 10 }, (_, row) => talentRowRequirement(job, branch, row));
        const expected = (job === 'knight' || job === 'crusader') && branch === 0 ? mounted : ordinary;
        expect(actual, `${job} 分支 ${branch}`).toEqual(expected);
      }
    }
  });

  it('第 2 列在 2 點時解鎖、只有 1 點時仍鎖住', () => {
    for (const job of ['knight', 'crusader'] as const) {
      const rowOne = getJobTalents(job).find((n) => n.branch === 0 && n.row === 1)!;
      const two = { [`${job}.0.s1`]: 1, [`${job}.0.p0`]: 1 };
      expect(meetsRowRequirement(rowOne, two), `${job} 2 點`).toBe(true);

      const one = { [`${job}.0.p0`]: 1 };
      expect(meetsRowRequirement(rowOne, one), `${job} 1 點`).toBe(false);
      expect(canAllocateTalent(rowOne, job, 50, one)).toBe(true);
    }
  });

  it('第 5 列在 19 點時解鎖，18 點時仍鎖住（任一互斥路線都相同）', () => {
    for (const job of ['knight', 'crusader'] as const) {
      const rowFour = getJobTalents(job).find((n) => n.branch === 0 && n.row === 4)!;
      // 第 0~3 列的前置投資：s1(1) + p0(1) + p1(5) + p2(5) + 路線 s1a1(3)+s1a2(3) = 18，
      // 再加 s2(1) 為 19。
      const base = {
        [`${job}.0.s1`]: 1,
        [`${job}.0.p0`]: 1,
        [`${job}.0.p1`]: 5,
        [`${job}.0.p2`]: 5,
        [`${job}.0.s1a1`]: 3,
        [`${job}.0.s1a2`]: 3,
      };
      expect(Object.values(base).reduce((sum, n) => sum + n, 0)).toBe(18);
      expect(meetsRowRequirement(rowFour, base), `${job} 18 點`).toBe(false);

      const nineteen = { ...base, [`${job}.0.s2`]: 1 };
      expect(Object.values(nineteen).reduce((sum, n) => sum + n, 0)).toBe(19);
      expect(meetsRowRequirement(rowFour, nineteen), `${job} 19 點`).toBe(true);
      const rowFourSkill = TALENT_CATALOG[`${job}.0.s2a1`]!;
      expect(meetsRowRequirement(rowFourSkill, nineteen)).toBe(true);
    }
  });

  it('同列、後列與其他分支的點數不能充抵騎乘分支的需求', () => {
    const job = 'knight';
    const rowFour = getJobTalents(job).find((n) => n.branch === 0 && n.row === 4)!;
    const points = {
      [`${job}.0.p0`]: 1,
      [`${job}.0.p1`]: 5,
      [`${job}.0.p2`]: 5,
      [`${job}.0.s1a1`]: 3,
      [`${job}.0.s1a2`]: 3,
      // 同列（第 5 列）與其他分支的點數不算前置投資。
      [`${job}.0.p3`]: 2,
      [`${job}.1.p0`]: 5,
    };
    expect(meetsRowRequirement(rowFour, points)).toBe(false);
  });

  it('非騎乘分支仍維持每列 5 點門檻', () => {
    const knightBranch1 = Object.values(TALENT_CATALOG).filter(n => n.job === 'knight' && n.branch === 1);
    const rowTwo = knightBranch1.find((n) => n.row === 2)!;
    const five = Object.fromEntries(
      knightBranch1.filter((n) => n.row < 2).map((n) => [n.id, Math.min(n.maxRank, 5)]),
    );
    expect(Object.values(five).reduce((sum, n) => sum + n, 0)).toBeGreaterThanOrEqual(10);
    expect(meetsRowRequirement(rowTwo, five)).toBe(true);
    const fourPoints = { [Object.keys(five)[0]!]: 4 };
    expect(meetsRowRequirement(getJobTalents('knight').find((n) => n.branch === 1 && n.row === 1)!, fourPoints)).toBe(false);
  });
});
