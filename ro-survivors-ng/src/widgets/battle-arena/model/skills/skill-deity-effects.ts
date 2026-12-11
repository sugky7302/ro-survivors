/** 技能神祇的施放效果。來源：soul_linker-JI7_ZzFw.js。 */
import { deityScale, type SkillHitFlags } from '@entities/skill';
import { skillCastVolume, thunderstormImpactSound } from '../battle-skill-audio';
import type { DamageNumberSeries } from '../battle-state';
import { createDamageNumberSeries, type SkillExecutionHost, type SkillPoint, type SkillTargetRef } from './skill-execution-host';
import { compareTargetPriority } from '../combat/target-priority';

/** 原作 U9 逐幀套用緩速（30 fps）。原作以 FX 每幀回呼，非固定 150 ms 脈衝。 */
export const CART_DUST_SLOW_FRAME_MS = 33;

/** 保存衍生技能的範圍、傷害與共用的施放浮字標記。 */
interface DeityArea {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly skillId: string;
  readonly rawDamage: number;
  readonly element: string;
  readonly hitFlags?: SkillHitFlags;
  readonly numberSeries?: DamageNumberSeries;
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
        if (host.findEnemiesInRadius(area.x, area.y, area.radius).length > 0) {
          const { sound, volume, limit } = thunderstormImpactSound(pulses);
          host.emitSfx(sound, volume, limit);
        }
        hitDeityArea(host, {
          ...area,
          rawDamage: area.rawDamage * deityScale('thunderstorm', rank) * pulses,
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


export function applyDeityStatusInRadius(
  host: SkillExecutionHost, x: number, y: number, radius: number, skillId: string, flags: SkillHitFlags,
): void {
  for (const target of host.findEnemiesInRadius(x, y, radius)) {
    host.applyDeityStatus?.(target.id, skillId, flags, x, y);
  }
}

/** @2996759：水池結束後，光樹每秒治療並向附近敵人發射光線。 */
export function scheduleEpiclesis(
  host: SkillExecutionHost, area: DeityArea, startMs: number, durationFactor: number,
  heal: number, targets: number, rank: number,
): void {
  const durationMs = 5000 * durationFactor;
  host.scheduleAction(startMs, () => host.emitFx(area.x, area.y, area.radius, 'fx_epiclesis', durationMs));
  for (let pulse = 1000; pulse <= durationMs; pulse += 1000) {
    host.scheduleAction(startMs + pulse, () => {
      const player = host.readPlayerPosition?.() ?? { x: host.playerX, y: host.playerY };
      if (Math.hypot(player.x - area.x, player.y - area.y) <= area.radius * 1.3) host.healPlayer(heal);
      const enemies = host.findEnemiesInRadius(area.x, area.y, area.radius * 1.6)
        .filter((enemy) => !enemy.dead)
        .sort((a, b) => compareTargetPriority(a, b)
          || Math.hypot(a.x - area.x, a.y - area.y) - Math.hypot(b.x - area.x, b.y - area.y))
        .slice(0, targets);
      for (const enemy of enemies) {
        host.scheduleAction(160, () => host.dealDirectDamage({
          targetId: enemy.id, skillId: area.skillId, part: 'Epiclesis', isBasic: false,
          element: area.element, hitFlags: area.hitFlags,
          rawDamage: area.rawDamage * (0.8 + 0.08 * (rank - 1)), fromX: area.x, fromY: area.y,
        }));
      }
    });
  }
}


/** @2808060：沿直線搜尋目標，依每個目標的距離計算飛行時間。 */
export function fireDeityLine(
  host: SkillExecutionHost,
  area: Omit<DeityArea, 'radius'>,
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

/** @2980726：雙重射擊第二發改由致命射擊取代。 */
export function fireSharpStrafe(
  host: SkillExecutionHost,
  targets: readonly SkillTargetRef[],
  damage: number,
  hitFlags: SkillHitFlags,
  flightMs: number,
): void {
  const origin = { x: host.playerX, y: host.playerY };
  const reach = targets.reduce((max, target) => Math.max(max, Math.hypot(target.x - origin.x, target.y - origin.y)), 0);
  const numberSeries = createDamageNumberSeries(host, Math.max(flightMs, 50 + (reach + 360) / 2.6));
  for (const [index, target] of targets.entries()) {
    host.emitFx(origin.x, origin.y, 0, index % 2 ? 'fx_double_strafe_right' : 'fx_double_strafe_left', flightMs, target);
    host.scheduleAction(flightMs, () => host.dealDirectDamage({
      targetId: target.id, skillId: 'double_strafe', rawDamage: damage,
      numberSeries,
      isBasic: false, element: 'neutral', hitFlags, fromX: origin.x, fromY: origin.y,
    }));
  }
  host.scheduleAction(50, () => {
    const start = host.readPlayerPosition?.() ?? origin;
    for (const target of targets) {
      const angle = Math.atan2(target.y - start.y, target.x - start.x);
      fireDeityLine(host, { ...start, skillId: 'double_strafe', element: 'neutral',
        rawDamage: damage * 0.6, hitFlags, numberSeries }, { x: Math.cos(angle), y: Math.sin(angle) },
      Math.hypot(target.x - start.x, target.y - start.y) + 360, 'Sharp Shooting');
    }
  });
}

/** @3011124：第一次落點後，向最遠的未命中敵人反彈兩次。 */
export function bounceCartRevolution(
  host: SkillExecutionHost, area: DeityArea, visited: Set<number>, bounce = 0,
): void {
  if (bounce >= 2) return;
  const target = host.findEnemiesInRadius(area.x, area.y, area.radius + 240)
    .filter((enemy) => !enemy.dead && !visited.has(enemy.id))
    .sort((a, b) => compareTargetPriority(a, b)
      || Math.hypot(b.x - area.x, b.y - area.y) - Math.hypot(a.x - area.x, a.y - area.y))[0];
  if (!target) return;
  host.scheduleAction(300, () => {
    const radius = area.radius * 0.75;
    const damage = area.rawDamage * (bounce === 0 ? 0.6 : 0.3);
    host.emitFx(target.x, target.y, radius, 'fx_cart_bounce', 450);
    for (const enemy of host.findEnemiesInRadius(target.x, target.y, radius)) {
      host.dealDirectDamage({
        targetId: enemy.id, skillId: 'cart_revolution', part: 'Rebote',
        rawDamage: damage * (visited.has(enemy.id) ? 0.5 : 1),
        ...(area.numberSeries && { numberSeries: area.numberSeries }),
        isBasic: false, element: area.element, hitFlags: { knock: 260 }, fromX: target.x, fromY: target.y,
      });
      visited.add(enemy.id);
    }
    visited.add(target.id);
    bounceCartRevolution(host, { ...area, x: target.x, y: target.y }, visited, bounce + 1);
  });
}

/** @3015378：神祇衝刺沿路只撞擊一次，並在終點留下震波與塵土。 */
export function startStampede(
  host: SkillExecutionHost, reachFactor: number, damageFactor: number, hitFlags: SkillHitFlags,
  onLand: () => void,
): boolean {
  const visited = new Set<number>();
  const trail: SkillPoint[] = [{ x: host.playerX, y: host.playerY }];
  const angle = Math.atan2(host.facingY, host.facingX);
  const dirX = Math.cos(angle);
  const dirY = Math.sin(angle);
  const rawDamage = 60 * damageFactor;
  const launched = host.startDeityDash?.({
    dirX, dirY, distance: 280 * reachFactor, durationMs: 260,
    onAdvance: (point) => {
      const last = trail.at(-1)!;
      if (Math.hypot(point.x - last.x, point.y - last.y) > 22) trail.push(point);
      const contacts = host.findEnemiesInRadius(point.x + dirX * 20, point.y + dirY * 20, 75)
        .filter((target) => !visited.has(target.id));
      for (const target of contacts) {
        visited.add(target.id);
        const side = Math.sign(dirX * (target.y - point.y) - dirY * (target.x - point.x)) || (host.rng() < 0.5 ? -1 : 1);
        host.dealDirectDamage({
          targetId: target.id, skillId: 'cart_rush', rawDamage, isBasic: false,
          element: 'neutral', hitFlags: { ...hitFlags, knock: 300 + (hitFlags.knock ?? 0) },
          fromX: target.x + dirY * side * 10, fromY: target.y - dirX * side * 10,
        });
      }
      if (contacts.length > 0) host.emitSfx('ef_hit2', skillCastVolume('ef_hit2', 0.4), 3);
    },
    onLand: (point) => {
      host.emitSfx('ef_magnumbreak', skillCastVolume('ef_magnumbreak', 0.45), 2);
      const center = { x: point.x + dirX * 34, y: point.y + dirY * 34 };
      host.emitFx(center.x, center.y, 110, 'fx_stampede', 450);
      hitDeityArea(host, { ...center, radius: 110, skillId: 'cart_rush',
        rawDamage: rawDamage * 0.6, element: 'neutral', hitFlags: { knock: 280 } }, 'Estampida');
      applyDeityStatusInRadius(host, point.x, point.y, 180, 'cart_rush', { stun: 1 });
      host.emitFx(point.x, point.y, 180, 'fx_cart_rush', 500);
      onLand();
      for (const dust of trail) host.emitFx(dust.x, dust.y, 34, 'fx_cart_dust', 3000);
      // 原作 U9 `oP(…, gk*1e3, cb)`：逐幀（30 fps）套用緩速，而非固定 150 ms 脈衝。
      for (let pulse = 0; pulse < 3000; pulse += CART_DUST_SLOW_FRAME_MS) {
        host.scheduleAction(pulse, () => {
          const slowed = new Set<number>();
          for (const dust of trail) {
            for (const enemy of host.findEnemiesInRadius(dust.x, dust.y, 34)) {
              if (enemy.isBoss || slowed.has(enemy.id)) continue;
              slowed.add(enemy.id);
              host.applyDeityStatus?.(enemy.id, 'cart_rush', { slow: 0.5, slowTime: 0.25 }, dust.x, dust.y);
            }
          }
        });
      }
    },
  }) ?? false;
  if (launched) {
    host.applyBuff('immune', 1, 360);
    host.emitSfx('ef_magnumbreak', skillCastVolume('ef_magnumbreak', 0.35), 2);
  }
  return launched;
}


/** @3002204：反彈依最近的未命中敵人選擇，延遲 260 ms 後造成 70% 傷害。 */
export function bounceThrowStone(
  host: SkillExecutionHost, origin: SkillPoint, damage: number, visited: Set<number>, remaining = 2,
): void {
  if (remaining <= 0) return;
  const target = host.findEnemiesInRadius(origin.x, origin.y, 200)
    .filter((enemy) => !enemy.dead && !visited.has(enemy.id))
    .sort((a, b) => compareTargetPriority(a, b)
      || Math.hypot(a.x - origin.x, a.y - origin.y) - Math.hypot(b.x - origin.x, b.y - origin.y))[0];
  if (!target) return;
  visited.add(target.id);
  host.emitFx(target.x, target.y, 50, 'fx_stone_bounce', 260);
  const { x, y } = origin;
  host.scheduleAction(260, () => {
    const current = host.findEnemyById ? host.findEnemyById(target.id) : target;
    if (!current) return;
    const nextDamage = damage * 0.7;
    host.dealDirectDamage({
      targetId: current.id, skillId: 'throw_stone', part: 'Rebote', rawDamage: nextDamage, finalDamage: true,
      isBasic: false, element: 'neutral', hitFlags: { stun: 1, knock: 60 }, fromX: x, fromY: y,
    });
    bounceThrowStone(host, current, nextDamage, visited, remaining - 1);
  });
}
