import { TestBed } from '@angular/core/testing';
import { expect, it, vi } from 'vitest';
import { normalizeAccountStash } from '@game/inventory';
import { FestivalOfferingsComponent } from './festival-dialog.component';

it('兌換時一次送出造型與庫存，持有後不再扣料', () => {
  const fixture = TestBed.createComponent(FestivalOfferingsComponent);
  const component = fixture.componentInstance;
  const changed = vi.fn();
  component.changed.subscribe(changed);
  fixture.componentRef.setInput('stash', normalizeAccountStash({ materials: { 22682: 10 } }));
  fixture.componentRef.setInput('cosmetics', { owned: [], worn: {} });
  component['redeem'](2270);
  const result = changed.mock.calls[0]![0];
  expect(result.stash.materials).toEqual({});
  expect(result.cosmetics.owned).toEqual([2270]);
  fixture.componentRef.setInput('cosmetics', result.cosmetics);
  component['redeem'](2270);
  expect(changed).toHaveBeenCalledTimes(1);
});
