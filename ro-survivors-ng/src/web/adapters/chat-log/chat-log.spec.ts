import { TestBed } from '@angular/core/testing';
import { expect, it } from 'vitest';
import { createBrowserStorage, LOCAL_STORAGE_PORT } from '@web/adapters/storage';
import { ChatChannel, ChatLog } from './chat-log';

/** 建立獨立的聊天紀錄及設定。 */
function setup(): ChatLog {
  sessionStorage.clear();
  TestBed.configureTestingModule({ providers: [{ provide: LOCAL_STORAGE_PORT, useValue: createBrowserStorage(() => sessionStorage) }] });
  return TestBed.inject(ChatLog);
}

it('分流並限制各頻道 200 行，收合時保留未讀', () => {
  const chat = setup();
  chat.setMobile(true);
  for (let i = 0; i < 205; i++) chat.general(`${i}`);
  chat.system('chat.system.chest');
  expect(chat.unread()).toMatchObject({ general: 200, system: 1 });
  chat.collapse(false);
  chat.select(ChatChannel.General);
  expect(chat.linesForTab()).toHaveLength(200);
  expect(chat.linesForTab()[0]?.text).toBe('5');
  chat.select(ChatChannel.System);
  expect(chat.linesForTab()).toMatchObject([{ key: 'chat.system.chest' }]);
});

it('合併同目標的傷害並限制發布頻率；戰鬥篩選只影響顯示', () => {
  const chat = setup();
  chat.select(ChatChannel.Battle);
  for (let i = 0; i < 300; i++) chat.combat('dealt', 'chat.combat.dealt', 'same', { target: 'poring' }, 10);
  expect(chat.linesForTab()).toHaveLength(0);
  chat.flush(0);
  expect(chat.linesForTab()[0]?.args).toMatchObject({ count: 300, amount: 3000 });
  chat.combat('received', 'chat.combat.received', 'poring', { target: 'poring' }, 9);
  chat.flush(99);
  expect(chat.linesForTab()).toHaveLength(1);
  chat.flush(100);
  expect(chat.linesForTab()).toHaveLength(2);
  chat.filter('dealt');
  expect(chat.linesForTab()).toMatchObject([{ category: 'received' }]);
  chat.filter('dealt');
  expect(chat.linesForTab()).toHaveLength(2);
});

it('三段高度循環、拖曳尺寸夾在範圍內並寫入本機設定', () => {
  const chat = setup();
  const seen = [chat.viewHeight()];
  for (let i = 0; i < 3; i++) {
    chat.resize();
    seen.push(chat.viewHeight());
  }
  expect(seen).toEqual([190, 280, 120, 190]);

  chat.resizeTo(420, 260);
  expect(chat.viewWidth()).toBe(420);
  expect(chat.viewHeight()).toBe(260);

  // 超出範圍會被夾住。
  chat.resizeTo(10, 9999);
  expect(chat.viewWidth()).toBe(300);
  expect(chat.viewHeight()).toBe(420);

  // 重新載入後保留（同一份 storage）。
  const again = TestBed.inject(ChatLog);
  expect(again.viewWidth()).toBe(300);
  expect(again.viewHeight()).toBe(420);

  // 按 ↕ 回到三段高度模式。
  again.resize();
  expect(again.preferences().heightPx).toBeNull();
});

it('未讀只算新訊息、切到分頁就歸零，徽章上限 99+', () => {
  const chat = setup();
  chat.collapse(true);
  for (let i = 0; i < 150; i++) chat.general(`${i}`);
  expect(chat.unreadBadge().general).toBe('99+');
  expect(chat.unreadBadge().all).toBe('99+');
  chat.collapse(false);
  expect(chat.unreadBadge().all).toBe('0');
  chat.general('after');
  expect(chat.unreadBadge().general).toBe('0');
  chat.collapse(true);
  for (let i = 0; i < 3; i++) chat.general(`more ${i}`);
  expect(chat.unreadBadge().general).toBe('3');
  chat.collapse(false);
  chat.select(ChatChannel.General);
  expect(chat.unreadBadge().general).toBe('0');
});
