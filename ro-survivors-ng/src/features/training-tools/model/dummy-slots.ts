import { MAX_TRAINING_DUMMIES } from './training-tools';

/** 地面平面中的世界座標或方向。 */
export interface TrainingPoint {
  readonly x: number;
  readonly y: number;
}

/** 從玩家前方一格開始，沿面向由近至遠、每列由左至右分配候選格。 */
export function planDummySlots(
  count: number,
  origin: TrainingPoint,
  facing: TrainingPoint,
  spacing: number,
): readonly TrainingPoint[] {
  const length = Math.hypot(facing.x, facing.y);
  if (!Number.isInteger(count) || count < 1 || count > MAX_TRAINING_DUMMIES ||
    !Number.isFinite(origin.x) || !Number.isFinite(origin.y) ||
    !Number.isFinite(length) || length === 0 || !Number.isFinite(spacing) || spacing <= 0) return [];

  const forwardX = facing.x / length;
  const forwardY = facing.y / length;
  const columns = Math.ceil(Math.sqrt(count));
  const slots = Array.from({ length: count }, (_, index) => {
    const depth = (1 + Math.floor(index / columns)) * spacing;
    const lateral = (index % columns - (columns - 1) / 2) * spacing;
    return {
      x: origin.x + depth * forwardX - lateral * forwardY,
      y: origin.y + depth * forwardY + lateral * forwardX,
    };
  });
  return slots.every(({ x, y }) => Number.isFinite(x) && Number.isFinite(y)) ? slots : [];
}
