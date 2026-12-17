import { TestBed } from '@angular/core/testing';
import { listEntryGoals, listWorldEntries } from '@game/stages';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { OverlayService } from '@web/ui/controls';
import { expect, it } from 'vitest';
import { AdventureGoalComponent } from './adventure-goal.component';

useLocaleFixtures();

it.each(['cardDrop', 'kills'])('候選與追蹤目標以滑鼠和鍵盤顯示 %s 提示', async source => {
  const i18n = TestBed.inject(TranslateService);
  await i18n.preloadDomains(['stage', 'monster', 'equipment', 'card', 'battle', 'character']);
  const overlay = TestBed.inject(OverlayService);
  const entry = listWorldEntries(true).find(row => listEntryGoals(row, true).some(c => c.source === source))!;
  const candidate = listEntryGoals(entry, true).find(c => c.source === source)!;
  const fixture = TestBed.createComponent(AdventureGoalComponent);
  fixture.componentRef.setInput('entry', entry);
  fixture.componentRef.setInput('expanded', true);
  fixture.componentRef.setInput('account', { cards: {}, socketedCards: [], ownedCosmetics: [], kills: {} });
  fixture.componentRef.setInput('tracked', candidate.goal);
  fixture.detectChanges();
  const root: HTMLElement = fixture.nativeElement;
  const name = root.querySelector('li.on span')!.textContent!.trim();
  for (const selector of ['li.on span', '.tracked']) {
    const anchor = root.querySelector<HTMLElement>(selector)!;
    expect(anchor.tabIndex).toBe(0);
    anchor.dispatchEvent(new PointerEvent('pointerenter', { pointerType: 'mouse' }));
    const tip = overlay.tooltip();
    expect(tip?.title).toBe(name);
    expect(tip?.body?.subtitle).toContain(i18n.t(source === 'kills' ? 'character.tabs.cosmetics' : 'battle.ui.card'));
    expect(tip?.body?.icon).toBeTruthy();
    expect(tip?.body?.subtitle).toContain(' · ');
    expect(tip?.body?.lines).toContain(i18n.t('stage.goal.source.' + source));
    anchor.dispatchEvent(new PointerEvent('pointerleave'));
    expect(overlay.tooltip()).toBeFalsy();
    anchor.focus();
    expect(overlay.tooltip()?.title).toBe(name);
    anchor.blur();
    expect(overlay.tooltip()).toBeFalsy();
  }
});
