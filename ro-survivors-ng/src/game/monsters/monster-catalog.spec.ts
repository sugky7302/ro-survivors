import { describe, expect, it } from 'vitest';
import { getMonster } from './monsters.rules';

// 原作 soul_linker-JI7_ZzFw.js 以 Q({...}) 登錄 141 種怪物。
// 第 122 批發現擷取時漏掉以下 4 種，這裡防止再次遺漏。
describe('怪物目錄', () => {
  it.each([
    ['kraken', 'mvp', 280_000],
    ['baphomet', 'mvp', 60_000],
    ['goblin_steam', 'normal', 5080],
    ['goblin_king_t', 'mvp', 10_000_000],
  ] as const)('包含原作的 %s', (id, tier, hp) => {
    const def = getMonster(id);
    expect(def?.id).toBe(id);
    expect(def?.tier).toBe(tier);
    expect(def?.hp).toBe(hp);
  });
});
