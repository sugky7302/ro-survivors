/** 忍者分身的固定落點與單局時間。死亡後只保留淡出所需的畫面資料。 */
export interface MirrorImage {
  readonly x: number;
  readonly y: number;
  readonly facingX: number;
  readonly facingY: number;
  readonly startedMs: number;
  readonly maxHp: number;
  hp: number;
  expiresMs: number;
  flashUntilMs: number;
}

/** 以施放時的面向及生命計算分身。朝向為零時採面向鏡頭的預設方向。 */
export function createMirrorImage(x: number, y: number, dx: number, dy: number, hp: number, now: number, durationMs: number): MirrorImage {
  const length = Math.hypot(dx, dy);
  const facingX = length ? dx / length : 0;
  const facingY = length ? dy / length : 1;
  return {
    x: x - facingX * 18, y: y - facingY * 18, facingX, facingY,
    hp, maxHp: hp, startedMs: now, expiresMs: now + durationMs, flashUntilMs: 0,
  };
}

/** 分身失效後立即停止吸引敵人，淡出期間仍可重新施放。 */
export function activeMirror(image: MirrorImage | undefined, now: number): image is MirrorImage {
  return !!image && image.hp > 0 && now < image.expiresMs;
}

/** 怪物直接消耗分身生命，不觸發玩家受擊、迴避或裝備效果。 */
export function hitMirror(image: MirrorImage, damage: number, now: number): void {
  if (!activeMirror(image, now)) return;
  image.hp = Math.max(0, image.hp - Math.max(0, damage));
  image.flashUntilMs = now + 120;
  if (!image.hp) image.expiresMs = now;
}

/** 只恢復仍有效且時間、座標與生命皆合法的單機分身。 */
export function restoreMirror(value: MirrorImage | undefined, now: number): MirrorImage | undefined {
  if (!value || ![value.x, value.y, value.facingX, value.facingY, value.hp, value.maxHp,
    value.startedMs, value.expiresMs, value.flashUntilMs].every(Number.isFinite) ||
    value.hp > value.maxHp || value.startedMs > now || !activeMirror(value, now)) return;
  return { ...value };
}
