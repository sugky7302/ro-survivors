import { sweepGroundMotion } from '@engine';
import { ProjectileGrid, useProjectileGrid } from './projectile-grid';
import { MonsterTier } from '../monsters/monster.constants';
import { PLAYER_COLLISION_RADIUS } from '../combat/battle-constants';
import { skillCastVolume, skillHitVolume } from '../skills/battle-skill-audio';
import type { ProjectileCarry, RuntimeProjectile } from './battle-runtime-state';
import { skyrendSplit } from '../equipment/gear-effects/gear-effect-runtime';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleProjectiles = Pick<BattleSimulationContext,
  | 'buildSkillHost' | 'canTargetMonster' | 'damageMonsterWithPipeline' | 'dead' | 'elapsedMs'
  | 'emitShake' | 'emitShieldEnd' | 'events' | 'getBuffSnapshot' | 'hurtPlayer' | 'monsters'
  | 'playerX' | 'playerY' | 'projectiles' | 'stats' | 'updateProjectileCarry'
  | 'skills' | 'config' | 'mapBounds' | 'gearEffectRules' | 'gearEffectIds' | 'gearEffectState' | 'nextEntityId'
>;

/** 玩家投射物在發射後下一個模擬步才開始移動及碰撞。 */
export function updateProjectiles(
  this: BattleProjectiles, dtSec: number, dtMs: number, firstNewProjectileId: number,
  strategy: 'auto' | 'scan' | 'grid' = 'auto',
): void {
  if (!this.projectiles.length) return;
  // 擊退只寫入速度，下一步才會移動。拖曳則在本步直接改座標。
  let grid = strategy === 'grid' || (strategy === 'auto' && useProjectileGrid(this.monsters, this.projectiles, firstNewProjectileId))
    ? new ProjectileGrid(this.monsters) : undefined;
  for (let i = this.projectiles.length - 1; i >= 0; i--) {
    const p = this.projectiles[i]!;
    if (p.owner !== 'monster' && p.id >= firstNewProjectileId) continue;
    const oldX = p.x;
    const oldY = p.y;
    const travelSec = p.carry ? Math.max(0, Math.min(dtSec, p.ttlMs / 1000)) : dtSec;
    p.ttlMs -= dtMs;
    p.x += p.vx * travelSec;
    p.y += p.vy * travelSec;

    if (this.config?.roomTrial) {
      // 避免高速箭矢與拖曳技能跨過牆面，撞牆當步仍結算沿途碰撞。
      const stop = sweepGroundMotion(this.mapBounds, { x: oldX, y: oldY }, p, false);
      if (Math.hypot(stop.x - p.x, stop.y - p.y) > 1e-5) {
        p.x = stop.x;
        p.y = stop.y;
        p.ttlMs = 0;
      }
    }
    if (p.ttlMs <= 0 && !p.carry && (!this.config?.roomTrial || p.owner === 'monster')) {
      if (p.shakeOnShieldEnd) this.emitShieldEnd(p);
      this.projectiles.splice(i, 1);
      continue;
    }

    if (p.owner === 'monster') {
      if (!this.dead) {
        const dist = Math.hypot(this.playerX - p.x, this.playerY - p.y);
        if (dist <= p.radius + PLAYER_COLLISION_RADIUS) {
          const attacker = this.monsters.find((monster) => monster.id === p.attackerId && !monster.dead);
          const fallbackDefId = attacker
            ? undefined
            : p.skillId.startsWith('mob_')
              ? p.skillId.slice(4)
              : undefined;
          this.hurtPlayer(p.rawDamage, attacker, false, fallbackDefId, { hitSound: p.hitSound, kind: 'ranged' });
          this.projectiles.splice(i, 1);
        }
      }
      continue;
    }

    // 近身的波利可能在一步內被普攻飛箭穿過。試玩與拖曳投射物沿移動線段取樣。
    const sweep = p.carry || this.config?.roomTrial;
    let consumed = false;
    const moveX = p.x - oldX;
    const moveY = p.y - oldY;
    const moveSq = moveX ** 2 + moveY ** 2;
    let candidates = grid?.query(p, oldX, oldY) ?? this.monsters;
    for (let j = 0; j < candidates.length; j++) {
      const m = candidates[j]!;
      if (m.dead) continue;
      const reach = p.radius + m.radius;
      const relative = sweep && moveSq > 0
        ? Math.max(0, Math.min(1, ((m.x - oldX) * moveX + (m.y - oldY) * moveY) / moveSq))
        : 1;
      const dx = m.x - (sweep ? oldX + moveX * relative : p.x);
      const dy = m.y - (sweep ? oldY + moveY * relative : p.y);
      if (dx * dx + dy * dy > reach * reach) continue;
      // 先排除未接觸的怪物，接觸後才查詢首領的隱藏狀態與既有命中。
      if (p.hitIds.has(m.id) || !this.canTargetMonster(m)) continue;

      p.hitIds.add(m.id);
      const hitContext = p.hitContext;
      // 只有首擊可用匠擊記號。分裂子彈已含原目標，因而也不會再觸發。
      const attackContext = p.hitIds.size > 1 && hitContext?.artisanStrikeRadiusFactor !== undefined
        ? { ...hitContext, artisanStrikeRadiusFactor: undefined } : hitContext;
      const carry = m.tier === MonsterTier.Normal && !m.isT3Unit ? p.carry : undefined;
      if (carry && !carry.targets.has(m)) carry.targets.set(m, { x: m.x - p.x, y: m.y - p.y });
      this.damageMonsterWithPipeline({
        monster: m,
        rawDamage: p.rawDamage,
        skillId: p.skillId,
        isBasic: p.isBasic,
        hitContext: attackContext,
        element: p.element,
        hitFlags: p.hitFlags?.['venomFangsCast'] === undefined
          ? carry ? { ...p.hitFlags, knock: 0 } : p.hitFlags
          : { ...p.hitFlags, venomFangsCast: p.skyrendSplit ? undefined : p.hitFlags['venomFangsCast'],
            venomFangsAngle: Math.atan2(p.vy, p.vx), ...(carry && { knock: 0 }) },
        fromX: p.x,
        fromY: p.y,
      });
      if (grid && grid.size !== this.monsters.length) {
        // 連鎖追加的怪物也要接受同一枚穿透彈的判定。
        grid = undefined;
        j = this.monsters.indexOf(m);
        candidates = this.monsters;
      }
      // 新版以已命中的 ID 辨認首擊。子彈繼承分裂來源，續玩後仍排除原目標。
      const rules = this.gearEffectRules || 1;
      if ((!this.config?.talentGrowthRules || p.isBasic) && !p.skyrendSplit && (rules === 1 || p.hitIds.size === 1)) {
        const cardSplit = p.hitIds.size === 1 && this.skills.find(slot => slot.id === p.skillId &&
          slot.isBasic === p.isBasic)?.splitOnHit;
        const split = cardSplit ? { count: 2, angleRad: 25 * Math.PI / 180, damageFactor: 0.3 }
          : this.config?.talentGrowthRules ? undefined : skyrendSplit(this.gearEffectState, this.gearEffectIds, false, rules);
        if (split) {
          const baseAngle = Math.atan2(p.vy, p.vx);
          for (let i = 0; i < split.count; i++) {
            const offset = (i - (split.count - 1) / 2) * 2 * split.angleRad;
            const angle = baseAngle + offset;
            const speed = Math.hypot(p.vx, p.vy);
            this.projectiles.push({
              ...p,
              id: this.nextEntityId++,
              x: p.x, y: p.y,
              vx: Math.cos(angle) * speed,
              vy: Math.sin(angle) * speed,
              rawDamage: p.rawDamage * split.damageFactor,
              pierceLeft: 0,
              hitIds: new Set<number>(cardSplit || rules === 2 ? [m.id] : []),
              carry: undefined,
              ...((cardSplit || rules === 1) && { skyrendSplit: true }),
            });
          }
        }
      }
      if (p.skillId === 'arrow_repel') {
        this.events.push({
          type: 'fx', x: m.x, y: m.y, radius: 40, fx: 'fx_arrow_repel_hit', durationMs: 220,
          targetX: m.x + p.vx * 0.12, targetY: m.y + p.vy * 0.12,
        });
      }
      if (p.pierceLeft <= 0) {
        consumed = true;
        break;
      }
      p.pierceLeft -= 1;
    }
    const expired = consumed || p.ttlMs <= 0;
    if (p.carry) {
      this.updateProjectileCarry(p, p.carry, expired);
      grid = undefined;
    }
    if (expired) {
      if (p.shakeOnShieldEnd) this.emitShieldEnd(p);
      this.projectiles.splice(i, 1);
    }
  }
}

