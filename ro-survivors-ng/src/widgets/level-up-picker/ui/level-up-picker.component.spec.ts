import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LevelUpPickerComponent } from './level-up-picker.component';
import type { BattlePickerState } from '@pages/battle/model';

function picker(): BattlePickerState {
  return {
    source: 'level',
    choices: [
      { id: 'a', kind: 'new_skill', targetId: 'bash', rarity: 1, titleKey: 'Bash', descriptionKey: 'Golpe fuerte', icon: 'sm_bash' },
      { id: 'b', kind: 'upgrade_skill', targetId: 'bash', rarity: 1, titleKey: 'Bash', descriptionKey: 'Bash mejorado', icon: 'sm_bash' },
      { id: 'c', kind: 'run_item', targetId: 'p_dmg', rarity: 1, titleKey: 'Poción de daño', descriptionKey: 'Más daño', icon: 'p_dmg' },
    ],
    rerollsLeft: 1,
    banishesLeft: 1,
    focusesLeft: 1,
    focusedIds: [],
    banishedIds: [],
  };
}

describe('LevelUpPickerComponent', () => {
  it('渲染三張卡與三個操作按鈕', async () => {
    await TestBed.configureTestingModule({ imports: [LevelUpPickerComponent] }).compileComponents();
    const fixture = TestBed.createComponent(LevelUpPickerComponent);
    fixture.componentRef.setInput('picker', picker());
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelectorAll('.pk-card')).toHaveLength(3);
    expect(root.querySelectorAll('.pk-actions button')).toHaveLength(3);
  });
});
