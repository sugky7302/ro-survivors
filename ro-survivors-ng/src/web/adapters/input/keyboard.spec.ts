import { describe, expect, it } from 'vitest';
import { KEY_BINDINGS, keyAction } from './keyboard';

describe('keyboard 對應', () => {
  it('WASD 對應移動', () => {
    expect(keyAction('KeyW')).toBe('moveUp');
    expect(keyAction('KeyS')).toBe('moveDown');
    expect(keyAction('KeyA')).toBe('moveLeft');
    expect(keyAction('KeyD')).toBe('moveRight');
  });

  it('方向鍵同樣對應移動', () => {
    expect(keyAction('ArrowUp')).toBe('moveUp');
    expect(keyAction('ArrowLeft')).toBe('moveLeft');
  });

  it('Q/E 對應轉鏡頭，Esc/M/Enter 對應功能鍵', () => {
    expect(keyAction('KeyQ')).toBe('rotateLeft');
    expect(keyAction('KeyE')).toBe('rotateRight');
    expect(keyAction('Escape')).toBe('pause');
    expect(keyAction('KeyM')).toBe('mute');
    expect(keyAction('Enter')).toBe('confirm');
    expect(keyAction('Space')).toBe('confirm');
  });

  it('未綁定的按鍵回傳 undefined', () => {
    expect(keyAction('KeyZ')).toBeUndefined();
  });

  it('綁定表涵蓋原作提示的按鍵', () => {
    for (const code of ['KeyW', 'KeyA', 'KeyS', 'KeyD', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight', 'KeyQ', 'KeyE', 'Escape', 'KeyM', 'Enter']) {
      expect(KEY_BINDINGS[code]).toBeDefined();
    }
  });
});
