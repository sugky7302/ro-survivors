import { TestBed } from '@angular/core/testing';
import { AssetManifestService } from '@web/adapters/assets';
import { expect, it, vi } from 'vitest';
import { EntryBackdropComponent } from './entry-backdrop.component';

it('B1 離開標題或選角時停止動畫並釋放兩張 Canvas 的繪圖空間', async () => {
  const schedule = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(77);
  const cancel = vi.spyOn(window, 'cancelAnimationFrame').mockImplementation(() => {});
  try {
    TestBed.configureTestingModule({ providers: [{
      provide: AssetManifestService, useValue: { load: async () => ({ sprites: {} }) },
    }] });
    const fixture = TestBed.createComponent(EntryBackdropComponent);
    fixture.detectChanges();
    await vi.waitFor(() => expect(schedule).toHaveBeenCalled());
    const root: HTMLElement = fixture.nativeElement;
    const layers = Array.from(root.querySelectorAll('canvas'));
    expect(layers).toHaveLength(2);
    fixture.destroy();
    expect(cancel).toHaveBeenCalledWith(77);
    expect(layers.map(({ width, height }) => [width, height])).toEqual([[0, 0], [0, 0]]);
    const calls = schedule.mock.calls.length;
    schedule.mock.calls.at(-1)?.[0](100);
    expect(schedule).toHaveBeenCalledTimes(calls);
  } finally {
    schedule.mockRestore();
    cancel.mockRestore();
  }
});
