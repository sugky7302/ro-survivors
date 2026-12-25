import { TestBed } from '@angular/core/testing';
import { AssetManifestService } from '@web/adapters/assets';
import { TranslateService } from '@web/adapters/locale';
import { PetRosterComponent } from './pet-roster.component';

describe('寵物收藏分頁', () => {
  /** 建立不載入外部圖檔的測試畫面。 */
  function setup() {
    TestBed.configureTestingModule({
      imports: [PetRosterComponent],
      providers: [
        { provide: AssetManifestService, useValue: { load: async () => ({ sprites: {} }) } },
        { provide: TranslateService, useValue: { locale: () => 'zh-tw', t: (key: string) => key } },
      ],
    });
    const fixture = TestBed.createComponent(PetRosterComponent);
    fixture.componentRef.setInput('collection', {
      pets: { poring: { intimacy: 950 }, lunatic: { intimacy: 800 } },
    });
    fixture.componentRef.setInput('carried', 'poring');
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const click = (selector: string) => {
      root.querySelector<HTMLButtonElement>(selector)!.click();
      fixture.detectChanges();
    };
    return { fixture, root, click };
  }

  it('換頁與篩選後，詳情對應可見項目，未取得時不可攜帶', () => {
    const { root, click } = setup();
    expect(root.querySelectorAll('.tile')).toHaveLength(18);
    click('.pager button:last-child');
    expect(root.querySelectorAll('.tile')).toHaveLength(11);
    expect(root.querySelector('.pet-detail button')).toBeNull();
    click('.tools > button:nth-child(2)');
    expect(root.querySelectorAll('.tile')).toHaveLength(2);
    expect(root.querySelector('progress')?.value).toBe(950);
    click('.tools > button:nth-child(3)');
    expect(root.querySelector('.tile[aria-pressed=true]')).toBeTruthy();
    expect(root.querySelector('progress')).toBeNull();
  });

  it('點選卡片只預覽，按下操作鈕才送出攜帶或卸下', () => {
    const { fixture, click } = setup();
    const events: (string | undefined)[] = [];
    fixture.componentInstance.carry.subscribe((id) => events.push(id));
    click('.tile:nth-child(2)');
    expect(events).toEqual([]);
    click('.pet-detail button');
    click('.tile:first-child');
    click('.pet-detail button');
    expect(events).toEqual(['lunatic', undefined]);
  });

  it('沒有持有寵物時保留篩選操作，清除舊詳情', () => {
    const { fixture, root, click } = setup();
    fixture.componentRef.setInput('collection', { pets: {} });
    fixture.componentRef.setInput('carried', undefined);
    fixture.detectChanges();
    click('.tools > button:nth-child(2)');
    expect(root.querySelector('.pet-detail')).toBeNull();
    expect(root.querySelector('.pet-list p')).toBeTruthy();
    click('.tools > button:first-child');
    expect(root.querySelector('.tile')).toBeTruthy();
  });
});
