/** 由技能轉接層提供的世界座標。 */
interface AreaPoint {
  readonly x: number;
  readonly y: number;
}

/** 依技能和施放方向計算區域中心。 */
export function resolveSkillZoneCenter(
  skillId: string,
  areaMultiplier: number,
  target: AreaPoint,
  radius: number,
  count: number,
  index: number,
  origin: AreaPoint,
): AreaPoint {
  const facing = Math.atan2(target.y - origin.y, target.x - origin.x);
  switch (skillId) {
    case 'fire_wall': {
      // 原作 jf：火牆沿施放方向的垂直線排列。
      const offset = (index - (count - 1) / 2) * 61.2 * areaMultiplier;
      return { x: target.x - Math.sin(facing) * offset, y: target.y + Math.cos(facing) * offset * 0.75 };
    }
    case 'caltrops': {
      if (index === 0) return target;
      const gap = radius * 34 / 28;
      const distance = Math.max(gap, (count - 1) * gap / (Math.PI * 2));
      const angle = facing + (index - 1) / (count - 1) * Math.PI * 2;
      return { x: target.x + Math.cos(angle) * distance, y: target.y + Math.sin(angle) * distance * 0.75 };
    }
    default: {
      const angle = index / count * Math.PI * 2;
      const distance = count === 1 ? 0 : radius * 0.65;
      return { x: target.x + Math.cos(angle) * distance, y: target.y + Math.sin(angle) * distance };
    }
  }
}
