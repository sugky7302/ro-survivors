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
        fixture.componentRef.setInput('skills', [{ id: 'coldbolt', cooldownMs: 1500 }]);
        fixture.detectChanges();
        expect(root.querySelector('.dragging em')?.textContent).toBe('1.5');
        expect(model.rows()[0].cards).toHaveLength(1);
        expect(change).not.toHaveBeenCalled();
        cells[0].dispatchEvent(new PointerEvent(type, atTarget));
        fixture.detectChanges();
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
