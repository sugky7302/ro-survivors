import { TestBed } from '@angular/core/testing';
import { describe, expect, it, vi } from 'vitest';
import type { BattleState } from '@game';
import { RoomCooldownComponent } from './room-cooldown.component';

/** 提供同一個技能槽的連續戰況，未指定欄位沿用正常的個人冷卻。 */
type Skill = BattleState['player']['skills'][number];

/** 以實際 Angular 輸入送出不可變畫格，讓測試涵蓋技能更換與同幀重新施放。 */
function cooldownFixture() {
  const fixture = TestBed.createComponent(RoomCooldownComponent);
  const root: HTMLElement = fixture.nativeElement;
  /** 送出一幀冷卻取樣。省略剩餘時間代表該格沒有技能。 */
  function frame(cooldownMs?: number, changes: Partial<Skill> = {}): void {
    const skill: Skill | undefined = cooldownMs === undefined ? undefined : {
      id: 'coldbolt', level: 1, isBasic: false, cooldownMs, maxCooldownMs: 2000, casts: 1,
      mods: { dmg: 0, cd: 0, area: 0, reach: 0, count: 0, targets: 0, pierce: 0, speed: 0, duration: 0, effect: 0 },
      history: [], ...changes,
    };
    fixture.componentRef.setInput('skill', skill);
    fixture.detectChanges();
  }
  /** 模擬宿主提供共用冷卻，不借用技能的詠唱或動作時間。 */
  function gcd(ms: number, total: number): void {
    fixture.componentRef.setInput('gcdMs', ms);
    fixture.componentRef.setInput('gcdTotalMs', total);
    fixture.detectChanges();
  }
  return { fixture, root, frame, gcd };
}

describe('房間技能冷卻遮罩', () => {
  it('依剩餘比例順時針揭開圖示，第一秒以上取整，最後一秒保留十分位', () => {
    const { root, frame } = cooldownFixture();
    frame(2500);
    expect(root.querySelector('em')?.style.getPropertyValue('--elapsed')).toBe('0turn');
    frame(1500);
    expect(root.querySelector('em')?.style.getPropertyValue('--elapsed')).toBe('0.25turn');
    for (const [ms, label] of [
      [2000, '2'], [1001, '2'], [1000, '1.0'], [901, '0.9'], [900, '0.9'],
      [101, '0.1'], [100, '0.1'], [1, '0.1'], [0.01, '0.1'],
    ] as const) {
      frame(ms);
      expect(root.querySelector('em')?.textContent).toBe(label);
    }
    frame(0);
    expect(root.querySelector('em')).toBeNull();
  });

  it('等待目標與詠唱不畫黑扇，也不啟動共用冷卻', () => {
    const { root, frame } = cooldownFixture();
    frame(150, { retrying: true });
    expect(root.querySelector('em, .gcd')).toBeNull();
    frame(0, { castingMs: 700, castingTotalMs: 1000 });
    expect(root.querySelector('em, .gcd')).toBeNull();
    frame(150, { retrying: false });
    expect(root.querySelector('em')?.textContent).toBe('0.2');
    expect(root.querySelector('.gcd')).toBeNull();
  });

  it('共用冷卻只移動白線，零總長或空格時不顯示', () => {
    const { root, frame, gcd } = cooldownFixture();
    frame(0);
    gcd(500, 500);
    expect(root.querySelector<HTMLElement>('.gcd')?.style.getPropertyValue('--remaining')).toBe('1');
    gcd(100, 500);
    expect(root.querySelector<HTMLElement>('.gcd')?.style.getPropertyValue('--remaining')).toBe('0.2');
    expect(root.querySelector('em')).toBeNull();
    gcd(100, 0);
    expect(root.querySelector('.gcd')).toBeNull();
    gcd(0, 500);
    expect(root.querySelector('.gcd')).toBeNull();
    frame();
    gcd(100, 500);
    expect(root.querySelector('.gcd')).toBeNull();
    expect(root.matches('.ready-a, .ready-b')).toBe(false);
  });

  it('正常就緒只閃一次，下一次出手不再閃，動畫結束移除標記', () => {
    const { root, frame, fixture } = cooldownFixture();
    frame(50);
    expect(root.matches('.ready-a, .ready-b')).toBe(false);
    frame(0);
    expect(root.classList.contains('ready-a')).toBe(true);
    frame(0);
    frame(1900, { casts: 2 });
    expect(root.classList.contains('ready-a')).toBe(true);
    root.dispatchEvent(new Event('animationend'));
    fixture.detectChanges();
    expect(root.matches('.ready-a, .ready-b')).toBe(false);
    frame(1800, { casts: 2 });
    expect(root.matches('.ready-a, .ready-b')).toBe(false);
  });

  it('同一幀結束又進入新冷卻時仍亮框，短時間連續觸發會輪替動畫', () => {
    const { root, frame } = cooldownFixture();
    frame(90);
    frame(1980, { casts: 2 });
    expect(root.classList.contains('ready-a')).toBe(true);
    expect(root.querySelector('em')?.textContent).toBe('2');
    frame(1970, { casts: 3 });
    expect(root.classList.contains('ready-b')).toBe(true);
    frame(2100, { casts: 3, maxCooldownMs: 2200 });
    expect(root.classList.contains('ready-b')).toBe(true);
  });

  it('掛載、換技能、清空再裝回與新場次歸零都不誤閃', () => {
    const { root, frame } = cooldownFixture();
    frame(0);
    expect(root.matches('.ready-a, .ready-b')).toBe(false);
    frame(90);
    frame(0, { id: 'firebolt', casts: 3 });
    expect(root.matches('.ready-a, .ready-b')).toBe(false);
    frame(45);
    frame();
    frame(0);
    expect(root.matches('.ready-a, .ready-b')).toBe(false);
    frame(50);
    frame(0, { casts: 0 });
    expect(root.matches('.ready-a, .ready-b')).toBe(false);
  });

  it('沒有新畫格時，經過真實時間也不修改剩餘比例或宣告就緒', () => {
    const { root, frame, fixture } = cooldownFixture();
    frame(900);
    vi.useFakeTimers();
    try {
      vi.advanceTimersByTime(5000);
      fixture.detectChanges();
      expect(root.querySelector('em')?.textContent).toBe('0.9');
      expect(root.querySelector('em')?.style.getPropertyValue('--elapsed')).toBe('0.55turn');
      expect(root.matches('.ready-a, .ready-b')).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
