import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { BattleState } from '@game';
import { TranslateService } from '@web/adapters/locale';
import { RoomExpedition } from '../model/room-expedition';
import { RoomPortalsComponent } from './room-portals.component';

describe('北牆選門', () => {
  it('門框只預告下一房。點門僅尋路，當房寶箱只在角色身旁顯示一次', () => {
    TestBed.configureTestingModule({
      imports: [RoomPortalsComponent],
      providers: [{ provide: TranslateService, useValue: { t: (key: string) => key } }],
    });
    const run = new RoomExpedition(['coldbolt'], { designated: [], banished: [] }, () => 0);
    const room: NonNullable<BattleState['roomCombat']> = {
      kind: 'fight', index: 0, cleared: true, centerX: 500, centerY: 400, radius: 500, remaining: 0,
      layout: { theme: 'field', tileSize: 64, rows: ['#D###D###D#', '#.........#', '#.........#', '#.........#', '#####E#####'] },
    };
    run.observe({ roomCombat: room, loot: { zeny: 0 } } as BattleState);
    const fixture = TestBed.createComponent(RoomPortalsComponent);
    fixture.componentRef.setInput('run', run);
    fixture.componentRef.setInput('room', room);
    fixture.componentRef.setInput('scene', {
      projectPlayerFeet: (x: number, y: number) => ({ x, y: y + 8, scale: 1 }),
    });
    fixture.componentRef.setInput('icons', { skill: 'a', boost: 'b', chest: 'c' });
    const targets: number[] = [];
    fixture.componentInstance.approach.subscribe(index => targets.push(index));
    fixture.detectChanges();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const doors = root.querySelectorAll<HTMLButtonElement>('[data-door]');
    expect([...doors].map(button => button.style.left)).toEqual(['244px', '500px', '756px']);
    expect([...doors].map(button => button.dataset['door'])).toEqual(['skill', 'boost', 'chest']);
    expect(doors[0].querySelector('img')).toBeNull();
    expect(doors[0].textContent).toContain('battle.rooms.skillRoom');
    expect(doors[1].querySelector('img')).toBeNull();
    expect(doors[1].textContent).toContain('battle.rooms.boost');
    expect(doors[2].querySelector('img')).toBeNull();
    expect(doors[2].textContent).toContain('battle.rooms.chest');
    doors[2].click();
    expect(targets).toEqual([2]);
    expect(run.reward()).toBe('skill');
    expect(run.screen()).toBe('doors');
    fixture.detectChanges();
    const chests = root.querySelectorAll<HTMLButtonElement>('[data-room-chest]');
    expect(chests).toHaveLength(1);
    expect(chests[0].style.left).toBe('564px');
    chests[0].click();
    expect(targets).toEqual([2, 0]);
    expect(run.route()).toEqual([1]);
    run.exitReady.set(true);
    fixture.detectChanges();
    expect(doors[2].disabled).toBe(true);
    expect(doors[2].textContent).toContain('battle.rooms.chestPrice');
    expect(doors[2].textContent).toContain('battle.rooms.smithGold');
    expect(doors[0].disabled).toBe(false);
    fixture.destroy();
  });
});
