import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { describe, expect, it } from 'vitest';
import { CreditsPage } from './credits.page';

describe('CreditsPage（獨立製作名單頁）', () => {
  it('可直接存取製作名單、套用語系參數並提供返回首頁與法律頁連結', async () => {
    await TestBed.configureTestingModule({
      imports: [CreditsPage],
      providers: [
        provideRouter([]),
        {
          provide: ActivatedRoute,
          useValue: { queryParamMap: of(convertToParamMap({ lang: 'en' })) },
        },
      ],
    }).compileComponents();

    const fixture = TestBed.createComponent(CreditsPage);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    expect(host.querySelector('app-legal-notice')).toBeTruthy();
    expect(host.textContent).toContain('Gravity');
    expect(host.querySelector('a[href="/legal"]')).toBeTruthy();
    expect(host.querySelector('a[href="/"]')).toBeTruthy();
    fixture.destroy();
  });
});
