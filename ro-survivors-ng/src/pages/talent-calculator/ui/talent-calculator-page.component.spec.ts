import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { describe, expect, it } from 'vitest';

import { TranslateService } from '@shared/lib/i18n';
import { getJobTalents } from '@entities/talent';
import { TalentCalculatorPageComponent } from '../index';

describe('TalentCalculatorPageComponent', () => {
  it('渲染全部 23 個職業切換鈕並支援 50 點模擬、二轉自動鎖定與重置', () => {
    TestBed.configureTestingModule({
      providers: [provideRouter([])],
    });
    const fixture = TestBed.createComponent(TalentCalculatorPageComponent);
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    const jobButtons = el.querySelectorAll('[data-job]');
    expect(jobButtons.length).toBe(23);

    // 切換至二轉騎士並投資分支 0
    const comp = fixture.componentInstance;
    comp.selectJob('knight');
    fixture.detectChanges();
    expect(comp.store.selectedJobId()).toBe('knight');
    expect(comp.isSecond()).toBe(true);

    const b0Node = getJobTalents('knight').find((n) => n.branch === 0 && n.row === 0 && !n.req)!;
    const b1Node = getJobTalents('knight').find((n) => n.branch === 1 && n.row === 0 && !n.req)!;

    expect(comp.store.allocate(b0Node.id)).toBe(true);
    expect(comp.store.spentPoints()).toBe(1);
    expect(comp.store.lockedSpec()).toBe(0);
    // 已鎖定分支 0，分支 1 不可加點
    expect(comp.store.allocate(b1Node.id)).toBe(false);

    // 退點回 0 後自動解除鎖定，可改點分支 1
    expect(comp.store.deallocate(b0Node.id)).toBe(true);
    expect(comp.store.lockedSpec()).toBeUndefined();
    expect(comp.store.allocate(b1Node.id)).toBe(true);
    expect(comp.store.lockedSpec()).toBe(1);

    // 一鍵重置
    comp.store.resetCurrentJob();
    expect(comp.store.spentPoints()).toBe(0);
    expect(comp.store.lockedSpec()).toBeUndefined();
  });
  it('使用原作插值鍵翻譯二轉說明與重點粗體', async () => {
    TestBed.configureTestingModule({ providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(TalentCalculatorPageComponent);
    await TestBed.inject(TranslateService).setLocale('zh-TW');
    fixture.componentInstance.selectJob('knight');
    fixture.detectChanges();
    const rule = (fixture.nativeElement as HTMLElement).querySelector('.rule');
    expect(rule?.textContent).toContain('轉職');
    expect(rule?.querySelector('b')?.textContent).toBe('只選一個');
    expect(rule?.textContent).not.toContain('{base}');
  });

});
