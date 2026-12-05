import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import { DpsMeterComponent } from './dps-meter.component';
import type { DpsView } from '../model/dps-meter.view';

function view(): DpsView {
  return {
    totalDamage: 1500,
    entries: [
      { skillKey: 'Bash', damage: 900, ratio: 0.6 },
      { skillKey: 'Magnum Break', damage: 600, ratio: 0.4 },
    ],
  };
}

describe('DpsMeterComponent', () => {
  it('渲染每個技能傷害與總傷害', async () => {
    await TestBed.configureTestingModule({ imports: [DpsMeterComponent] }).compileComponents();
    const fixture = TestBed.createComponent(DpsMeterComponent);
    fixture.componentRef.setInput('view', view());
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelectorAll('.dps-row')).toHaveLength(2);
    expect(root.querySelector('.dps-total')?.textContent).toContain('1500');
  });
});
