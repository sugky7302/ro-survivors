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
