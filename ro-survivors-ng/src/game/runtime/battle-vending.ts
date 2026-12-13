import type { Vending } from '../skills/skill-execution-host';
import { compareTargetPriority, pickRandomTargets } from '../combat/target-priority';
import { skillHitVolume } from '../skills/battle-skill-audio';
import { VENDING_LANDING_MS, type ActiveVending } from './battle-runtime-state';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleVending = Pick<BattleSimulationContext,
  | 'advanceVending' | 'buildSkillHost' | 'elapsedMs' | 'emitShake' | 'events' | 'findEnemiesInRadius'
  | 'fireVendingCapsules' | 'getBuffSnapshot' | 'monsters' | 'nextEntityId' | 'refreshVendingTargets'
  | 'rng' | 'scheduled' | 'vending' | 'vendingMachines'
>;

/** 建立一座具備命中與到期時間的販賣機。 */
export function startVending(this: BattleVending, skill: Vending): void {
  const activeMs = this.elapsedMs + VENDING_LANDING_MS;
  this.vendingMachines.push({
    id: this.nextEntityId++, startedMs: this.elapsedMs,
    skill, activeMs, expiresMs: this.elapsedMs + skill.durationMs,
    targets: new Set(), refreshTargetsMs: activeMs, nextBossShotMs: activeMs, nextMeleeShotMs: activeMs,
  });
  this.events.push({ type: 'fx', x: skill.x, y: skill.y, radius: skill.lureRadius,
    fx: 'fx_vending_clientele', durationMs: skill.durationMs });
}

/** @3017728、QG @2601502：引誘範圍與爆炸範圍各自計算。 */
export function updateVending(this: BattleVending): void {
  if (!this.vendingMachines.length) return;
  this.vendingMachines = this.vendingMachines.filter((machine) => this.advanceVending(machine));
}

/** 依模擬時間處理販賣機的到期與發射。 */
export function advanceVending(this: BattleVending, vending: ActiveVending): boolean {
  const { skill } = vending;
  if (this.elapsedMs >= vending.expiresMs) {
    if (this.vending === vending) this.vending = null;
    const host = this.buildSkillHost(this.getBuffSnapshot());
    host.emitFx(skill.x, skill.y, skill.blastRadius, 'fx_vending_blast', 450);
    this.events.push(
      { type: 'boss_area_fx', area: { kind: 'circle', x: skill.x, y: skill.y, radius: skill.blastRadius }, style: 'gold_dash' },
      { type: 'sfx', sound: 'ef_magnumbreak', volume: 0.5, limit: 2 },
      { type: 'sfx', sound: 'ef_coin2', volume: 0.6, limit: 2 },
    );
    this.emitShake(180, 5);
    for (const enemy of host.findEnemiesInRadius(skill.x, skill.y, skill.blastRadius)) {
      const distance = Math.hypot(enemy.x - skill.x, enemy.y - skill.y) / skill.blastRadius;
      const falloff = Math.max(0, Math.min(1, (distance - 0.33) / 0.67));
      host.dealDirectDamage({
        targetId: enemy.id, skillId: 'vending', isBasic: false, element: 'neutral',
        rawDamage: skill.damage * (1 - 0.5 * falloff), hitFlags: { ...skill.hitFlags, knock: 260 },
        fromX: skill.x, fromY: skill.y,
      });
    }
    return false;
  }
  if (this.elapsedMs < vending.activeMs) return true;
  if (this.elapsedMs >= vending.refreshTargetsMs) {
    if (vending.refreshTargetsMs === vending.activeMs) {
      this.vending = vending;
      this.events.push({ type: 'fx', x: skill.x, y: skill.y, radius: 70, fx: 'fx_vending_land', strKey: 'fx_vending_land' });
      this.emitShake(120, 3);
    }
    vending.refreshTargetsMs = this.elapsedMs + 250;
    this.refreshVendingTargets(vending);
  }
  if (this.elapsedMs >= vending.nextBossShotMs) {
    vending.nextBossShotMs = this.elapsedMs + 500;
    this.fireVendingCapsules(vending, true);
  }
  return true;
}

/** 更新販賣機能作用的目標集合。 */
export function refreshVendingTargets(this: BattleVending, { skill, targets }: ActiveVending): void {
  for (const id of targets) {
    if (!this.monsters.some((monster) => monster.id === id && !monster.dead)) targets.delete(id);
  }
  const vacancies = skill.targetCount - targets.size;
  if (vacancies <= 0) return;
  const recruits = this.findEnemiesInRadius(skill.x, skill.y, skill.lureRadius)
    .filter((enemy) => !enemy.isBoss && !targets.has(enemy.id))
    .sort((a, b) => compareTargetPriority(a, b)
      || Math.hypot(a.x - skill.x, a.y - skill.y) - Math.hypot(b.x - skill.x, b.y - skill.y))
    .slice(0, vacancies);
  for (const enemy of recruits) targets.add(enemy.id);
}

/** 處理近戰命中對販賣機的額外作用。 */
export function vendingMeleeHit(this: BattleVending): void {
  const vending = this.vending;
  if (!vending || this.elapsedMs < vending.nextMeleeShotMs) return;
  vending.nextMeleeShotMs = this.elapsedMs + 350;
  this.fireVendingCapsules(vending, false);
}

/** 按本次販賣機狀態發射對應的膠囊。 */
export function fireVendingCapsules(this: BattleVending, vending: ActiveVending, isBoss: boolean): void {
  const { skill } = vending;
  const fire = (): void => {
    const candidates = this.findEnemiesInRadius(skill.x, skill.y, isBoss ? skill.lureRadius : 220)
      .filter((enemy) => !isBoss || enemy.isBoss);
    const [target] = pickRandomTargets(candidates, 1, this.rng);
    if (!target) return;
    const angle = Math.atan2(target.y - skill.y, target.x - skill.x) + (isBoss ? 0 : (this.rng() - 0.5) * 0.6);
    const distance = Math.hypot(target.x - skill.x, target.y - skill.y);
    const reach = isBoss ? distance : Math.max(distance, 90 + 50 * this.rng());
    const x = skill.x + Math.cos(angle) * reach;
    const y = skill.y + Math.sin(angle) * reach;
    this.events.push(
      { type: 'fx', x, y, radius: 55, fx: 'fx_vending_capsule', durationMs: 720 },
      { type: 'sfx', sound: 'ef_coin', volume: 0.3, limit: 3 },
    );
    this.scheduled.push({
      delayMs: 720,
      fn: () => {
        const host = this.buildSkillHost(this.getBuffSnapshot());
        this.events.push(
          { type: 'fx', x, y, radius: 55, fx: 'fx_vending_capsule_impact', strKey: 'fx_vending_capsule_impact' },
          { type: 'sfx', sound: 'ef_hit2', volume: skillHitVolume('ef_hit2'), limit: 3 },
        );
        for (const enemy of host.findEnemiesInRadius(x, y, 55)) {
          if (skill.marked) host.applyVendMark?.(enemy.id, 10);
          host.dealDirectDamage({
            targetId: enemy.id, skillId: 'vending', part: 'Cápsula', isBasic: false, element: 'neutral',
            rawDamage: skill.damage * 0.3 * (skill.marked ? 1.5 : 1) * (enemy.isBoss ? 0.25 : 1),
            hitFlags: { knock: 120 }, fromX: x, fromY: y,
          });
        }
      },
    });
  };
  fire();
  if (skill.doubleChance > 0 && this.rng() < skill.doubleChance) this.scheduled.push({ delayMs: 200, fn: fire });
}
