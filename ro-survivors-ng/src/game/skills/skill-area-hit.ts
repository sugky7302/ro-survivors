/** 技能區域命中與命中狀態的共用輔助，供專屬施放處理器與戰鬥執行期使用。 */
import type { SkillHitFlags } from './skill-specs.schema';
import { skillCastVolume } from './battle-skill-audio';
import type { SkillArea, SkillHitGroup } from './skill-host-values';
import type { SkillExecutionHost, SkillPoint } from './skill-execution-host';

/** 保存衍生技能的範圍、傷害與共用的施放浮字標記。 */
export interface SkillAreaHit extends SkillArea {
  readonly skillId: string;
  readonly rawDamage: number;
  readonly element: string;
  readonly hitFlags?: SkillHitFlags;
  readonly numberSeries?: SkillHitGroup;
}

export function hitSkillArea(host: SkillExecutionHost, area: SkillAreaHit, part: string): void {
  for (const enemy of host.findEnemiesInRadius(area.x, area.y, area.radius)) {
    host.dealDirectDamage({
      targetId: enemy.id,
      rawDamage: area.rawDamage,
      skillId: area.skillId,
      part,
      isBasic: false,
      element: area.element,
      hitFlags: area.hitFlags,
      fromX: area.x,
      fromY: area.y,
    });
  }
}


export function applyHitStatusInRadius(
  host: SkillExecutionHost, x: number, y: number, radius: number, skillId: string, flags: SkillHitFlags,
): void {
  for (const target of host.findEnemiesInRadius(x, y, radius)) {
    host.applyHitStatus?.(target.id, skillId, flags, x, y);
  }
}


/** @2808060：沿直線搜尋目標，依每個目標的距離計算飛行時間。 */
export function fireSkillLine(
  host: SkillExecutionHost,
  area: Omit<SkillAreaHit, 'radius'>,
  direction: SkillPoint,
  length: number,
  part: 'Sharp Shooting' | 'Retreat',
): void {
  const width = 34;
  host.emitFx(area.x + direction.x * length / 2, area.y + direction.y * length / 2,
    length / 2, part === 'Retreat' ? 'fx_retreat_shot' : 'fx_sharp_shooting', length / 2.6);
  if (part === 'Retreat') {
    host.emitAreaFx?.({
      kind: 'line', x: area.x, y: area.y, angle: Math.atan2(direction.y, direction.x), radius: length, width,
    }, 'arrows');
  }
  for (const target of host.findEnemiesInRadius(
    area.x + direction.x * length / 2, area.y + direction.y * length / 2, length / 2 + width,
  )) {
    const dx = target.x - area.x;
    const dy = target.y - area.y;
    const forward = dx * direction.x + dy * direction.y;
    const sideways = Math.abs(-dx * direction.y + dy * direction.x);
    if (forward < 0 || forward > length || sideways > width) continue;
    const hitFlags = { ...area.hitFlags, knock: part === 'Retreat' ? area.hitFlags?.knock ?? 80 : 60 };
    if (part === 'Sharp Shooting' && !target.isBoss) hitFlags.critBonus = (hitFlags.critBonus ?? 0) + 0.25;
    host.scheduleAction(forward / 2.6, () => {
      if (host.findEnemyById && !host.findEnemyById(target.id)) return;
      host.dealDirectDamage({
        targetId: target.id, skillId: area.skillId, part, rawDamage: area.rawDamage,
        ...(area.numberSeries && { numberSeries: area.numberSeries }),
        isBasic: false, element: area.element, hitFlags, fromX: area.x, fromY: area.y,
      });
      if (part === 'Retreat') host.emitSfx('hit_arrow', skillCastVolume('hit_arrow', 0.4));
    });
  }
}
