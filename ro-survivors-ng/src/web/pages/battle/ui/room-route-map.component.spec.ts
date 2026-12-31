import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { BattleState } from '@game/stages';
import { TranslateService } from '@web/adapters/locale';
import { RoomExpedition } from '../model/room-expedition';
import { RoomRouteMapComponent } from './room-route-map.component';

describe('房間路線圖', () => {
  it('只揭露相鄰連線，戰鬥時可預覽但不能前進，清房後選取的門會成為下一個位置', () => {
    TestBed.configureTestingModule({
      imports: [RoomRouteMapComponent],
      providers: [{ provide: TranslateService, useValue: { t: (key: string) => key } }],
    });
    const run = new RoomExpedition(['coldbolt'], { designated: [], banished: [] }, () => 0);
    const fixture = TestBed.createComponent(RoomRouteMapComponent);
    fixture.componentRef.setInput('run', run);
    fixture.componentRef.setInput('icons', { skill: 'a', boost: 'b', gear: 'c', material: 'd' });
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    expect(root.querySelectorAll('[data-state=fog]')).toHaveLength(8);
    expect(root.querySelectorAll('[data-state=fog][data-reward]')).toHaveLength(0);
    expect(root.querySelector('[data-state=boss]')?.textContent).toContain('battle.rooms.poring');
    expect(root.querySelectorAll('[data-path]')).toHaveLength(3);
    const skill = root.querySelector<HTMLButtonElement>('[data-reward=skill]')!;
    expect(skill.disabled).toBe(false);
    skill.click();
    fixture.detectChanges();
    expect(root.querySelector<HTMLButtonElement>('[data-route-go]')!.disabled).toBe(true);
    const boost = root.querySelector('[data-reward="boost"]')!;
    expect(boost.querySelector('img')).toBeTruthy();
    expect(boost.textContent).toContain('battle.rooms.boost');
    expect(skill.querySelector('img')).toBeTruthy();
    expect(skill.textContent).toContain('battle.rooms.skillRoom');
    run.observe({ roomCombat: { kind: 'fight', index: 0, cleared: true, radius: 320, remaining: 0, centerX: 500, centerY: 400,
      layout: { theme: 'field', tileSize: 64, rows: ['#D#D#D#', '#.....#', '#.....#', '#.....#', '###E###'] } }, loot: { zeny: 0 } } as unknown as BattleState);
    run.mapOpen.set(true);
    fixture.detectChanges();
    expect(skill.disabled).toBe(false);
    const targets: number[] = [];
    fixture.componentInstance.approach.subscribe(index => targets.push(index));
    skill.click();
    fixture.detectChanges();
    expect(targets).toEqual([]);
    root.querySelector<HTMLButtonElement>('[data-route-go]')!.click();
    expect(targets).toEqual([run.doors().findIndex(door => door.reward === 'skill')]);
    expect(run.route()).toEqual([1]);
    expect(run.screen()).toBe('doors');
    run.exitReady.set(true);
    const rare = root.querySelector<HTMLButtonElement>('[data-reward=chest]')!;
    expect(rare.textContent).toContain('10 z');
    expect(rare.getAttribute('aria-label')).toContain('battle.rooms.chestPrice');
    rare.click();
    fixture.detectChanges();
    const go = root.querySelector<HTMLButtonElement>('[data-route-go]')!;
    expect(go.disabled).toBe(true);
    expect(root.textContent).toContain('battle.rooms.chestPrice');
    run.balance.set(10);
    fixture.detectChanges();
    go.click();
    expect(targets.at(-1)).toBe(2);
    expect(run.wallet()).toBe(10);
    run.mapOpen.set(false);
    run.chooseDoor('skill');
    expect(run.mapOpen()).toBe(false);
    expect(run.reward()).toBe('skill');
    expect(run.choices()).toHaveLength(0);
    fixture.detectChanges();
    expect(root.querySelector('[data-state=current]')).toBe(skill);
    expect(root.querySelector('[data-path=visited]')?.getAttribute('data-to')).toBe(skill.dataset['node']);
    expect(root.querySelector('[data-pursuit]')).toBeNull();
    run.distance.set(1);
    fixture.detectChanges();
    expect(root.querySelector('[data-state=visited] [data-pursuit]')).toBeTruthy();
    expect([...root.querySelectorAll('[data-state=available]')].map(node => node.getAttribute('data-node')))
      .toEqual(expect.arrayContaining(run.doors().map(node => String(node.id))));
  });
});
