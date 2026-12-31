import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import { TranslateService } from '@web/adapters/locale';
import { RoomTracks } from '../model/room-tracks';
import { RoomTracksComponent } from './room-tracks';

/** 以單張技能開啟面板，確認組件操作不會重建遠征模型。 */
function panel() {
  TestBed.configureTestingModule({
    imports: [RoomTracksComponent],
    providers: [{ provide: TranslateService, useValue: { t: (key: string) => key } }],
  });
  const model = new RoomTracks(['coldbolt'], { designated: [], banished: [] });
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
    root.querySelector<HTMLButtonElement>('[data-equipped="fire_wall"]')!.click();
    fixture.detectChanges();
    expect(root.querySelector('[data-track-index="3"][aria-pressed="true"]')).toBeTruthy();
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

  it('拖過空格只標出靠左收攏後的落點。指標移出面板才放開時不提交', () => {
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
      expect(root.querySelector('.drop-target')).toBe(cells[3]);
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

  it('不用拖曳也可將技能移入備用欄，取消丟棄不影響現有卡片', () => {
    const { model, fixture, root, change, cells } = panel();
    cells[0].click();
    fixture.detectChanges();
    root.querySelector<HTMLButtonElement>('.actions button')!.click();
    fixture.detectChanges();
    cells[6].click();
    fixture.detectChanges();
    expect(model.active()).toEqual([]);
    cells[6].click();
    fixture.detectChanges();
    root.querySelectorAll<HTMLButtonElement>('.actions button')[1].click();
    fixture.detectChanges();
    expect(root.querySelector('.danger')).toBeTruthy();
    root.querySelector<HTMLButtonElement>('.actions button:last-child')!.click();
    expect(change).toHaveBeenCalledTimes(1);
    expect(model.rows()[2].cards).toHaveLength(1);
  });
});
