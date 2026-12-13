import { MAGE_DEITY } from '../skills/deity-values.constants';
import { hitDeityArea } from '../skills/skill-deity-effects';
import { compareTargetPriority } from '../combat/target-priority';
import { PLAYER_COLLISION_RADIUS } from '../combat/battle-constants';
import { SIGHT_PULSE_SFX, skillCastVolume } from '../skills/battle-skill-audio';
import type { RuntimeMonster } from '../spawning/wave-spawner';
import type { RuntimeZone } from './battle-runtime-state';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleZones = Pick<BattleSimulationContext,
  | 'applyZonePulse' | 'atomHost' | 'buildSkillHost' | 'canTargetMonster' | 'damageMonsterWithPipeline'
  | 'damageWithZone' | 'elapsedMs' | 'events' | 'getBuffSnapshot' | 'healPlayer' | 'monsters'
  | 'playerX' | 'playerY' | 'scheduled' | 'skillAtomsRules' | 'zones'
>;

/** 推進區域位置與命中計時，同一步中的火狩脈衝共用一個起音。 */
export function updateZones(this: BattleZones, dtSec: number, dtMs: number): void {
  let sightPulsePlayed = false;
  for (let i = this.zones.length - 1; i >= 0; i--) {
    const z = this.zones[i]!;
    const pulseDtMs = Math.min(dtMs, z.ttlMs);
    z.ttlMs -= dtMs;
    if (z.ttlMs <= 0) {
      this.zones.splice(i, 1);
      if (!z.pulseThroughExpiry || pulseDtMs <= 0) continue;
    }

    // 環繞型（orbit）跟隨玩家旋轉
    if (z.kind === 'orbit' && z.orbitAngle !== undefined && z.orbitRadius !== undefined) {
      z.orbitAngle += (z.orbitSpeed ?? 2.8) * dtSec;
      z.x = this.playerX + Math.cos(z.orbitAngle) * z.orbitRadius;
      z.y = this.playerY + Math.sin(z.orbitAngle) * z.orbitRadius;
    }

    if (z.wallSpin) {
      const { x, y, speed } = z.wallSpin;
      const dx = z.x - x;
      const dy = (z.y - y) / 0.75;
      const angle = speed * dtSec;
      z.x = x + dx * Math.cos(angle) - dy * Math.sin(angle);
      z.y = y + (dx * Math.sin(angle) + dy * Math.cos(angle)) * 0.75;
    }

    if (z.sightPulse && z.nextSightPulseMs !== undefined && this.elapsedMs >= z.nextSightPulseMs) {
      z.nextSightPulseMs += MAGE_DEITY.sightPulseSeconds * 1000;
      if (!sightPulsePlayed) {
        this.events.push({ type: 'sfx', ...SIGHT_PULSE_SFX });
        sightPulsePlayed = true;
      }
      const host = this.buildSkillHost(this.getBuffSnapshot());
      host.emitFx(z.x, z.y, z.sightPulse.radius, 'fx_sightrasher', 450);
      hitDeityArea(host, { x: z.x, y: z.y, radius: z.sightPulse.radius, rawDamage: z.sightPulse.damage,
        skillId: 'sight', element: 'fire', hitFlags: { ...z.hitFlags, knock: 0 } }, 'Sightrasher');
    }

    z.tickAccMs += pulseDtMs;
    if (z.tickAccMs + 1e-6 < z.tickMs) continue;
    z.tickAccMs -= z.tickMs;

    if (z.healPerTick && z.healPerTick > 0) {
      if (Math.hypot(this.playerX - z.x, this.playerY - z.y) <= z.radius + PLAYER_COLLISION_RADIUS) {
        this.healPlayer(z.healPerTick);
      }
    }

    if (z.rawDamagePerTick > 0 && z.owner === 'player') this.applyZonePulse(z);
  }
}

/** 依地面、召喚及陷阱的觸發條件結算傷害對應的音效。 */
export function applyZonePulse(this: BattleZones, zone: RuntimeZone): void {
  if (zone.nearestTargetDelayMs !== undefined) {
    let target: RuntimeMonster | undefined;
    let nearest = zone.radius;
    for (const monster of this.monsters) {
      if (!this.canTargetMonster(monster)) continue;
      const distance = Math.hypot(monster.x - zone.x, monster.y - zone.y);
      if (distance > zone.radius || (target && (compareTargetPriority(monster, target) || distance - nearest) > 0)) continue;
      target = monster;
      nearest = distance;
    }
    if (target && this.skillAtomsRules && zone.skillId === 'summon_flora') {
      this.atomHost.schedule(zone.nearestTargetDelayMs, { kind: 'zoneHit', targetId: target.id,
        source: { skillId: zone.skillId, rawDamage: zone.rawDamagePerTick, element: zone.element,
          isBasic: false, fromX: zone.x, fromY: zone.y, hitFlags: zone.hitFlags ?? {} } });
    } else if (target) {
      this.scheduled.push({ delayMs: zone.nearestTargetDelayMs, fn: () => {
        if (this.canTargetMonster(target)) this.damageWithZone(zone, target);
      } });
    } else {
      // 召喚物附近沒有目標時，每 200 ms 重新搜尋。
      zone.tickAccMs += zone.tickMs - 200;
    }
    return;
  }
  if (zone.trapTriggers !== undefined) {
    if (!this.monsters.some((monster) => !monster.dead &&
      Math.hypot(monster.x - zone.x, monster.y - zone.y) <= 32)) return;
    this.events.push({ type: 'sfx', sound: 'ef_firehit', volume: skillCastVolume('ef_firehit'), limit: 3 });
    zone.trapTriggers--;
    // 每個陷阱每次爆炸只播放一聲。重裝後以 200 ms 間隔恢復偵測。
    if (zone.trapTriggers === 0) zone.ttlMs = 0;
    else zone.tickAccMs -= 800;
  }
  for (const monster of this.monsters) {
    if (monster.dead) continue;
    const reach = zone.radius + monster.radius;
    const dx = monster.x - zone.x;
    const dy = monster.y - zone.y;
    if (dx * dx + dy * dy <= reach * reach) this.damageWithZone(zone, monster);
  }
}

/** 讓區域傷害經過與其他命中相同的傷害及音效判定。 */
export function damageWithZone(this: BattleZones, zone: RuntimeZone, monster: RuntimeMonster): void {
  this.damageMonsterWithPipeline({
    monster,
    rawDamage: zone.rawDamagePerTick,
    skillId: zone.skillId,
    isBasic: false,
    hitContext: zone.hitContext,
    element: zone.element,
    hitFlags: zone.hitFlags,
    fromX: zone.x,
    fromY: zone.y,
  });
}
