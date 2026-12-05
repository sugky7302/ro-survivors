import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { LevelUpPickerComponent } from './level-up-picker.component';
import type { PickerView } from '../model/picker-view';

function picker(): PickerView {
  return {
    choices: [
      { id: 'a', titleKey: 'Bash', descriptionKey: '¡NUEVA!', icon: 'sm_bash' },
      { id: 'b', titleKey: 'Bash', descriptionKey: 'Nv {n}', descriptionArgs: { n: 2 }, icon: 'sm_bash' },
      { id: 'c', titleKey: 'Carne', descriptionKey: 'Recupera 50 HP.', icon: '' },
    ],
    rerollsLeft: 1,
    banishesLeft: 1,
    focusesLeft: 1,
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
