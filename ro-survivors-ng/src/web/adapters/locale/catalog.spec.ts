import { describe, expect, it, vi } from 'vitest';
import { createKeyTranslator, readTranslation } from './key-catalog';
import { formatTranslation } from './catalog';

describe('語系目錄', () => {
  it('只讀取目錄的字串葉節點，依目前語系與繁中順序插值', () => {
    const fallback = { battle: { skills: { count: '共 {n} 發' }, title: '戰鬥' } };
    const current = { battle: { title: 'Battle', skills: { count: '' } } };
    expect(readTranslation(current, 'battle.skills')).toBeUndefined();
    expect(readTranslation(current, 'battle.toString')).toBeUndefined();
    const translate = createKeyTranslator(current, fallback);
    expect(translate('battle.title')).toBe('Battle');
    expect(translate('battle.skills.count', { n: 3 })).toBe('共 3 發');
  });

  it('原文不進行翻譯。缺字及無效 key 各回報一次', () => {
    const warn = vi.fn();
    const translate = createKeyTranslator({}, {}, warn);
    expect(translate('Opciones')).toBe('Opciones');
    expect(translate('Opciones')).toBe('Opciones');
    expect(translate('settings.missing')).toBe('settings.missing');
    expect(warn.mock.calls).toEqual([['Opciones'], ['settings.missing']]);
  });

  it('只替換自身的參數，保留未提供的佔位符', () => {
    expect(formatTranslation('{名稱} {0} {餘額}', { 名稱: 'Marina', 0: 3 })).toBe('Marina 3 {餘額}');
    expect(createKeyTranslator({ battle: { damage: '+{0}% {label}' } }, {}, undefined, true)(
      'battle.damage', { 0: 2.5, label: 'HP.0' },
    )).toBe('+2,5% HP.0');
  });
});
