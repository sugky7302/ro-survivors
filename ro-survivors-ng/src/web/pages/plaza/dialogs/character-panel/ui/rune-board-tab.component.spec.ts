import { TestBed } from '@angular/core/testing';
import { createCharacter, initialStats, type Character } from '@game/characters';
import { createRuneBoard, type RuneBoardState } from '@game/skills';
import { TranslateService } from '@web/adapters/locale';
import { useLocaleFixtures } from '@web/adapters/locale/testing';
import { describe, expect, it } from 'vitest';
import { RuneBoardTabComponent } from './rune-board-tab.component';

useLocaleFixtures();

/** 法師，Job 10 級，可選擇是否已有符文盤。 */
function mage(runeBoard?: RuneBoardState): Character {
  const base = createCharacter(
    { name: 'RuneUi', job: 'mage', slot: 0, look: { gender: 'm', hair: 1, hairColor: 0, cloth: 0 }, stats: initialStats() },
    { id: 'rune-ui', createdAt: 1, characters: [] },
  );
  return { ...base, jobLevel: 10, ...(runeBoard && { runeBoard }) };
}

/** 掛載分頁並收集送出的盤面。 */
async function render(character: Character) {
  TestBed.configureTestingModule({});
  await TestBed.inject(TranslateService).setLocale('zh-TW');
  await TestBed.inject(TranslateService).preloadDomains(['character', 'talent', 'skill']);
  const fixture = TestBed.createComponent(RuneBoardTabComponent);
  const emitted: RuneBoardState[] = [];
  fixture.componentInstance.boardChange.subscribe((board) => emitted.push(board));
  fixture.componentRef.setInput('character', character);
  fixture.detectChanges();
  return { fixture, root: fixture.nativeElement as HTMLElement, emitted };
}

describe('角色面板符文盤分頁', () => {
  it('尚未建立符文盤時顯示啟用按鈕，按下送出由舊天賦轉成的盤面', async () => {
    const { root, emitted } = await render({ ...mage(), talents: { 'mage.0.firebolt_dmg': 3 } });
    (root.querySelector('[data-testid="enable-rune-board"]') as HTMLButtonElement).click();
    expect(emitted).toHaveLength(1);
    expect(emitted[0].layouts[0]).toEqual(['t.mage.0.firebolt_dmg']);
    expect(emitted[0].levels['t.mage.0.firebolt_dmg']).toBe(3);
  });

  it('有符文盤時顯示容量與點數，並能放上職業線符文', async () => {
    const { root, emitted } = await render(mage(createRuneBoard()));
    expect(root.querySelector('[data-testid="rune-summary"]')?.textContent).toContain('容量 0／8');
    expect(root.querySelector('[data-testid="rune-summary"]')?.textContent).toContain('10／10');
    const row = root.querySelector('[data-rune="t.mage.0.firebolt_dmg"]') as HTMLElement;
    expect(row).toBeTruthy();
    const buttons = row.querySelectorAll('button');
    (buttons[buttons.length - 1] as HTMLButtonElement).click();
    expect(emitted[0].layouts[0]).toContain('t.mage.0.firebolt_dmg');
  });

  it('點數不足時升級不送出並顯示原因', async () => {
    const poor = { ...mage(createRuneBoard()), jobLevel: 0 };
    const { fixture, root, emitted } = await render(poor);
    const row = root.querySelector('[data-rune="t.mage.0.firebolt_dmg"]') as HTMLElement;
    (row.querySelectorAll('button')[1] as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(emitted).toHaveLength(0);
    expect(root.querySelector('.rb-note')?.textContent).toContain('符文點數不足');
  });
});
