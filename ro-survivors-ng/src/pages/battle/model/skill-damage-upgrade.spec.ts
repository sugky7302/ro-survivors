import { describe, expect, it } from 'vitest';

import { rollLevelUpChoices } from './progression/picker-system';
import esSkill from '../../../../public/locales/es-es/skill.json';
import { createKeyTranslator } from '@shared/lib/i18n/key-catalog';
import { formatUpgradeHistory } from './progression/upgrade-text';
import { DMG_UPGRADE_BY_RARITY, RARITY_UPGRADE_MULTS } from './battle-constants';
import { ACTIVE_SKILL_SPECS } from '@entities/skill';
import { applySkillUpgrade, createRuntimeSkillSlot, rollSkillUpgrade } from './skills/skill-executor';

const es = createKeyTranslator({ skill: esSkill }, {});

describe('技能傷害升級級距（使用者指定 +10／+20／+30／+45／+60%）', () => {
  it('級距常數依稀有度遞增', () => {
    expect(DMG_UPGRADE_BY_RARITY).toEqual([0.1, 0.2, 0.3, 0.45, 0.6]);
  });

  it('每個稀有度骰出的傷害升級使用對應級距', () => {
    const id = Object.keys(ACTIVE_SKILL_SPECS).find((key) => {
      const aspects = ACTIVE_SKILL_SPECS[key]!.aspects;
      return aspects.length === 1 && aspects[0] === 'dmg';
    }) ?? 'firebolt';
    for (let rarity = 0; rarity < DMG_UPGRADE_BY_RARITY.length; rarity++) {
      const slot = createRuntimeSkillSlot(id, false);
      const up = rollSkillUpgrade(slot, rarity, () => 0);
      if (up?.aspect !== 'dmg') continue;
      expect(up.amount).toBeCloseTo(DMG_UPGRADE_BY_RARITY[rarity]!, 6);
    }
  });

  it('只要骰到傷害維度，金額就落在五個級距之一', () => {
    const slot = createRuntimeSkillSlot('firebolt', false);
    let seen = 0;
    for (let i = 0; i < 40; i++) {
      const rarity = i % 5;
      const up = rollSkillUpgrade(slot, rarity, () => (i % 8) / 8);
      if (up?.aspect !== 'dmg') continue;
      seen++;
      expect(up.amount).toBeCloseTo(DMG_UPGRADE_BY_RARITY[rarity]!, 6);
    }
    expect(seen).toBeGreaterThan(0);
  });
});

it('每個可擲屬性都以整數固定值或百分點套用與顯示', () => {
  const covered = new Set<string>();
  for (const spec of Object.values(ACTIVE_SKILL_SPECS)) {
    for (const rarity of RARITY_UPGRADE_MULTS.keys()) {
      const rolls = Math.max(2, spec.aspects.length);
      for (let index = 0; index < rolls; index++) {
        const slot = createRuntimeSkillSlot(spec.id, false);
        const upgrade = rollSkillUpgrade(slot, rarity, () => (index + 0.5) / rolls);
        if (!upgrade) continue;
        const { amount, aspect } = upgrade;
        const scale = aspect === 'count' || aspect === 'targets' ? 1 : 100;
        const shownPoints = Number(formatUpgradeHistory(upgrade, 'projSpeed', 'proyectil', es).match(/\d+/)?.[0]);
        covered.add(aspect);
        expect(amount).toBe(Math.round(amount * scale) / scale);
        expect(amount).toBeGreaterThan(0);
        applySkillUpgrade(slot, upgrade);
        expect(slot.mods[aspect]).toBe(shownPoints / scale);
      }
    }
  }
  expect([...covered].sort()).toEqual(['area', 'cd', 'count', 'dmg', 'duration', 'pierce', 'reach', 'speed', 'targets']);
});

it('投射物速度 18.75% 取 19%，冷卻加速 7.5 取 8', () => {
  const cases = [
    { aspect: 'speed', amount: 0.19, text: '+19% de velocidad de proyectil' },
    { aspect: 'cd', amount: 0.08, text: '+8 de Celeridad' },
  ];
  for (const { aspect, amount, text } of cases) {
    const spec = Object.values(ACTIVE_SKILL_SPECS).find((entry) => entry.aspects.some((value) => value === aspect))!;
    const up = spec.aspects.map((_, index) => rollSkillUpgrade(
      createRuntimeSkillSlot(spec.id, false), 1, () => (index + 0.5) / spec.aspects.length,
    )).find((entry) => entry?.aspect === aspect);
    expect(up?.amount).toBe(amount);
    expect(formatUpgradeHistory(up!, 'projSpeed', 'proyectil', es)).toBe(text);
  }
});


it.each(['firebolt', 'coldbolt', 'lightning'])('%s 的升級選單可擲出五階傷害卡', (id) => {
  const slot = createRuntimeSkillSlot(id, false);
  for (const [rarity, random] of [0.02, 0.65, 0.86, 0.952, 0.999].entries()) {
    const rolls = [random, 0];
    const [choice] = rollLevelUpChoices({
      jobId: 'mage', maxSkills: 1, learnedTalentSkills: [], hasShield: false,
      slots: [id], activeSkills: [slot], passiveRanks: {}, discovery: 0,
      easyMode: false, banishedIds: new Set(), focusedIds: new Set(),
      rng: () => rolls.shift() ?? 0,
    });
    expect(choice).toMatchObject({
      kind: 'upgrade_skill', targetId: id, rarity, aspect: 'dmg',
      amount: DMG_UPGRADE_BY_RARITY[rarity],
      lines: [{ part: { aspect: 'dmg', amount: DMG_UPGRADE_BY_RARITY[rarity] } }],
    });
  }
});
