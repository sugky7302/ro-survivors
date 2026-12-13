import type { SkillFalconTiming } from './skill-host-values';

/** 一次獵鷹飛行各階段的時間。每次俯衝在各段停留時間的起點命中。 */
export type FalconTiming = SkillFalconTiming;

export type { FalconFlightEvent } from '../events/skills';

export const FALCON_RETURN_MS = 380;
export const BLITZ_DIVE_INTERVAL_MS = 140;
export const BLITZ_DEADLY_FLIGHT: FalconTiming = { outMs: 200, stayMs: 220, dives: 1 };
export const BLITZ_AUTO_FLIGHT: FalconTiming = { outMs: 120, stayMs: 160, dives: 1 };
export const DETECTING_FLIGHT: FalconTiming = { outMs: 260, stayMs: 200, dives: 1 };

/** 同次閃電衝擊的額外獵鷹依序晚 50 毫秒抵達。 */
export function blitzFlight(index: number): FalconTiming {
  return { outMs: 150 + index * 50, stayMs: 3 * BLITZ_DIVE_INTERVAL_MS, dives: 3 };
}
