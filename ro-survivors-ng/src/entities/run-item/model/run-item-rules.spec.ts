import { describe, expect, it } from 'vitest';
import { getRunItem, isBlessing, isElixir, isPotion, runItemsBySlot } from './run-item-rules';

describe('run-item-rules', () => {
  it('收錄 32 種局內道具', () => {
    expect(runItemsBySlot('potion')).toHaveLength(12);
    expect(runItemsBySlot('elixir')).toHaveLength(10);
    expect(runItemsBySlot('blessing')).toHaveLength(10);
  });

  it('getRunItem 依 id 查詢', () => {
    expect(getRunItem('p_dmg')?.slot).toBe('potion');
    expect(getRunItem('e_dmg')?.slot).toBe('elixir');
    expect(getRunItem('b_dmg')?.slot).toBe('blessing');
  });

  it('isPotion/isElixir/isBlessing 判別欄位', () => {
    expect(isPotion('p_area')).toBe(true);
    expect(isElixir('e_area')).toBe(true);
    expect(isBlessing('b_area')).toBe(true);
    expect(isPotion('b_area')).toBe(false);
  });

  it('b_cd 與 p_cd 有成長曲線', () => {
    expect(getRunItem('b_cd')?.curve).toBe('haste');
    expect(getRunItem('p_cd')?.curve).toBe('haste');
  });
});
