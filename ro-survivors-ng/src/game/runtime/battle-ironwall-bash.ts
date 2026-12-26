import { atMeleeContact, type MeleeContact } from '../events/melee-contact';
import { skillCastVolume } from '../skills/battle-skill-audio';
import type { RuntimeMonster } from '../spawning/wave-spawner';
import { IRONWALL_BASH } from '../talents/ironwall-bash';
import type { BattleSimulationContext } from './battle-simulation-context';

export const IRONWALL_BASH_PART = 'ironwallBash';

const shieldFraction = 0.08;
const damageFraction = 0.60;
const radius = 240;
const maxTargets = 3;
const resolvedCasts = new WeakSet<MeleeContact>();

/** 盾的狀態跟隨局內天賦快照，可在受擊前或下一次狂擊前還原。 */
type IronwallHost = Pick<BattleSimulationContext,
  'config' | 'stats' | 'playerX' | 'playerY' | 'facingX' | 'facingY' | 'events' | 'findEnemiesInRadius' |
  'monstersById' | 'canTargetMonster' | 'applyRawDamageToMonster'>;

/** 受擊時以騎士為中心。砸下舊盾時，以該次狂擊的落點為中心。 */
function shatter(
  host: IronwallHost, x: number, y: number, power: number,
  contact?: MeleeContact, preferred?: RuntimeMonster,
): void {
  const candidates = host.findEnemiesInRadius(x, y, radius)
    .sort((a, b) => Number(b.id === preferred?.id) - Number(a.id === preferred?.id) ||
      (a.x - x) ** 2 + (a.y - y) ** 2 - ((b.x - x) ** 2 + (b.y - y) ** 2))
    .slice(0, maxTargets);
  const smashed = Boolean(contact);
  host.events.push(
    atMeleeContact({ type: 'fx', x, y, radius: 55, fx: smashed ? 'fx_ironwall_land' : 'fx_ironwall_break', durationMs: 480,
      targetX: preferred?.x ?? x + host.facingX, targetY: preferred?.y ?? y + host.facingY }, contact),
    atMeleeContact({ type: 'sfx', sound: 'ef_hit2', volume: skillCastVolume('ef_hit2', 0.66), limit: 1 }, contact),
  );
  let damageLeft = power;
  for (const [index, candidate] of candidates.entries()) {
    const target = host.monstersById.get(candidate.id);
    if (!target || target.hp <= 0 || !host.canTargetMonster(target)) continue;
    const damage = Math.floor(damageLeft / (candidates.length - index));
    if (damage <= 0) continue;
    damageLeft -= damage;
    host.events.push(atMeleeContact({
      type: 'fx', x, y, radius: target.radius, fx: smashed ? 'fx_ironwall_chip' : 'fx_ironwall_shard', durationMs: 440,
      targetX: target.x, targetY: target.y,
    }, contact));
    // 盾傷只走直接扣血。它不再執行命中、擊殺卡片或其他天賦。
    host.applyRawDamageToMonster(target, damage, false, 'bash', 'neutral',
      undefined, IRONWALL_BASH_PART, smashed ? undefined : 120, undefined, true,
      undefined, undefined, undefined, undefined, undefined, contact);
  }
}

/** 一次本體狂擊只立一面盾。舊盾用前一次命中決定的有限傷害結算。 */
export function raiseIronwall(
  host: IronwallHost, contact: MeleeContact, target: RuntimeMonster, x: number, y: number, bashDamage: number,
): void {
  const plan = host.config.expeditionPlan;
  if (!plan?.pickedTalents?.[IRONWALL_BASH.id] || resolvedCasts.has(contact)) return;
  resolvedCasts.add(contact);
  const old = plan.ironwall;
  const shield = {
    capacity: Math.max(1, Math.round(host.stats.maxHp * shieldFraction)),
    power: Math.max(1, Math.round(bashDamage * damageFraction)),
  };
  host.config = { ...host.config, expeditionPlan: { ...plan, ironwall: shield } };
  if (old) {
    host.events.push(atMeleeContact({
      type: 'fx', x: host.playerX, y: host.playerY, radius: 40, fx: 'fx_ironwall_throw',
      targetX: x, targetY: y, beforeMeleeContact: true,
    }, contact));
    shatter(host, x, y, old.power, contact, target);
  }
  host.events.push(atMeleeContact({
    type: 'fx', x: host.playerX, y: host.playerY, radius: 32,
    fx: 'fx_ironwall_raise', durationMs: 640, targetX: x, targetY: y,
  }, contact));
}

/** 只吸收實際進入生命結算的傷害。第一次符合條件的受擊即消耗整面盾。 */
export function absorbIronwall(host: IronwallHost, damage: number, attacker?: RuntimeMonster): number {
  const plan = host.config.expeditionPlan;
  const shield = plan?.ironwall;
  if (!(damage > 0) || !plan?.pickedTalents?.[IRONWALL_BASH.id] || !shield) return 0;
  host.config = { ...host.config, expeditionPlan: { ...plan, ironwall: undefined } };
  shatter(host, host.playerX, host.playerY, shield.power, undefined, attacker);
  return Math.min(shield.capacity, damage);
}
