import { affixTierBands } from '@game/items';
import { describe, expect, it } from 'vitest';
import { localeFixtureTranslator, useLocaleFixtures } from '@web/adapters/locale/testing';
import { affixShardLabel, describeFieldReward } from './field-reward-info';

useLocaleFixtures();
const t = localeFixtureTranslator('zh-TW');

describe('遠征掉落說明', () => {
  it('材料顯示名稱與精煉用途，不再是編號', () => {
    const info = describeFieldReward('materials', '984', t);
    expect(info.title).toBe('神之金屬');
    expect(info.details.join('')).toContain('精煉武器');
    expect(info.title).not.toContain('984');
  });

  it('升階石說明升階前後的基底階級', () => {
    const info = describeFieldReward('baseStones', '3', t);
    expect(info.title).toBe('升階石 T3');
    expect(info.details[0]).toContain('T2');
  });

  it('詞綴碎片依種類命名，並說明鐵匠用途', () => {
    expect(affixShardLabel('str', t)).toBe('STR');
    expect(affixShardLabel('damage_fire', t)).toContain('火');
    const info = describeFieldReward('affixShards', 'cd', t);
    expect(info.title).toContain('碎片');
    expect(info.details[0]).toContain('鐵匠');
  });

  it('技能等級碎片註明詞綴已停用', () => {
    expect(describeFieldReward('affixShards', 'skillLevel.firebolt', t).details[0]).toContain('停用');
  });
});

describe('詞綴碎片的實際用途', () => {
  it.each([
    ['str', '近戰物理攻擊'], ['dex', '遠程物理攻擊'], ['int', '魔法防禦'],
    ['agi', '普攻速度'], ['vit', '最大 HP'], ['luk', '暴擊率'],
  ])('%s 只在鑄造及穿戴後提供 T1 素質', (id, effect) => {
    const info = describeFieldReward('affixShards', id, t);
    const [low, high] = affixTierBands(id)![0]!;
    expect(info.details[0]).toContain('FP');
    expect(info.details[1]).toContain('鑄造 T1 詞綴並穿戴後');
    expect(info.details[1]).toContain(`${id.toUpperCase()} +${low}～${high}`);
    expect(info.details[1]).toContain(effect);
  });

  it('護甲保留小數，抗性依精度換算百分點，未知碎片沒有虛構區間', () => {
    expect(describeFieldReward('affixShards', 'armor', t).details[1]).toContain('+0.6～0.7');
    expect(describeFieldReward('affixShards', 'resist_fire', t).details[1]).toContain('+1～1.2%');
    expect(describeFieldReward('affixShards', 'damage_fire', t).details[1]).toContain('+6～7%');
    expect(describeFieldReward('affixShards', 'notListed', t).details.join('')).not.toContain('T1');
  });

  it.each(['zh-TW', 'en', 'ja', 'pt-BR', 'es'] as const)('%s 材料房的三種碎片都有本地化的用途和數值', locale => {
    const translate = localeFixtureTranslator(locale);
    for (const id of ['str', 'dex', 'int']) {
      const info = describeFieldReward('affixShards', id, translate);
      expect(info.details[1]).toContain('T1');
      expect(info.details[1]).toContain(id.toUpperCase());
      expect(info.details[1]).toMatch(/1[～–]2/u);
      expect(info.details.join('')).not.toMatch(/stage\.lootInfo|\{[\w]+\}/u);
      if (locale !== 'zh-TW') expect(info.details.join('')).not.toContain('詞綴');
    }
  });
});
