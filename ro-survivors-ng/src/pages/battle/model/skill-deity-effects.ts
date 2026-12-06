/** 技能神祇的施放效果。來源：soul_linker-JI7_ZzFw.js。 */
import type { SkillHitFlags } from './data/skill-specs.data';
import type { SkillExecutionHost } from './skill-execution-host';

interface DeityArea {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly skillId: string;
  readonly rawDamage: number;
  readonly element: string;
  readonly hitFlags?: SkillHitFlags;
}

export function hitDeityArea(host: SkillExecutionHost, area: DeityArea, part: string): void {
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

/** @2979477、@2982113：散布技能在最後一次脈衝後開始神祇效果。 */
export function endDeityScatter(
  host: SkillExecutionHost,
  area: DeityArea,
  tickRadius: number,
  pulses: number,
  delayMs: number,
  rank: number,
): void {
  switch (area.skillId) {
    case 'arrow_rain': {
      // iy=4，ly=.4，wk(rank)=.5+.05*(rank-1)，y7=.6。
      const field = {
        ...area,
        radius: area.radius + tickRadius,
        rawDamage: area.rawDamage * (0.5 + 0.05 * (rank - 1)),
        hitFlags: { ...area.hitFlags, knock: 0, slow: 0.5, slowTime: 0.6 },
      };
      host.scheduleAction(delayMs, () => host.emitFx(field.x, field.y, field.radius, 'fx_arrow_field', 4000));
      for (let pulse = 1; pulse <= 10; pulse++) {
        host.scheduleAction(delayMs + pulse * 400, () => hitDeityArea(host, field, 'Campo de flechas'));
      }
      break;
    }
    case 'thunderstorm': {
      // nT(rank)=.15+.01*(rank-1)，依本次施放的總脈衝數放大。
      host.scheduleAction(delayMs, () => {
        host.emitFx(area.x, area.y, area.radius, 'fx_lord_of_vermilion', 450);
        hitDeityArea(host, {
          ...area,
          rawDamage: area.rawDamage * (0.15 + 0.01 * (rank - 1)) * pulses,
          hitFlags: { ...area.hitFlags, knock: 180 },
        }, 'Lord of Vermilion');
      });
      break;
    }
  }
}

/** @2989995：Coluceo 重複兩次脈衝，脈衝中心跟隨玩家。 */
export function scheduleColuceo(
  host: SkillExecutionHost,
  area: DeityArea,
  healAmount: number,
  rank: number,
): void {
  for (const delayMs of [1000, 2000]) {
    host.scheduleAction(delayMs, () => {
      const { x, y } = host.readPlayerPosition?.() ?? area;
      host.healPlayer(healAmount * 0.3);
      host.emitFx(x, y, area.radius, 'fx_coluceo', 500);
      hitDeityArea(host, { ...area, x, y, rawDamage: area.rawDamage * (0.5 + 0.05 * (rank - 1)) }, 'Coluceo');
    });
  }
}

/** @2990395：Judex 以 Holy Light 的落點為中心，持續兩秒。 */
export function scheduleJudex(host: SkillExecutionHost, area: DeityArea, rank: number): void {
  const column = { ...area, radius: Math.max(60, area.radius), rawDamage: area.rawDamage * (0.25 + 0.03 * (rank - 1)) };
  host.scheduleAction(100, () => host.emitFx(column.x, column.y, column.radius, 'fx_judex', 2000));
  for (const pulse of [500, 1000, 1500, 2000]) {
    host.scheduleAction(100 + pulse, () => hitDeityArea(host, column, 'Judex'));
  }
}
