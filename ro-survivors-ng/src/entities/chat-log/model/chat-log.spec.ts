import { TestBed } from '@angular/core/testing';
import { expect, it } from 'vitest';
import { createBrowserStorage, LOCAL_STORAGE_PORT } from '@shared/lib/storage';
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
