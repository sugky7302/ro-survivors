import type { SpriteData } from './palette-swapper';

/** 原作角色的步行循環及施放動作長度。soul_linker cJ.update、cJ.pose。 */
export const PAPERDOLL_WALK_CYCLE_MS = 700 / 1.3 * 0.85;
export const PAPERDOLL_CAST_CYCLE_MS = 350;

/** 依當前動作開始後的時間選擇影格。一次性動作停在最後一格。 */
export function paperdollAnimationFrame(
  data: SpriteData,
  action: string,
  direction: number,
  elapsedMs: number,
  durationMs?: number,
  loop = true,
): number {
  const animation = data.actions[action] ?? data.actions['idle'];
  if (!animation?.dirs.length) return 0;
  const directionIndex = ((direction % animation.dirs.length) + animation.dirs.length) % animation.dirs.length;
  const count = animation.dirs[directionIndex]?.length ?? 0;
  if (!count || action === 'idle' || action === 'sit') return 0;

  const frameMs = Math.max(1, durationMs === undefined ? animation.delay : durationMs / count);
  const frame = Math.floor(Math.max(0, elapsedMs) / frameMs);
  return loop ? frame % count : Math.min(frame, count - 1);
}

/** soul_linker yl / eN 將世界向量換回鏡頭座標，再查八方向圖集。 */
export function paperdollDirection(x: number, y: number, yaw = 0): number {
  if (x === 0 && y === 0) return 0;
  const octant = Math.round((Math.atan2(y, x) + yaw) / (Math.PI / 4));
  return ((octant + 6) % 8 + 8) % 8;
}

export class PaperdollAnimationClock {
  private action = '';
  private startedAt = 0;

  elapsed(action: string, now: number, restart = false): number {
    if (action !== this.action || restart) {
      this.action = action;
      this.startedAt = now;
    }
    return Math.max(0, now - this.startedAt);
  }
}
