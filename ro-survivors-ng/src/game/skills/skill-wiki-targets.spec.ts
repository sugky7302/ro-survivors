import { expect, it } from 'vitest';

import { SKILL_WIKI_TARGET_INFO } from './skill-wiki-meta.catalog';

import {
  createRuntimeSkillSlot,
  getActiveSkillSpec,
  getSkillAspectRemaining,
  getSkillCountUnit,
} from './skill-executor';

// 第 166 批原作百科各職業分頁的目標說明，取自 qa/wiki-audit.mjs --skill-targets。
const originalTargets = [
  {
    targets: { n: 1, grows: false, cardMax: 0 },
    ids: [
      'asura_strike', 'back_stab', 'chain_combo', 'charge_attack', 'holy_cross',
      'intimidate', 'mammonite', 'pierce', 'shadowstep', 'sonic_blow',
    ],
  },
  {
    targets: { n: 1, grows: true, cardMax: 0 },
    ids: ['blitz_beat'],
  },
  {
    targets: { n: 1, grows: true, cardMax: 1 },
    ids: ['throw_stone'],
  },
  {
    targets: { n: 1, grows: true, cardMax: 2 },
    ids: ['frost_diver'],
  },
  {
    targets: { n: 1, grows: true, cardMax: 3 },
    ids: ['arcane_shot'],
  },
  {
    targets: { n: 1, grows: true, cardMax: 4 },
    ids: [
      'acid_terror', 'arrow_vulcan', 'bash', 'beast_strafing', 'cart_revolution',
      'combo_finish', 'double_strafe', 'earth_spike', 'envenom', 'finger_offensive',
      'fire_arrow', 'firebolt', 'holy_light', 'holy_smite', 'jupitel_thunder',
      'lightning', 'napalm', 'poison_bomb', 'soul_strike', 'steal_coin',
      'venom_knife',
    ],
  },
  {
    targets: { n: 2, grows: true, cardMax: 0 },
    ids: ['divest_weapon'],
  },
  {
    targets: { n: 2, grows: true, cardMax: 4 },
    ids: ['coldbolt'],
  },
  {
    targets: { n: 3, grows: true, cardMax: 0 },
    ids: ['detecting'],
  },
].flatMap(({ ids, targets }) => ids.map((id) => ({ id, targets })));

it.each(originalTargets)('$id 的百科目標說明與原作一致', ({ id, targets }) => {
  expect(SKILL_WIKI_TARGET_INFO[id]).toEqual(targets);
});

it.each(originalTargets)('$id 的戰鬥升級卡目標數上限與原作一致', ({ id, targets }) => {
  const spec = getActiveSkillSpec(id);
  if (!spec) throw new Error(`找不到 ${id} 的主動技能規格`);
  const slot = createRuntimeSkillSlot(id, false);

  // 原作 J9 優先採用 targets，其次採用以目標為單位的 count。
  let battleCardMax = 0;
  if (spec.aspects.includes('targets')) {
    battleCardMax = getSkillAspectRemaining(slot, spec, 'targets');
  } else if (getSkillCountUnit(id) === 'objetivo' && spec.aspects.includes('count')) {
    battleCardMax = getSkillAspectRemaining(slot, spec, 'count');
  }

  expect(battleCardMax).toBe(targets.cardMax);
});
