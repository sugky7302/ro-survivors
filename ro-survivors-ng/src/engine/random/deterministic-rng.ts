const MULBERRY32_STEP = 1831565813;

/** 可呼叫的亂數流。支援 capture 時可保存下一次取樣前的狀態。 */
export type RandomStream = (() => number) & {
  readonly capture?: () => { readonly mode: 'mulberry32' | 'lcg'; readonly state: number };
};

/** 原作 `GT`：mulberry32 種子 RNG，續玩可從已保存的內部狀態建立。 */
export function createMulberry32(seed: number): RandomStream {
  let state = seed >>> 0;
  /** 推進一次內部狀態，回傳大於等於零且小於一的值。 */
  const next = () => {
    state = (state + MULBERRY32_STEP) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return Object.assign(next, { capture: () => ({ mode: 'mulberry32' as const, state }) });
}

/** 以種子或已保存狀態建立 32 位元線性同餘亂數流。 */
export function createLcg(seed: number): RandomStream {
  let state = seed >>> 0;
  /** 推進一次內部狀態，回傳大於等於零且小於一的值。 */
  const next = () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 4294967296;
  };
  return Object.assign(next, { capture: () => ({ mode: 'lcg' as const, state }) });
}
