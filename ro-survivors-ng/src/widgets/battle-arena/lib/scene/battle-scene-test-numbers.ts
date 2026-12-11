import type { BattleSceneDamageNumberOptions } from './battle-scene-damage-numbers';

/** 提供場景測試可獨立建立與釋放的浮字替身。 */
export const testDamageNumberOptions: BattleSceneDamageNumberOptions = {
  color: () => '#ffffff',
  create: () => ({
    ready: Promise.resolve(),
    applySettings: () => undefined,
    add: () => undefined,
    addEcho: () => undefined,
    update: () => undefined,
    drawCritical: () => undefined,
    drawTotals: () => undefined,
    clearNoticeY: (_x, y) => y,
    clearNumbers: () => undefined,
    dispose: () => undefined,
  }),
};
