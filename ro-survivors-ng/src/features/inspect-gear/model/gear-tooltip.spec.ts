import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { GearInstance } from '@entities/account-stash';
import { equipmentNameKey, getRarityByIndex } from '@entities/item';
import { localeFixtureTranslator } from '@shared/lib/i18n/testing';
import { RoTooltipContentComponent } from '@shared/ui';
import { buildGearTooltip, computeGearInstanceScore } from './gear-tooltip';

const gear: GearInstance = {
  uid: 'tooltip', itemId: 1104, quality: 2, tier: 1, refine: 0, cards: [4001, null],
  affixes: [{ stat: 'vit', value: 2 }],
};

describe('共用裝備提示', () => {
  it.each(['zh-TW', 'en', 'es', 'pt-BR', 'ja'] as const)('使用 %s 顯示一份完整裝備詳情', (locale) => {
    const i18n = localeFixtureTranslator(locale);
    const content = buildGearTooltip(gear, 'mage', null, i18n, locale);
    const fixture = TestBed.createComponent(RoTooltipContentComponent);
    fixture.componentRef.setInput('content', content);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.tooltip-heading ro-gear-icon')?.getAttribute('data-quality')).toBe('2');
    const name = i18n(equipmentNameKey(1104));
    expect(name).not.toBe(equipmentNameKey(1104));
    expect(root.querySelector('.tooltip-title.quality-name')?.textContent).toContain(name);
    const rarityKey = getRarityByIndex(2).name;
    const partKey = 'equipment.slot.weapon';
    const part = i18n(partKey);
    expect(part).not.toBe(partKey);
    expect(root.querySelector('.tooltip-heading small')?.textContent).toBe(`${i18n(rarityKey)} · Tier 1 · ${part}`);
    expect(root.querySelector('.tooltip-lines.plain li')?.textContent).toContain('ATK');
    expect(root.querySelector('.tooltip-lines li:last-child')?.textContent).toMatch(/^◇\s/);
    expect(root.querySelector('[data-shape="card"][data-filled="true"]')?.textContent).toContain(i18n('card.4001.name'));
    const emptyKey = 'equipment.tooltip.emptyCardSlot';
    expect(i18n(emptyKey)).not.toBe(emptyKey);
    expect(root.querySelector('[data-shape="card"][data-filled="false"]')?.textContent).toContain(i18n(emptyKey));
    expect(root.querySelector('.detail-badge')?.textContent).toBe(i18n('equipment.tooltip.gsBadge', {
      score: computeGearInstanceScore(gear, 'mage'),
    }));
  });

  it('舊最高品質以遺物顯示，沒有攻防的裝備省略該列', () => {
    const content = buildGearTooltip({
      ...gear, itemId: 2292, quality: 6, cards: [null, null],
    }, 'mage', null, localeFixtureTranslator('zh-TW'), 'zh-TW');
    expect(content.quality).toBe(5);
    expect(content.body?.subtitle).toContain('遺物');
    expect(content.body?.lines).not.toContain('—');
    expect(content.body?.lines?.every((line) => /^[◆◇]/.test(line))).toBe(true);
  });
});
