/** 樓層模式固定種子抽卡（原作 Xz.offerCard 的 `sw` 與 mulberry32 `GT`）。
 * 來源：main-B5fPZH1M.js
 * - `offerCard(e=0,t=0){this.preset&&sw((this.g.seed^Math.imul(t,2654435761))>>>0);…}`
 * - `function GT(a){let e=a>>>0;return()=>{e=e+1831565813>>>0;let t=e;
 *    return t=Math.imul(t^t>>>15,t|1),t^=t+Math.imul(t^t>>>7,t|61),((t^t>>>14)>>>0)/4294967296}}`
 */

const MULBERRY32_STEP = 1831565813; // 0x6D2B79F5
const KNUTH_GOLDEN = 2654435761; // 0x9E3779B9

/** 可在同一模擬步保存位置的戰鬥亂數流。 */
export type BattleRandom = (() => number) & {
  readonly capture?: () => { readonly mode: 'mulberry32' | 'lcg'; readonly state: number };
};

/** 原作 `GT`：mulberry32 種子 RNG，續玩可從已保存的內部狀態建立。 */
export function createMulberry32(seed: number): BattleRandom {
  let state = seed >>> 0;
  const next = () => {
    state = (state + MULBERRY32_STEP) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Object.assign(next, { capture: () => ({ mode: 'mulberry32' as const, state }) });
}

/** 保留既有戰鬥頁及塔樓重播的線性亂數序列。 */
export function createBattleReplayRng(seed: number): BattleRandom {
  let state = seed >>> 0;
  const next = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  return Object.assign(next, { capture: () => ({ mode: 'lcg' as const, state }) });
}

/** 原作 `(this.g.seed ^ Math.imul(t, 2654435761)) >>> 0`：樓層 t 的固定抽卡種子。 */
export function towerFloorCardSeed(baseSeed: number, floor: number): number {
  return (baseSeed ^ Math.imul(floor, KNUTH_GOLDEN)) >>> 0;
}
