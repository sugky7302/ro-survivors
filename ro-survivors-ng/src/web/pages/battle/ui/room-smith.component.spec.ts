import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { expect, it } from 'vitest';
import { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats } from '@game/characters';
import { rollFieldGear } from '@game/stages';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { RoomSmith } from '../model/room-smith';
import { RoomSmithComponent } from './room-smith.component';

useLocaleFixtures();

it('顯示本趟裝備的材料、預覽與費用，從失敗保底切到成功後不可超支', async () => {
  TestBed.configureTestingModule({ imports: [RoomSmithComponent] });
  const i18n = TestBed.inject(TranslateService);
  await i18n.setLocale('zh-TW');
  await i18n.preloadDomains(['battle', 'equipment']);
  const smith = new RoomSmith(() => .99);
  const fixture = TestBed.createComponent(RoomSmithComponent);
  fixture.componentRef.setInput('smith', smith);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  expect(root.textContent).toContain('還沒有可精煉的裝備');
  const wallet = signal(44);
  smith.open({
    character: createCharacter(
      { job: 'mage', slot: 0, name: '測試', stats: initialStats(), look: DEFAULT_CHARACTER_LOOK },
      { id: 'traveller', characters: [], createdAt: 1 },
    ),
    gear: [
      rollFieldGear('sword', 1104, 1, 1, 1, 0, () => .25),
      { ...rollFieldGear('armor', 2102, 1, 1, 1, 0, () => .25), refine: 4 },
    ],
    materials: { 985: 2 }, wallet, spend: amount => wallet.update(value => value - amount),
  });
  fixture.detectChanges();
  const submit = root.querySelector<HTMLButtonElement>('[data-room-refine]')!;
  expect(submit.disabled).toBe(true);
  expect(root.textContent).toContain('礦石不足');
  root.querySelector<HTMLButtonElement>('[data-smith-gear="armor"]')!.click();
  fixture.detectChanges();
  expect(root.querySelector('[data-smith-ore="985"]')?.textContent).toContain('鋁 ×1');
  expect(root.textContent).toContain('22 z');
  expect(root.textContent).toContain('90%');
  expect(submit.disabled).toBe(false);
  submit.click();
  fixture.detectChanges();
  expect(root.querySelector('[data-smith-result]')?.textContent).toContain('精煉失敗');
  expect(root.textContent).toContain('100%');
  expect(wallet()).toBe(22);
  submit.click();
  fixture.detectChanges();
  expect(root.querySelector('[data-smith-result]')?.textContent).toContain('精煉成功');
  expect(wallet()).toBe(0);
  expect(submit.disabled).toBe(true);
});
