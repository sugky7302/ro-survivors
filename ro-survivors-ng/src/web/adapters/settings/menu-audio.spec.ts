import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { DEFAULT_PREFERENCES, PlayerPreferencesRepository } from '@web/adapters/player-settings';
import { GameAudio } from '@web/adapters/audio';
import { MenuAudio } from './menu-audio';

import { afterEach, describe, expect, it, vi } from 'vitest';

describe('MenuAudio 的按鈕音效', () => {
  let panel: HTMLElement;

  afterEach(() => {
    panel?.remove();
    vi.restoreAllMocks();
  });

  it('在事件被視窗攔截前，為每種可操作控制項播放一次 tick', () => {
    const tick = vi.spyOn(GameAudio.prototype, 'tick').mockImplementation(() => undefined);
    TestBed.configureTestingModule({ providers: [{
      provide: PlayerPreferencesRepository,
      useValue: { preferences: signal(DEFAULT_PREFERENCES) },
    }] });
    TestBed.inject(MenuAudio);
    panel = document.createElement('dialog');
    panel.setAttribute('open', '');
    panel.innerHTML = `
      <button role="tab" id="tab"><span>狀態</span></button>
      <div role="switch" id="switch" aria-checked="false"></div>
      <label id="label">音效 <input type="checkbox" id="checkbox"></label>
      <div data-ui-click id="gear"><button id="equip">裝備</button></div>
      <button class="pk-card" id="card"><span>狂擊</span></button>
      <div id="skillbar"><button id="skill">技能</button></div>
      <button data-nosound id="touch">觸控暫停</button>
      <button disabled id="disabled">停用</button>
      <button aria-disabled="true" id="pending">等待</button>
      <div id="backdrop">背景</div>
    `;
    panel.addEventListener('click', (event) => event.stopPropagation());
    document.body.appendChild(panel);

    const click = (selector: string) => panel.querySelector<HTMLElement>(selector)!.click();
    for (const [index, selector] of ['#tab span', '#switch', '#label', '#gear', '#equip', '#card span'].entries()) {
      click(selector);
      expect(tick).toHaveBeenCalledTimes(index + 1);
    }
    for (const selector of ['#skill', '#touch', '#disabled', '#pending', '#backdrop']) click(selector);
    expect(tick).toHaveBeenCalledTimes(6);
  });
});
