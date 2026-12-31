import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { RoomTracks } from '../model/room-tracks';
import { RoomTracksComponent } from './room-tracks';

useLocaleFixtures();

/** 以單張技能開啟面板，確認組件操作不會重建遠征模型。 */
function panel(canFuse?: () => boolean) {
  TestBed.configureTestingModule({
    imports: [RoomTracksComponent],
  });
  const model = new RoomTracks(['coldbolt'], { designated: [], banished: [] }, canFuse);
  model.take(model.offers('skill')[0]);
  const fixture = TestBed.createComponent(RoomTracksComponent);
  fixture.componentRef.setInput('tracks', model);
  const change = vi.fn();
  fixture.componentInstance.changed.subscribe(change);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  root.querySelector<HTMLButtonElement>('.toggle')!.click();
  fixture.detectChanges();
  const cells = root.querySelectorAll<HTMLButtonElement>('.cell');
  return { model, fixture, root, change, cells };
}

describe('房間技能拖曳', () => {
  it('擴充只多一個格子，第四個技能也保留在常駐列，備用欄不參與冷卻', () => {
    const { model, fixture, root, cells } = panel();
    const first = model.rows()[0].cards[0]!;
    expect(model.take(model.offers('expand')[0])).toBe(true);
    fixture.detectChanges();
    expect(root.querySelectorAll('.cell')).toHaveLength(cells.length + 1);
    expect(root.querySelectorAll('[data-track-row="0"]')).toHaveLength(4);
    expect(root.querySelectorAll('[data-track-row="1"]')).toHaveLength(3);
    model.rows.update(rows => [
      { ...rows[0], cards: [first, ...['firebolt', 'lightning', 'fire_wall'].map((id, i) => ({ ...first, id, uid: i + 20, kind: 'skill' as const }))] },
      rows[1], { ...rows[2], cards: [{ ...first, uid: 25, kind: 'skill', id: 'sight' }] },
    ]);
    fixture.detectChanges();
    expect(root.querySelectorAll('.shortcut')).toHaveLength(4);
    expect(root.querySelector('.spare app-room-cooldown')).toBeNull();
    root.querySelector<HTMLButtonElement>('.ro-window-close')!.click();
    fixture.detectChanges();
    expect(root.querySelector('.editor')).toBeNull();
    const shortcut = root.querySelector<HTMLButtonElement>('[data-equipped="fire_wall"]')!;
    shortcut.click();
    fixture.detectChanges();
    expect(root.querySelector('.editor')).toBeNull();
    expect(shortcut.getAttribute('aria-describedby')).toBe(document.querySelector('ro-skill-tooltip')!.id);
    root.querySelector<HTMLButtonElement>('.toggle')!.click();
    fixture.detectChanges();
    shortcut.click();
    fixture.detectChanges();
    expect(root.querySelector('[data-track-index="3"][aria-pressed="true"]')).toBeTruthy();
  });

  it.each(['0', 'new'])('點選移動可把單張技能放進擴充的 %s 最後一格', kind => {
    const { model, fixture, root, cells, change } = panel();
    model.take(model.offers('expand').find(offer => offer.id === kind)!);
    fixture.detectChanges();
    const selector = kind === '0' ? '[data-track-row="0"][data-track-index="3"]' : '[data-track-row="2"][data-track-index="1"]';
    const target = root.querySelector<HTMLButtonElement>(selector)!;
    cells[0].click();
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('.actions button')!.click();
    fixture.detectChanges();
    target.click();
    fixture.detectChanges();
    expect(target.classList.contains('free')).toBe(false);
    expect(cells[0].classList.contains('free')).toBe(true);
    expect(change).toHaveBeenCalledTimes(1);
    target.click();
    fixture.detectChanges();
    expect(target.getAttribute('aria-pressed')).toBe('true');
  });

  it.each(['0', 'new'])('從第一格拖進擴充的 %s 末格，放手前後指向同一位置', kind => {
    const { model, fixture, root, cells, change } = panel();
    model.take(model.offers('expand').find(offer => offer.id === kind)!);
    fixture.detectChanges();
    const selector = kind === '0' ? '[data-track-row="0"][data-track-index="3"]' : '[data-track-row="2"][data-track-index="1"]';
    const target = root.querySelector<HTMLButtonElement>(selector)!;
    const original = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
    try {
      Object.defineProperty(document, 'elementFromPoint', { value: () => target, configurable: true });
      const event = { pointerId: 1, pointerType: 'mouse', bubbles: true };
      cells[0].setPointerCapture = vi.fn();
      cells[0].dispatchEvent(new PointerEvent('pointerdown', event));
      cells[0].dispatchEvent(new PointerEvent('pointermove', { ...event, clientX: 90 }));
      fixture.detectChanges();
      expect(root.querySelector('.drop-target') === target).toBe(true);
      cells[0].dispatchEvent(new PointerEvent('pointerup', { ...event, clientX: 90 }));
      fixture.detectChanges();
      expect(target.classList.contains('free')).toBe(false);
      expect(change).toHaveBeenCalledTimes(1);
    } finally {
      if (original) Object.defineProperty(document, 'elementFromPoint', original);
      else Reflect.deleteProperty(document, 'elementFromPoint');
    }
  });

  it('點選和拖曳已佔用格都只交換兩張，其他位置不動', () => {
    const { model, fixture, root, cells, change } = panel();
    const offer = { kind: 'boost', id: 'quick', name: 'skill.roomTracks.quick', description: 'skill.roomTracks.quickInfo', params: {} } as const;
    for (let i = 0; i < 3; i++) model.take(offer);
    fixture.detectChanges();
    cells[2].click();
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('.actions button')!.click();
    fixture.detectChanges();
    cells[3].click();
    fixture.detectChanges();
    expect(model.rows()[0].cards.map(card => card.uid)).toEqual([2, 3, 4]);
    expect(model.rows()[1].cards.map(card => card.uid)).toEqual([1]);
    const original = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
    try {
      Object.defineProperty(document, 'elementFromPoint', { value: () => cells[3], configurable: true });
      cells[0].setPointerCapture = vi.fn();
      const event = { pointerId: 1, pointerType: 'mouse', bubbles: true };
      cells[0].dispatchEvent(new PointerEvent('pointerdown', event));
      cells[0].dispatchEvent(new PointerEvent('pointerup', { ...event, clientX: 90 }));
      fixture.detectChanges();
      expect(model.rows()[0].cards.map(card => card.uid)).toEqual([1, 3, 4]);
      expect(model.rows()[1].cards.map(card => card.uid)).toEqual([2]);
      expect(model.rows()[2].cards).toHaveLength(0);
      expect(change).toHaveBeenCalledTimes(2);
    } finally {
      if (original) Object.defineProperty(document, 'elementFromPoint', original);
      else Reflect.deleteProperty(document, 'elementFromPoint');
    }
  });

  it('觸控長按時可持續更新冷卻，預覽不改規則，取消不送出，放手只送一次', () => {
    const { model, fixture, root, change, cells } = panel();
    const doc = root.ownerDocument;
    const original = Object.getOwnPropertyDescriptor(doc, 'elementFromPoint');
    vi.useFakeTimers();
    try {
      // 測試環境沒有實際排版，將落點固定在第二軌第一格。
      Object.defineProperty(doc, 'elementFromPoint', { value: () => cells[3], configurable: true });
      cells[0].setPointerCapture = vi.fn();
      for (const type of ['pointercancel', 'pointerup']) {
        cells[0].dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, pointerId: 1, pointerType: 'touch' }));
        vi.advanceTimersByTime(310);
        const atTarget = { bubbles: true, pointerId: 1, pointerType: 'touch', clientY: 60 };
        cells[0].dispatchEvent(new PointerEvent('pointermove', atTarget));
        fixture.componentRef.setInput('skills', [{ id: 'coldbolt', cooldownMs: 1500, maxCooldownMs: 2400 }]);
        fixture.detectChanges();
        expect(root.querySelector('.dragging app-room-cooldown em')?.textContent?.trim()).toBe('2');
        expect(root.querySelector<HTMLElement>('.dragging')!.style.transform).toMatch(/,\s*5px,\s*0/);
        expect(root.querySelector('.origin')).toBe(cells[0]);
        expect(root.querySelector('.drop-target')).toBe(cells[3]);
        expect(model.rows()[0].cards).toHaveLength(1);
        expect(change).not.toHaveBeenCalled();
        cells[0].dispatchEvent(new PointerEvent(type, atTarget));
        fixture.detectChanges();
        expect(root.querySelector('.dragging, .origin, .drop-target')).toBeNull();
        if (type === 'pointercancel') expect(model.rows()[0].cards).toHaveLength(1);
      }
      expect(model.rows()[1].cards).toHaveLength(1);
      expect(change).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
      if (original) Object.defineProperty(doc, 'elementFromPoint', original);
      else Reflect.deleteProperty(doc, 'elementFromPoint');
    }
  });

  it('44 像素格的放下範圍是 50 像素，邊緣重疊時優先使用指標下的實格', () => {
    const { root, cells, change } = panel();
    const doc = root.ownerDocument;
    const original = Object.getOwnPropertyDescriptor(doc, 'elementFromPoint');
    const section = root.querySelector('section')!;
    const event = { pointerId: 1, pointerType: 'mouse', bubbles: true };
    const target = cells[3];
    let hit: Element = section;
    try {
      Object.defineProperty(doc, 'elementFromPoint', { value: () => hit, configurable: true });
      vi.spyOn(target, 'getBoundingClientRect').mockReturnValue(new DOMRect(100, 100, 44, 44));
      cells[0].setPointerCapture = vi.fn();
      cells[0].dispatchEvent(new PointerEvent('pointerdown', event));
      cells[0].dispatchEvent(new PointerEvent('pointerup', { ...event, clientX: 96, clientY: 122 }));
      expect(change).not.toHaveBeenCalled();
      hit = cells[0];
      cells[0].dispatchEvent(new PointerEvent('pointerdown', event));
      cells[0].dispatchEvent(new PointerEvent('pointerup', { ...event, clientX: 97, clientY: 122 }));
      expect(change).not.toHaveBeenCalled();
      hit = section;
      cells[0].dispatchEvent(new PointerEvent('pointerdown', event));
      cells[0].dispatchEvent(new PointerEvent('pointerup', { ...event, clientX: 97, clientY: 147 }));
      expect(change).toHaveBeenCalledTimes(1);
    } finally {
      vi.restoreAllMocks();
      if (original) Object.defineProperty(doc, 'elementFromPoint', original);
      else Reflect.deleteProperty(doc, 'elementFromPoint');
    }
  });

  it('拖過空格標出指標所在的實際格位。指標移出面板才放開時不提交', () => {
    const { model, fixture, root, change, cells } = panel();
    const doc = root.ownerDocument;
    const original = Object.getOwnPropertyDescriptor(doc, 'elementFromPoint');
    let hit: HTMLElement | null = cells[5];
    try {
      Object.defineProperty(doc, 'elementFromPoint', { value: () => hit, configurable: true });
      const event = { pointerId: 1, pointerType: 'mouse', bubbles: true };
      cells[0].setPointerCapture = vi.fn();
      cells[0].dispatchEvent(new PointerEvent('pointerdown', event));
      cells[0].dispatchEvent(new PointerEvent('pointermove', { ...event, clientY: 120 }));
      fixture.detectChanges();
      const lifted = root.querySelector<HTMLElement>('.dragging')!;
      expect(root.querySelector('.drop-target')).toBe(cells[5]);
      const before = lifted.style.transform;
      cells[0].dispatchEvent(new PointerEvent('pointermove', { ...event, clientY: 130 }));
      fixture.detectChanges();
      expect(lifted.style.transform).not.toBe(before);
      expect(model.rows()[1].cards).toHaveLength(0);
      hit = null;
      cells[0].dispatchEvent(new PointerEvent('pointerup', { ...event, clientY: 170 }));
      fixture.detectChanges();
      expect(root.querySelector('.dragging, .origin, .drop-target')).toBeNull();
      expect(change).not.toHaveBeenCalled();
      expect(model.rows()[0].cards).toHaveLength(1);
    } finally {
      if (original) Object.defineProperty(doc, 'elementFromPoint', original);
      else Reflect.deleteProperty(doc, 'elementFromPoint');
    }
  });

  it('長按前滑開、失去焦點或按 Escape 都不誤選。短按仍能顯示卡片資訊', () => {
    const { root, fixture, change, cells } = panel();
    const event = { pointerId: 1, pointerType: 'touch', bubbles: true };
    cells[0].setPointerCapture = vi.fn();
    vi.useFakeTimers();
    try {
      for (const cancel of ['swipe', 'blur', 'Escape']) {
        cells[0].dispatchEvent(new PointerEvent('pointerdown', event));
        if (cancel === 'swipe') {
          cells[0].dispatchEvent(new PointerEvent('pointermove', { ...event, clientX: 18 }));
        } else {
          vi.advanceTimersByTime(300);
          fixture.detectChanges();
          expect(root.querySelector('.dragging')).toBeTruthy();
          if (cancel === 'blur') window.dispatchEvent(new Event('blur'));
          else cells[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
        }
        vi.advanceTimersByTime(300);
        cells[0].dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
        fixture.detectChanges();
        expect(root.querySelector('section')).toBeTruthy();
        expect(root.querySelector('.dragging, footer')).toBeNull();
        expect(change).not.toHaveBeenCalled();
      }
      cells[0].dispatchEvent(new PointerEvent('pointerdown', event));
      cells[0].dispatchEvent(new PointerEvent('pointerup', event));
      cells[0].dispatchEvent(new MouseEvent('click', { bubbles: true, detail: 1 }));
      fixture.detectChanges();
      expect(root.querySelector('footer')).toBeTruthy();
    } finally {
      vi.useRealTimers();
    }
  });

  it('技能資訊只在提示框顯示，點選移動與丟棄時保留操作提示', async () => {
    const { model, fixture, root, change, cells } = panel();
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['skill', 'battle']);
    fixture.detectChanges();
    expect(root.querySelector('.editor .lane:last-of-type')?.classList.contains('spare')).toBe(true);
    cells[0].click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.querySelector('ro-skill-tooltip')).toBeTruthy();
    const footer = root.querySelector('footer')!;
    expect(footer.children).toHaveLength(1);
    expect(footer.firstElementChild?.classList.contains('actions')).toBe(true);
    expect([...footer.querySelectorAll('button')].map(b => b.textContent?.trim())).toEqual(['移動', '丟棄', '取消']);
    root.querySelector<HTMLButtonElement>('.actions button')!.click();
    fixture.detectChanges();
    expect(footer.textContent).toContain('點選要移入的格子');
    cells[6].click();
    fixture.detectChanges();
    expect(model.active()).toEqual([]);
    cells[6].click();
    fixture.detectChanges();
    root.querySelectorAll<HTMLButtonElement>('.actions button')[1].click();
    fixture.detectChanges();
    expect(root.querySelector('.danger')).toBeTruthy();
    expect(root.querySelector('footer')?.textContent).toContain('確定丟棄此卡？');
    root.querySelector<HTMLButtonElement>('.actions button:last-child')!.click();
    expect(change).toHaveBeenCalledTimes(1);
    expect(model.rows()[2].cards).toHaveLength(1);
  });
});


