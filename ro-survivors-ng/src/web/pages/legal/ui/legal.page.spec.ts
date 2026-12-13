import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { LegalPage } from './legal.page';

describe('LegalPage（獨立法律頁）', () => {
  it('可直接開啟並依 lang 查詢參數顯示單機儲存說明與製作名單連結', async () => {
    await TestBed.configureTestingModule({
      imports: [LegalPage],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: of(convertToParamMap({ lang: 'zh-TW' })) },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(LegalPage);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-legal-notice')).toBeTruthy();
    expect(host.textContent).toContain('Gravity Co., Ltd.');
    expect(host.querySelector('a[href="/credits"]')).toBeTruthy();
    expect(host.querySelector('a[href="/"]')).toBeTruthy();
    fixture.destroy();
  });
});
