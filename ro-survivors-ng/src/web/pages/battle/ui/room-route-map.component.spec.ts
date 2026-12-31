import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { BattleState } from '@game/stages';
import { TranslateService } from '@web/adapters/locale';
import { RoomExpedition } from '../model/room-expedition';
import { RoomRouteMapComponent } from './room-route-map.component';

describe('房間路線圖', () => {
  it('只揭露相鄰連線，戰鬥時不能選門，清房後選取的門會成為下一個位置', () => {
    TestBed.configureTestingModule({
      imports: [RoomRouteMapComponent],
      providers: [{ provide: TranslateService, useValue: { t: (key: string) => key } }],
    });
    const run = new RoomExpedition(['coldbolt'], { designated: [], banished: [] });
    const fixture = TestBed.createComponent(RoomRouteMapComponent);
    fixture.componentRef.setInput('run', run);
    fixture.componentRef.setInput('icons', { skill: 'a', boost: 'b', gear: 'c', material: 'd' });
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelectorAll('[data-state=fog]')).toHaveLength(14);
    expect(root.querySelectorAll('[data-state=fog][data-reward]')).toHaveLength(0);
    expect(root.querySelector('[data-state=boss]')?.textContent).toContain('battle.rooms.poring');
    expect(root.querySelectorAll('[data-path]')).toHaveLength(2);
    const skill = root.querySelector<HTMLButtonElement>('[data-reward=skill]')!;
    expect(skill.disabled).toBe(true);
    run.observe({ roomCombat: { kind: 'fight', index: 0, cleared: true }, loot: { zeny: 0 } } as BattleState);
    run.mapOpen.set(true);
    fixture.detectChanges();
    expect(skill.disabled).toBe(false);
    skill.click();
    expect(run.mapOpen()).toBe(false);
    expect(run.reward()).toBe('skill');
    run.take(run.choices()[0]);
    run.proceed();
    fixture.detectChanges();
    expect(root.querySelector('[data-state=current]')).toBe(skill);
    expect(root.querySelector('[data-path=visited]')?.getAttribute('data-to')).toBe(skill.dataset['node']);
    expect(root.querySelector('[data-state=visited] [data-pursuit]')).toBeTruthy();
    expect([...root.querySelectorAll('[data-state=available]')].map(node => node.getAttribute('data-node')))
      .toEqual(run.doors().map(node => String(node.id)));
  });
});