describe('軌道沿用戰鬥技能提示', () => {
  it('常駐列和卡格讀取相同的實戰數值，更新提示後仍只有一個面板', async () => {
    const { fixture, root, cells } = panel();
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['skill', 'battle']);
    /** 只替換戰場取樣，驗證原有提示就地更新。 */
    const update = (value: string) => {
      fixture.componentRef.setInput('hudSkills', [{
        id: 'coldbolt', tooltip: { id: 'coldbolt', level: 3, rows: [{ label: 'battle.ui.cooldown', value }] },
      }]);
      fixture.detectChanges();
    };
    update('2.47 s');
    const shortcut = root.querySelector<HTMLButtonElement>('.shortcut')!;
    shortcut.dispatchEvent(new Event('pointerenter'));
    fixture.detectChanges();
    await fixture.whenStable();
    const tip = document.querySelector('ro-skill-tooltip')!;
    expect(tip.querySelector('header .st-sp')?.textContent).toBe('4 SP');
    expect(tip.textContent?.match(/4 SP/g)).toHaveLength(1);
    expect(tip.textContent).toContain('2.47 s');
    expect(tip.textContent).toContain('Lv 3');
    expect(tip.querySelector('.st-tags span')).not.toBeNull();
    update('1.83 s');
    await fixture.whenStable();
    expect(tip.textContent).toContain('1.83 s');
    cells[0].dispatchEvent(new Event('focus'));
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.querySelectorAll('ro-skill-tooltip')).toHaveLength(1);
    expect(document.querySelector('ro-skill-tooltip')?.textContent).toContain('1.83 s');
    expect(cells[0].getAttribute('aria-describedby')).toBe(document.querySelector('ro-skill-tooltip')?.id);
    expect(shortcut.hasAttribute('aria-describedby')).toBe(false);
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(document.querySelector('ro-skill-tooltip')).toBeNull();
  });

  it('觸控長按期間不搶先開提示，放下時圖示移到靜止游標下也不重開', () => {
    const { fixture, root, cells } = panel();
    const shortcut = root.querySelector<HTMLButtonElement>('.shortcut')!;
    const touch = { pointerId: 6, pointerType: 'touch', bubbles: true };
    const mouse = { pointerId: 1, pointerType: 'mouse' };
    const original = Object.getOwnPropertyDescriptor(document, 'elementFromPoint');
    vi.useFakeTimers();
    try {
      Object.defineProperty(document, 'elementFromPoint', { value: () => cells[3], configurable: true });
      cells[0].setPointerCapture = vi.fn();
      cells[0].dispatchEvent(new PointerEvent('pointerenter', touch));
      expect(document.querySelector('ro-skill-tooltip')).toBeNull();
      cells[0].dispatchEvent(new PointerEvent('pointerdown', touch));
      vi.advanceTimersByTime(300);
      fixture.detectChanges();
      expect(root.querySelector('.lifted-card')).toBeTruthy();
      cells[0].dispatchEvent(new PointerEvent('pointerup', { ...touch, clientY: 55 }));
      fixture.detectChanges();
      shortcut.dispatchEvent(new PointerEvent('pointerenter', mouse));
      expect(document.querySelector('ro-skill-tooltip')).toBeNull();
      document.dispatchEvent(new PointerEvent('pointermove', mouse));
      shortcut.dispatchEvent(new PointerEvent('pointerenter', mouse));
      expect(document.querySelector('ro-skill-tooltip')).toBeTruthy();
    } finally {
      vi.useRealTimers();
      if (original) Object.defineProperty(document, 'elementFromPoint', original);
      else Reflect.deleteProperty(document, 'elementFromPoint');
    }
  });

  it('點強化卡顯示目前階級效果，備用卡標示暫停，點空白處關閉', async () => {
    const { fixture, model, cells, root } = panel();
    const i18n = TestBed.inject(TranslateService);
    await i18n.setLocale('zh-TW');
    await i18n.preloadDomains(['skill', 'battle']);
    const offer = model.offers('boost')[0]!;
    model.take({ ...offer, name: 'skill.roomTracks.burst', id: 'burst', level: 3 });
    fixture.detectChanges();
    cells[0].click();
    fixture.detectChanges();
    await fixture.whenStable();
    const tip = document.querySelector('ro-skill-tooltip')!;
    expect(tip.textContent).toContain('連發');
    expect(tip.textContent).toContain('Lv 3');
    expect([...tip.querySelectorAll('.st-tags span')].map(tag => tag.textContent)).toEqual(['傷害技能', '不含還擊踢']);
    expect(tip.textContent).toContain('+3');
    expect(tip.textContent).toContain('+15%');
    expect(tip.querySelector('header .st-sp')?.textContent).toBe('+1 SP');
    expect(tip.textContent).not.toContain('主動');
    const footer = root.querySelector('footer')!;
    expect(footer.textContent).toContain('僅能在商品房合成');
    expect(footer.textContent).not.toContain('連發');
    expect(footer.textContent).not.toContain(i18n.t('skill.roomTracks.burstInfo'));
    model.move(model.rows()[0].cards[0].uid, 2, 0);
    fixture.detectChanges();
    cells[6].click();
    fixture.detectChanges();
    await fixture.whenStable();
    expect(document.querySelector('ro-skill-tooltip')?.textContent).toContain('備用欄內暫不生效');
    expect(document.querySelector('ro-skill-tooltip .st-tags')?.textContent).toContain('傷害技能');
    document.body.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true }));
    expect(document.querySelector('ro-skill-tooltip')).toBeNull();
    cells[7].click();
    expect(document.querySelector('ro-skill-tooltip')).toBeNull();
  });
});


