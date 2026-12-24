import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { GearInstance } from '@game/inventory';
import { equipmentNameKey } from '@game/equipment';
import { getRarityByIndex } from '@web/shared/rarity';
import { localeFixtureTranslator } from '@web/adapters/locale/testing';
import { RoTooltipContentComponent } from '@web/ui/controls';
import { buildGearTooltip, computeGearInstanceScore } from './gear-tooltip';

const gear: GearInstance = {
  uid: 'tooltip', itemId: 1104, quality: 2, tier: 1, refine: 0, cards: [4001, null],
  affixes: [{ stat: 'vit', value: 2 }],
};

describe('共用裝備提示', () => {
  it.each([
    ['zh-TW', '受裝備等級限制'],
    ['en', 'Limited by equipment level'],
    ['es', 'Limitado por el nivel del equipo'],
    ['pt-BR', 'Limitado pelo nível do equipamento'],
    ['ja', '装備レベルによる制限'],
  ] as const)('使用 %s 顯示一份完整裝備詳情', (locale, limitLabel) => {
    const i18n = localeFixtureTranslator(locale);
    const relic = {
      ...gear, quality: 5, affixes: [{ stat: 'vit', value: 11, tier: 3 }], gearEffects: ['vigil', 'frost_coffin'],
    };
    const content = buildGearTooltip(relic, 'mage', null, i18n, locale);
    const fixture = TestBed.createComponent(RoTooltipContentComponent);
    fixture.componentRef.setInput('content', content);
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelector('.tooltip-heading ro-gear-icon')?.getAttribute('data-quality')).toBe('5');
    const name = i18n(equipmentNameKey(1104));
    expect(name).not.toBe(equipmentNameKey(1104));
    expect(root.querySelector('.tooltip-title.quality-name')?.textContent).toContain(name);
    const rarityKey = getRarityByIndex(5).name;
    const partKey = 'equipment.slot.weapon';
    const part = i18n(partKey);
    expect(part).not.toBe(partKey);
    expect(root.querySelector('.tooltip-heading small')?.textContent).toBe(`${i18n(rarityKey)} · ${part}`);
    expect(root.querySelector('.tooltip-note')?.textContent).toBe(limitLabel);
    const effects = [...root.querySelectorAll('.tooltip-descriptions > div')];
    expect(effects).toHaveLength(2);
    expect(effects[0].classList.contains('emphasized')).toBe(false);
    expect(effects[1].classList.contains('emphasized')).toBe(true);
    for (const [index, id] of ['vigil', 'frostCoffin'].entries()) {
      const labelKey = `equipment.equipEffect.${id}.name`;
      const descKey = `equipment.equipEffect.${id}.desc`;
      expect(i18n(labelKey)).not.toBe(labelKey);
      expect(i18n(descKey)).not.toBe(descKey);
      expect(effects[index].querySelector('dt')?.textContent).toBe(i18n(labelKey));
      expect(effects[index].querySelector('dd')?.textContent).toBe(i18n(descKey));
    }
    expect(root.querySelector('.tooltip-lines.plain li')?.textContent).toContain('ATK');
    expect(root.querySelector('.tooltip-lines li:last-child')?.textContent).toMatch(/^◇\s/);
    expect(root.querySelector('[data-shape="card"][data-filled="true"]')?.textContent).toContain(i18n('card.4001.name'));
    const emptyKey = 'equipment.tooltip.emptyCardSlot';
    expect(i18n(emptyKey)).not.toBe(emptyKey);
    expect(root.querySelector('[data-shape="card"][data-filled="false"]')?.textContent).toContain(i18n(emptyKey));
    expect(root.querySelectorAll('.detail-badge')).toHaveLength(1);
    expect(root.querySelector('.tooltip-heading .tooltip-title + .detail-badge')?.textContent).toBe(i18n('equipment.tooltip.gsBadge', {
      score: computeGearInstanceScore(relic, 'mage'),
    }));
  });

  it('無孔長名稱裝備只在名稱右側顯示分數，切換非裝備提示後徽章仍在底部', () => {
    const fixture = TestBed.createComponent(RoTooltipContentComponent);
    const root: HTMLElement = fixture.nativeElement;
    const title = '長名稱裝備'.repeat(12);
    const detailFooter = { rows: [], badge: 'GS 1234' };
    fixture.componentRef.setInput('content', { title, body: { gearItemId: 1104, detailFooter } });
    fixture.detectChanges();
    expect(root.querySelector('.gear-heading .tooltip-title')?.textContent).toBe(title);
    expect(root.querySelector('.tooltip-title + .detail-badge')?.textContent).toBe('GS 1234');
    expect(root.querySelector('.tooltip-footer')).toBeNull();

    fixture.componentRef.setInput('content', { title: '卡片', body: { detailFooter: { rows: [], badge: '×2' } } });
    fixture.detectChanges();
    expect(root.querySelector('.tooltip-heading .detail-badge')).toBeNull();
    expect(root.querySelector('.tooltip-footer .detail-badge')?.textContent).toBe('×2');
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
