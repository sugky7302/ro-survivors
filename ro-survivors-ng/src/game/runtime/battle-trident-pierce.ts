import { atMeleeContact, type MeleeContact } from '../events/melee-contact';
import { skillCastVolume } from '../skills/battle-skill-audio';
import { MonsterTier } from '../monsters/monster.constants';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import type { RuntimeMonster } from '../spawning/wave-spawner';
import type { BattleSimulationContext } from './battle-simulation-context';

export const TRIDENT_PIERCE_PART = 'tridentPierce';
const SIDE_REACH = ACTIVE_SKILL_SPECS['pierce']!.range!;
const SHADOW_FACTOR = 0.25;
const HOLD_MS = 250;

/** 在主刺落點兩側各選最近的活敵。共線目標不占側位，等距時保留場上順序。 */
export function strikeTridentPierce(
  host: Pick<BattleSimulationContext, 'monsters' | 'canTargetMonster' | 'applyRawDamageToMonster' | 'playerX' | 'playerY' | 'events'>,
  contact: MeleeContact, primary: RuntimeMonster, damage: number, element: string,
): void {
  contact.tridentPierceSpent = true;
  const dx = primary.x - host.playerX;
  const dy = primary.y - host.playerY;
  const targets = [primary, primary];
  const distances = [Infinity, Infinity];
  const nearby: Array<{ enemy: RuntimeMonster; distance: number }> = [];
  for (const enemy of host.monsters) {
    if (enemy === primary || !host.canTargetMonster(enemy)) continue;
    const x = enemy.x - primary.x;
    const y = enemy.y - primary.y;
    const distance = x * x + y * y;
    if (distance > SIDE_REACH * SIDE_REACH) continue;
    nearby.push({ enemy, distance });
    const cross = (dx || dy ? dx : 1) * y - dy * x;
    if (cross === 0) continue;
    const side = cross < 0 ? 0 : 1;
    if (distance < distances[side]!) {
      distances[side] = distance;
      targets[side] = enemy;
    }
  }
  // 共用主刺的傷害預算。槍影不再擲暴擊、觸發命中卡或建立另一輪連刺。
  const amount = Math.floor(damage * SHADOW_FACTOR);
  if (!amount) return;
  const pinned = new Set<RuntimeMonster>();
  /** 在接觸影格送出從角色到實際落點的槍線。 */
  const lance = (target: RuntimeMonster, lane: number): void => {
    host.events.push(atMeleeContact({
      type: 'fx', fx: 'fx_trident_lance', x: host.playerX, y: host.playerY, radius: target.radius,
      targetX: target.x, targetY: target.y, angle: lane,
    }, contact));
  };
  let landed = false;
  nearby.sort((a, b) => a.distance - b.distance);
  for (const [index, aim] of targets.entries()) {
    const target = host.canTargetMonster(aim) ? aim
      : nearby.find(({ enemy }) => host.canTargetMonster(enemy))?.enemy;
    if (!target) continue;
    const hp = target.hp;
    host.applyRawDamageToMonster(target, amount, false, 'pierce', element, undefined, TRIDENT_PIERCE_PART,
      undefined, undefined, /* suppressProcs= */ true, undefined, undefined, undefined, undefined, undefined, contact);
    if (target.hp >= hp) continue;
    if (!landed) lance(primary, 0);
    landed = true;
    lance(target, index === 0 ? -1 : 1);
    if (target !== primary || (!nearby.length && primary.tier !== MonsterTier.Normal)) pinned.add(target);
  }
  for (const target of pinned) {
    if (!host.canTargetMonster(target)) continue;
    target.statuses.stunMs = Math.max(target.statuses.stunMs, HOLD_MS);
    host.events.push(atMeleeContact({
      type: 'fx', fx: 'fx_trident_pin', x: target.x, y: target.y, radius: target.radius, durationMs: HOLD_MS,
    }, contact));
  }
  if (!landed) return;
  host.events.push(atMeleeContact({
    type: 'sfx', sound: 'ef_hit2', volume: skillCastVolume('ef_hit2', 0.44), limit: 1,
  }, contact));
}
