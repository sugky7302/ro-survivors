import assert from 'node:assert/strict';
import { registerHooks } from 'node:module';

// 在匯入基準工具前攔截 ESM 與 CommonJS，涵蓋轉匯及外部套件引入的間接依賴。
const forbidden = /(?:^|\/)(?:@angular\/|three(?:\/|$))/;
const attempted = [];
registerHooks({
  /** 同時檢查套件名稱與解析後的路徑，避免別名藏起畫面依賴。 */
  resolve(specifier, context, nextResolve) {
    const result = nextResolve(specifier, context);
    if (forbidden.test(specifier) || forbidden.test(result.url)) {
      attempted.push([context.parentURL, specifier]);
      throw new Error('無畫面戰鬥禁止載入 ' + specifier + '，來源為 ' + context.parentURL);
    }
    return result;
  },
});

const { verifyBattleArenaBaseline } = await import('./battle-arena-baseline.mjs');
await verifyBattleArenaBaseline();
// 即使外部套件自行捕捉載入錯誤，測試仍須指出違規來源。
assert.deepEqual(attempted, []);