it('商品房外只能選一張強化卡，離店後立即清除合成選取', async () => {
  let inShop = false;
  const { model, fixture, root, cells, change } = panel(() => inShop);
  const i18n = TestBed.inject(TranslateService);
  await i18n.setLocale('zh-TW');
  await i18n.preloadDomains(['skill', 'battle']);
  const offer = { kind: 'boost', id: 'quick', name: 'skill.roomTracks.quick', description: 'skill.roomTracks.quickInfo', params: {} } as const;
  for (let i = 0; i < 3; i++) expect(model.take(offer)).toBe(true);
  fixture.detectChanges();
  /** 選取三張同階強化。第一軌最後一格仍是原有技能。 */
  const selectBoosts = () => {
    for (const index of [0, 1, 3]) {
      cells[index].click();
      fixture.detectChanges();
    }
  };
  selectBoosts();
  expect(root.querySelectorAll('.cell[aria-pressed=true]')).toHaveLength(1);
  expect(root.querySelector('footer')?.textContent).toContain('僅能在商品房合成');
  expect(root.querySelectorAll('.actions button')).toHaveLength(3);
  cells[3].click();
  inShop = true;
  fixture.componentRef.setInput('canFuse', true);
  fixture.detectChanges();
  selectBoosts();
  expect(root.querySelectorAll('.cell[aria-pressed=true]')).toHaveLength(3);
  const fuse = root.querySelector<HTMLButtonElement>('.actions button')!;
  expect(fuse.textContent).toContain('合成');
  expect(root.querySelector('footer')?.textContent).toContain('已選 3/3');
  inShop = false;
  fixture.componentRef.setInput('canFuse', false);
  fixture.detectChanges();
  expect(root.querySelectorAll('.cell[aria-pressed=true]')).toHaveLength(0);
  fuse.click();
  expect(change).not.toHaveBeenCalled();
  inShop = true;
  fixture.componentRef.setInput('canFuse', true);
  fixture.detectChanges();
  selectBoosts();
  root.querySelector<HTMLButtonElement>('.actions button')!.click();
  fixture.detectChanges();
  expect(change).toHaveBeenCalledTimes(1);
  expect(model.rows()[0].cards[0].level).toBe(2);
});

it('只有使用中的軌道能設定保留量，重選同一比例不重送，擴充格保持原樣', () => {
  const { model, fixture, root, change } = panel();
  model.take(model.offers('expand')[0]);
  fixture.detectChanges();
  const groups = root.querySelectorAll('.reserves [role="group"]');
  expect(groups.length).toBe(2);
  const controls = groups[0].querySelectorAll('button');
  expect([...controls].map(b => b.textContent)).toEqual(['0%', '25%', '50%', '75%']);
  controls[3].click();
  controls[3].click();
  fixture.detectChanges();
  expect(change).toHaveBeenCalledTimes(1);
  expect(model.reserve(0)).toBe(75);
  expect(model.reserve(1)).toBe(0);
  expect(root.querySelectorAll('[data-track-row="0"]')).toHaveLength(4);
  expect(controls[3].getAttribute('aria-pressed')).toBe('true');
  expect(root.querySelector('.reserves summary')!.textContent).toContain('75%');
});