/** 首面盾牌消失時回報原作終點震動、塵土與敲擊聲。 */
export function emitShieldEnd(this: BattleProjectiles, projectile: RuntimeProjectile): void {
  this.emitShake(120, 4);
  this.events.push(
    { type: 'fx', x: projectile.x, y: projectile.y, radius: projectile.radius, fx: 'fx_shield_bash_end', durationMs: 380 },
    { type: 'sfx', sound: 'ef_hit2', volume: skillHitVolume('ef_hit2'), limit: 3 },
  );
}

/** main Co.dragCarried、Co.vortexGather、Co.vortexCarry。 */
export function updateProjectileCarry(this: BattleProjectiles, projectile: RuntimeProjectile, carry: ProjectileCarry, expired: boolean): void {
  const vortex = carry.kind === 'vortex';
  const speed = Math.hypot(projectile.vx, projectile.vy) || 1;
  const dirX = projectile.vx / speed;
  const dirY = projectile.vy / speed;
  const lead = vortex ? 0 : projectile.radius * 0.6;
  const x = projectile.x + dirX * lead;
  const y = projectile.y + dirY * lead;
  const { targets } = carry;
  if (vortex) {
    const radius = 70 * this.stats.areaMult;
    for (const monster of this.monsters) {
      if (monster.tier !== MonsterTier.Normal || monster.isT3Unit || !this.canTargetMonster(monster)
        || targets.has(monster) || Math.hypot(monster.x - x, monster.y - y) > radius) continue;
      targets.set(monster, { x: monster.x - x, y: monster.y - y });
    }
  }
  for (const monster of targets.keys()) {
    if (monster.dead) targets.delete(monster);
  }

  const count = targets.size;
  let index = 0;
  for (const [monster, offset] of targets) {
    if (vortex) {
      const angle = this.elapsedMs * 0.007 + index * 2 * Math.PI / count;
      const orbit = 18 + Math.min(40, count * 4);
      offset.x += (Math.cos(angle) * orbit - offset.x) * 0.18;
      offset.y += (Math.sin(angle) * orbit * 0.7 - offset.y) * 0.18;
    } else {
      const side = (index - (count - 1) / 2) * 34;
      const front = 10 - index % 2 * 22;
      offset.x += (-dirY * side + dirX * front - offset.x) * 0.2;
      offset.y += (dirX * side + dirY * front - offset.y) * 0.2;
    }
    const target = { x: x + offset.x, y: y + offset.y };
    const position = this.config?.roomTrial ? sweepGroundMotion(this.mapBounds, monster, target, true) : target;
    monster.x = position.x;
    monster.y = position.y;
    monster.kx = monster.ky = 0;
    monster.statuses.stunMs = Math.max(monster.statuses.stunMs, 150);
    index += 1;
  }
  if (!expired || (!vortex && count === 0)) return;

  const radius = vortex ? 150 * this.stats.areaMult : 60 + 8 * Math.min(count, 8);
  const rawDamage = projectile.rawDamage * (vortex ? carry.multiplier : 0.4 + carry.multiplier * count);
  this.events.push(
    { type: 'boss_area_fx', area: { kind: 'circle', x, y, radius }, style: vortex ? 'wave' : 'charge' },
    {
      type: 'sfx',
      sound: vortex ? 'ef_magnumbreak' : 'ef_shieldpress',
      volume: vortex ? skillCastVolume('ef_magnumbreak', 0.45) : skillCastVolume('ef_shieldpress'),
      limit: 2,
    },
  );
  this.emitShake(vortex ? 200 : 160, vortex ? 5 : 3 + Math.min(count, 6));

  const hitFlags = { ...projectile.hitFlags, knock: vortex ? 150 : 90, sound: undefined };
  const host = this.buildSkillHost(this.getBuffSnapshot());
  const victims = vortex ? host.findEnemiesInRadius(x, y, radius, 'priority').slice(0, 8) : [...targets.keys()];
  for (const victim of victims) {
    host.dealDirectDamage({
      targetId: victim.id, skillId: projectile.skillId, rawDamage, isBasic: false,
      hitContext: projectile.hitContext,
      part: vortex ? 'Vórtice' : 'Aplastamiento (talento)', element: projectile.element, hitFlags,
      fromX: x, fromY: y,
    });
  }
}
