import { TranslateService } from '@web/adapters/locale';
import { SkillTooltipDirective } from './skill-tooltip.directive';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

useLocaleFixtures();

/** 提供兩個技能錨點及可變數值，驗證提示切換和更新。 */
@Component({
  imports: [SkillTooltipDirective],
  template: `
    <button [roSkillTooltip]="{ id: 'bash', rows: rows() }">狂擊</button>
    <button roSkillTooltip="firebolt">火箭術</button>
  `,
})
class FixtureComponent {
  readonly rows = signal([{ label: 'Enfriamiento', value: '2 s' }]);
}

describe('技能提示入口', () => {
  it('顯示技能內容、更新戰鬥數值，切換和 Escape 時只保留當前提示', async () => {
    await TestBed.inject(TranslateService).setLocale('es');
    await TestBed.inject(TranslateService).preloadDomains(['skill']);
    const fixture = TestBed.createComponent(FixtureComponent);
    fixture.detectChanges();
    const [bash, fire] = fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>;
    bash.dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    await fixture.whenStable();

    const tooltip = () => document.querySelector('[role="tooltip"]');
    expect(tooltip()?.textContent).toContain('2 s');
    expect(tooltip()?.textContent).toContain('Golpe potente');
    expect(bash.getAttribute('aria-describedby')).toBe(tooltip()?.id);

    fixture.componentInstance.rows.set([{ label: 'Enfriamiento', value: '1 s' }]);
    fixture.detectChanges();
    await fixture.whenStable();
    expect(tooltip()?.textContent).toContain('1 s');

    fire.dispatchEvent(new Event('pointerenter'));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.querySelectorAll('[role="tooltip"]')).toHaveLength(1);
    expect(bash.hasAttribute('aria-describedby')).toBe(false);
    expect(fire.getAttribute('aria-describedby')).toBe(tooltip()?.id);
    expect([...tooltip()!.querySelectorAll('dd')].map((row) => row.textContent?.trim())).toEqual(['1', '1']);

    fire.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true, cancelable: true }));
    expect(tooltip()).toBeNull();
    expect(fire.hasAttribute('aria-describedby')).toBe(false);
  });

  it('C9 戰鬥結束事件關閉所有技能提示', async () => {
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    await TestBed.inject(TranslateService).preloadDomains(['skill']);
    const fixture = TestBed.createComponent(FixtureComponent);
    fixture.detectChanges();
    const [bash] = fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>;
    bash.dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.querySelector('[role="tooltip"]')).toBeTruthy();

    window.dispatchEvent(new Event('ro-close-tooltips'));
    expect(document.querySelector('[role="tooltip"]')).toBeNull();
  });
});
