import { describe, expect, it } from 'vitest';
import enSkill from '../../../../../public/locales/en-us/skill.json';
import jaSkill from '../../../../../public/locales/ja-jp/skill.json';
import ptSkill from '../../../../../public/locales/pt-br/skill.json';
import zhSkill from '../../../../../public/locales/zh-tw/skill.json';
import esSkill from '../../../../../public/locales/es-es/skill.json';
import { createKeyTranslator } from '@shared/lib/i18n/key-catalog';
import type { BattleSkillUpgradeEntry } from '@widgets/battle-arena';
import { formatSkillTooltipUpgrades, formatUpgradeHistory, mergeUpgradeHistory } from './upgrade-text';

describe('強化歷程格式', () => {
  const es = createKeyTranslator({ skill: esSkill }, {});
  const zh = createKeyTranslator({ skill: zhSkill }, {});

  it('數值使用整數百分點或依技能計數單位顯示', () => {
    expect(formatUpgradeHistory({ aspect: 'dmg', amount: 0.155 }, 'projSpeed', 'proyectil', es))
      .toBe('+16% de daño');
    expect(formatUpgradeHistory({ aspect: 'dmg', amount: 0.155 }, 'projSpeed', 'proyectil', zh))
      .toBe('+16% 傷害');
    expect(formatUpgradeHistory({ aspect: 'count', amount: 2 }, 'projSpeed', 'objetivo', es))
      .toBe('+2 objetivos');
  });

  it('不同的文字效果參數不合併，普通數值仍依屬性累加', () => {
    const rows = mergeUpgradeHistory([
      { aspect: 'count', amount: 1 }, { aspect: 'count', amount: 2 },
      { aspect: 'effect', amount: 0, effect: 'skill.picker.strongerEffect', effectArgs: { 0: 2 } },
      { aspect: 'effect', amount: 0, effect: 'skill.picker.strongerEffect', effectArgs: { 0: 3 } },
    ]);
    expect(rows.map((row) => row.amount)).toEqual([3, 0, 0]);
  });
  it('固定依維度排序並合併重複項目，傷害只採用局內卡片加總', () => {
    const history: BattleSkillUpgradeEntry[] = [
      { aspect: 'area', amount: 0.12, rarity: 0 },
      { aspect: 'count', amount: 1, rarity: 0 },
      { aspect: 'targets', amount: 1, rarity: 0 },
      { aspect: 'dmg', amount: 0.2, rarity: 1 },
      { aspect: 'cd', amount: 0.075, rarity: 1 },
      { aspect: 'count', amount: 1, rarity: 0 },
      { aspect: 'dmg', amount: 0.45, rarity: 3 },
    ];
    const expected = ['+75% 傷害', '+8 冷卻縮減', '+1 目標', '+2 投射物', '+12% 範圍'];
    expect(formatSkillTooltipUpgrades(history, 0.75, 'projSpeed', 'proyectil', zh)).toEqual(expected);
    expect(formatSkillTooltipUpgrades([...history].reverse(), 0.75, 'projSpeed', 'proyectil', zh)).toEqual(expected);
  });

  it('沒有傷害卡時省略傷害項目，仍顯示其餘強化', () => {
    const history: BattleSkillUpgradeEntry[] = [{ aspect: 'targets', amount: 1, rarity: 0 }];
    expect(formatSkillTooltipUpgrades(history, 0, 'projSpeed', 'proyectil', zh)).toEqual(['+1 目標']);
    expect(formatSkillTooltipUpgrades([], 0, 'projSpeed', 'proyectil', zh)).toEqual([]);
  });

  it.each([
    ['繁中', zhSkill, '+75% 傷害'],
    ['英文', enSkill, '+75% damage'],
    ['西班牙文', esSkill, '+75% de daño'],
    ['巴西葡萄牙文', ptSkill, '+75% de dano'],
    ['日文', jaSkill, '+75% ダメージ'],
  ])('%s 用數值在前的格式顯示舊續玩的局內傷害卡加總', (_locale, skill, expected) => {
    const translate = createKeyTranslator({ skill }, {});
    expect(formatSkillTooltipUpgrades([], 0.75, 'projSpeed', 'proyectil', translate)).toEqual([expected]);
  });
});
