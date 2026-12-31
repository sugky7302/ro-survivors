import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';
import type { BattleState } from '@game';
import { TranslateService } from '@web/adapters/locale';
import { RoomExpedition } from '../model/room-expedition';
import { RoomPortalsComponent } from './room-portals.component';

describe('北牆選門', () => {
  it('獎勵直接對準門洞。支線只可進入一次，返回後主門保留原位置', () => {
    TestBed.configureTestingModule({
      imports: [RoomPortalsComponent],
      providers: [{ provide: TranslateService, useValue: { t: (key: string) => key } }],
    });
    const run = new RoomExpedition(['coldbolt'], { designated: [], banished: [] }, () => 0);
    const room: NonNullable<BattleState['roomCombat']> = {
      kind: 'fight', index: 0, cleared: true, centerX: 500, centerY: 400, radius: 500, remaining: 0,
      layout: { theme: 'field', tileSize: 64, rows: ['#D###D###D#', '#.........#', '#####E#####'] },
    };
    run.observe({ roomCombat: room, loot: { zeny: 0 } } as BattleState);
    const fixture = TestBed.createComponent(RoomPortalsComponent);
    fixture.componentRef.setInput('run', run);
    fixture.componentRef.setInput('room', room);
    fixture.componentRef.setInput('scene', {
      projectPlayerFeet: (x: number, y: number) => ({ x, y: y + 8, scale: 1 }),
    });
    fixture.componentRef.setInput('icons', { skill: 'a', boost: 'b', chest: 'c' });
    fixture.componentInstance.visitSide.subscribe(() => run.visitSide());
    fixture.detectChanges();
    fixture.detectChanges();
    const root: HTMLElement = fixture.nativeElement;
    const doors = root.querySelectorAll<HTMLButtonElement>('[data-door]');
    expect([...doors].map(button => button.style.left)).toEqual(['244px', '500px', '756px']);
    expect([...doors].map(button => button.dataset['door'])).toEqual(['skill', 'boost', 'chest']);
    doors[2].click();
    expect(run.reward()).toBe('chest');
    run.proceed();
    fixture.detectChanges();
    expect(doors[2].disabled).toBe(true);
    expect(doors[0].style.left).toBe('244px');
    doors[0].click();
    expect(run.reward()).toBe('skill');
    expect(run.screen()).toBe('choose');
    fixture.destroy();
  });
});
