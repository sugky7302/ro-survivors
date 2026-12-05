import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '@entities/account-stash';
import { createCharacter, initialStats } from '@entities/character';
import { getJobTalents } from '@entities/talent';
import { CharacterPanelComponent } from '../index';

function createFixture() {
  const created = createCharacter(
    {
      name: 'Nova',
      slot: 0,
      job: 'swordsman',
      look: { gender: 'f', hair: 1, hairColor: 0, cloth: 0 },
      stats: initialStats(),
    },
    { id: 'c-ui-1', createdAt: 1000, characters: [] },
  );
  const character = { ...created, level: 10, jobLevel: 10 };
  const stash = normalizeAccountStash({
    inventory: [
      { uid: 'w1', itemId: 1104, quality: 2, tier: 1, cards: [null, null], isNew: true },
    ],
    cards: { 4001: 2 },
    kafra: 500,
  });

  const fixture = TestBed.createComponent(CharacterPanelComponent);
  fixture.componentRef.setInput('character', character);
  fixture.componentRef.setInput('stash', stash);
  fixture.detectChanges();
  return { fixture, character, stash };
}

describe('CharacterPanelComponent', () => {
  it('預設開啟裝備分頁，顯示 7 個頁籤（含寵物與外觀佔位）與裝備分數', () => {
    const { fixture } = createFixture();
    const el = fixture.nativeElement as HTMLElement;

    const tabs = el.querySelectorAll('[role="tab"]');
    expect(tabs.length).toBe(7);
    expect(fixture.componentInstance.activeTab()).toBe('equip');
    expect(el.querySelector('.gs-total')).toBeTruthy();

    // 切換至寵物與外觀佔位分頁不報錯且渲染佔位容器
    fixture.componentInstance.onTabChange('pets');
    fixture.detectChanges();
    expect(el.querySelector('[data-tab-placeholder="pets"]')).toBeTruthy();

    fixture.componentInstance.onTabChange('cos');
    fixture.detectChanges();
    expect(el.querySelector('[data-tab-placeholder="cos"]')).toBeTruthy();
  });

  it('在素質分頁可配點並在天賦分頁可投資天賦點數', () => {
    const { fixture } = createFixture();
    const emitted: unknown[] = [];
    fixture.componentInstance.stateChanged.subscribe((ev) => emitted.push(ev));

    fixture.componentInstance.onTabChange('stats');
    fixture.detectChanges();
    fixture.componentInstance.onAdjustStat('str', 1);
    expect(emitted.length).toBeGreaterThan(0);

    fixture.componentInstance.onTabChange('talents');
    fixture.detectChanges();
    const row0 = getJobTalents('swordsman').find((n) => n.row === 0 && !n.req)!;
    const prevCount = emitted.length;
    fixture.componentInstance.onAllocateTalent(row0.id);
    expect(emitted.length).toBe(prevCount + 1);
  });
});
