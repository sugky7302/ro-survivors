import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { describe, expect, it } from 'vitest';
import { AssetManifestService, type AssetManifest } from '@web/adapters/assets';
import { RoGearIconComponent } from './gear-icon.component';

const manifest = {
  items: { 1104: { icon: 'items/falchion.png' } },
} as unknown as AssetManifest;

/** 建立使用測試素材目錄的裝備圖示。 */
function renderIcon() {
  TestBed.configureTestingModule({
    providers: [{
      provide: AssetManifestService,
      useValue: {
        manifest: signal(manifest),
        base: signal('/test-assets/'),
        resolveUrl: (path: string) => `/test-assets/${path}`,
      },
    }],
  });
  const fixture = TestBed.createComponent(RoGearIconComponent);
  fixture.componentRef.setInput('itemId', 1104);
  fixture.detectChanges();
  return fixture;
}

describe('共用裝備圖示', () => {
  it('將八階品質與三種尺寸保留在框上，供共用色票和尺寸規則選取', () => {
    const fixture = renderIcon();
    const icon: HTMLElement = fixture.nativeElement;
    expect(icon.dataset['quality']).toBe('0');
    expect(icon.dataset['size']).toBe('medium');
    for (const quality of [-1, 0, 1, 2, 3, 4, 5, 6]) {
      fixture.componentRef.setInput('quality', quality);
      fixture.detectChanges();
      expect(icon.dataset['quality']).toBe(String(quality));
    }
    for (const size of ['small', 'medium', 'large']) {
      fixture.componentRef.setInput('size', size);
      fixture.detectChanges();
      expect(icon.dataset['size']).toBe(size);
    }
  });

  it('顯示所有傳入角標。純裝飾圖示交由外層控制項提供名稱', () => {
    const fixture = renderIcon();
    const icon: HTMLElement = fixture.nativeElement;
    expect(icon.querySelector('img')?.getAttribute('src')).toBe('/test-assets/items/falchion.png');
    expect(icon.querySelector('img')?.alt).toBe('');
    expect(icon.getAttribute('aria-hidden')).toBe('true');
    expect(icon.querySelectorAll('.badge')).toHaveLength(0);
    fixture.componentRef.setInput('equipped', true);
    fixture.componentRef.setInput('refine', 7);
    fixture.componentRef.setInput('quantity', 2);
    fixture.componentRef.setInput('locked', true);
    fixture.componentRef.setInput('fresh', true);
    fixture.componentRef.setInput('label', '圓盾');
    fixture.detectChanges();
    expect([...icon.querySelectorAll('.badge')].map((badge) => badge.textContent?.trim()))
      .toEqual(['E', '+7', '×2', '🔒']);
    expect(icon.querySelector('.fresh')).toBeTruthy();
    expect(icon.getAttribute('role')).toBe('img');
    expect(icon.getAttribute('aria-label')).toBe('圓盾');
  });

  it('缺少素材索引時使用裝備編號路徑，讀取失敗後顯示編號', () => {
    const fixture = renderIcon();
    const icon: HTMLElement = fixture.nativeElement;
    icon.querySelector('img')?.dispatchEvent(new Event('error'));
    fixture.detectChanges();
    expect(icon.textContent).toContain('#1104');
    fixture.componentRef.setInput('itemId', 1105);
    fixture.detectChanges();
    expect(icon.querySelector('img')?.getAttribute('src')).toBe('/test-assets/items/1105.png');
  });
});
