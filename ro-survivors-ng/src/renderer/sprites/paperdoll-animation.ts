import type { SpriteData } from '../resources/sprite.types';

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

/** 判斷紙娃娃動作是否為普攻或施法。 */
export function isPaperdollCombatAction(action: string): boolean {
  return action === 'attack' || action === 'attack2' || action === 'attack3' || action === 'cast';
}

/** 當指定方向至少有兩個可見且不同的身體姿勢時，才可播放戰鬥動作。 */
export function hasPaperdollCombatMotion(data: SpriteData, action: string, direction: number): boolean {
  const dirs = data.actions[action]?.dirs;
  if (!dirs?.length) return false;

  const dir = ((direction % dirs.length) + dirs.length) % dirs.length;
  let firstFrame: number | undefined;
  let firstX = 0;
  let firstY = 0;
  for (const entry of dirs[dir] ?? []) {
    const frame = typeof entry === 'number' ? entry : entry[0];
    if (!data.frames[frame]) continue;
    const x = typeof entry === 'number' ? 0 : entry[1] ?? 0;
    const y = typeof entry === 'number' ? 0 : entry[2] ?? 0;
    if (firstFrame === undefined) {
      firstFrame = frame;
      firstX = x;
      firstY = y;
    } else if (frame !== firstFrame || x !== firstX || y !== firstY) {
      return true;
    }
  }
  return false;
}

/** soul_linker yl / eN 將世界向量換回鏡頭座標，再查八方向圖集。 */
export function paperdollDirection(x: number, y: number, yaw = 0): number {
  if (x === 0 && y === 0) return 0;
  const octant = Math.round((Math.atan2(y, x) + yaw) / (Math.PI / 4));
  return ((octant + 6) % 8 + 8) % 8;
}

/** 追蹤單一角色動作的起始時間。 */
export class PaperdollAnimationClock {
  private action = '';
  private startedAt = 0;

  /** 切換動作或重播時歸零，回傳非負毫秒數。 */
  elapsed(action: string, now: number, restart = false): number {
    if (action !== this.action || restart) {
      this.action = action;
      this.startedAt = now;
    }
    return Math.max(0, now - this.startedAt);
  }
}
