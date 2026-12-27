import { BOSS_POISON_MULT, DOT_TICK_INTERVAL_SEC } from '../combat/battle-constants';
import { checkStatusImmunity } from '../combat/status-effects';
import { getMonsterAttributes, MonsterTier } from '../monsters';
import { executeActiveSkill } from '../skills/active-skill-casts';
import type { RuntimeSkillSlot, SkillExecutionHost } from '../skills/skill-execution-host';
import type { RuntimeMonster } from '../spawning/wave-spawner';
import type { AssassinBattleHost } from './assassin-battle-host';

const VENOM = 'venom_knife';
const GRIMTOOTH = 'grimtooth';
const COLLISION_REACH = 205;
const MAX_TARGETS = 9;
const MAX_PHYSICAL_DAMAGE = 18_000;

/** 使用正式中毒免疫表辨認毒牙試玩的目標。牙陣本體仍能命中。 */
export function venomFangsPoisonImmune(monster: RuntimeMonster): boolean {
  const attributes = getMonsterAttributes(monster.defId);
  const tier = monster.tier === MonsterTier.Mini ? 'mini' : monster.tier === MonsterTier.Mvp ? 'mvp' : undefined;
  return checkStatusImmunity('poison', { ...attributes, tier }).immune;
}

/** 同一次自然施放的投射物共用可保存的批次。穿透、分裂及多刀撿同一筆額度。 */
export function castVenomFangs(sim: AssassinBattleHost, slot: RuntimeSkillSlot, host: SkillExecutionHost): boolean {
  const state = sim.assassinTrial!;
  const activeCasts = new Set(sim.projectiles.map(projectile => projectile.hitFlags?.['venomFangsCast']));
  state.venomSpent = state.venomSpent.filter(id => activeCasts.has(id));
  const cast = sim.nextEntityId++;
  let drewBlade = false;
  return executeActiveSkill(slot, {
    ...host,
    spawnProjectile: shot => {
      if (!drewBlade) {
        drewBlade = true;
        sim.events.push({ type: 'fx', fx: 'fx_assassin_ready', x: sim.playerX, y: sim.playerY,
          radius: 0, angle: Math.atan2(shot.vy, shot.vx), durationMs: 140 });
      }
      host.spawnProjectile({ ...shot, hitFlags: { ...shot.hitFlags, venomFangsCast: cast } });
    },
  });
}

/** 先結算剛附加的毒層下一跳，並標記該層以跳過原定傷害。 */
function advanceVenom(host: AssassinBattleHost, monster: RuntimeMonster): void {
  if (venomFangsPoisonImmune(monster) || !host.canTargetMonster(monster)) return;
  const layer = monster.statuses.poisonLayers?.at(-1);
  if (!layer || layer.source !== VENOM || layer.prepaidTick ||
      layer.remainingMs + layer.tickMs < DOT_TICK_INTERVAL_SEC * 1000) return;
  const bonus = (1 + host.stats.poisonVuln) *
    (monster.tier !== MonsterTier.Normal && host.difficulty.easy !== 1 ? BOSS_POISON_MULT : 1);
  const damage = Math.max(1, Math.round(layer.dps * DOT_TICK_INTERVAL_SEC * bonus));
  const before = monster.hp;
  host.applyRawDamageToMonster(monster, damage, false, VENOM, undefined, 'poison', 'venomFangsPoison',
    undefined, undefined, true);
  if (monster.hp < before) {
    layer.prepaidTick = true;
    host.events.push({ type: 'fx', fx: 'fx_venom_fangs_burst', x: monster.x, y: monster.y, radius: 98, durationMs: 665 });
  }
}

/** 從第一個撞擊點向前排出毒牙。以同一條線決定特效與物理命中。 */
export function strikeVenomFangs(
  host: AssassinBattleHost, impacted: RuntimeMonster, amount: number, x: number, y: number,
  cast: number | undefined, direction?: number,
): void {
  const state = host.assassinTrial!;
  if (cast !== undefined) {
    if (state.venomSpent.includes(cast)) return;
    state.venomSpent.push(cast);
    advanceVenom(host, impacted);
  }
  const dx = impacted.x - x;
  const dy = impacted.y - y;
  const length = Math.hypot(dx, dy);
  const angle = direction ?? (length > 0.01 ? Math.atan2(dy, dx) : Math.atan2(host.facingY, host.facingX));
  const ux = Math.cos(angle);
  const uy = Math.sin(angle);
  const candidates = host.findEnemiesInRadius(impacted.x, impacted.y, COLLISION_REACH + 45);
  const row = candidates.filter(enemy => {
    const nx = enemy.x - impacted.x;
    const ny = enemy.y - impacted.y;
    const ahead = nx * ux + ny * uy;
    return ahead >= -50 - enemy.radius && ahead <= COLLISION_REACH + enemy.radius &&
      Math.abs(nx * uy - ny * ux) <= 58 + enemy.radius;
  }).sort((a, b) => a.hp - b.hp).slice(0, MAX_TARGETS);
  const center = row.length ? impacted : candidates[0] ?? impacted;
  if (!row.length && candidates[0]) row.push(candidates[0]);
  host.events.push(
    { type: 'fx', fx: 'fx_venom_fangs', x: center.x, y: center.y, radius: COLLISION_REACH, angle, durationMs: 740 },
    { type: 'sfx', sound: 'talentVenomFangsImpact', volume: 0.77, limit: 1 },
  );
  const damage = Math.min(MAX_PHYSICAL_DAMAGE, Math.max(row.length, Math.round(amount * (cast === undefined ? 4.75 : 5.74))));
  // 牙陣至少碰到每個目標一次。先補足可擊殺者，剩餘的傷害留給隊列後方。
  const minimum = Math.max(1, Math.floor(damage / Math.max(7, row.length)));
  let remaining = damage;
  for (const [index, enemy] of row.entries()) {
    const target = host.monstersById.get(enemy.id)!;
    const reserved = minimum * (row.length - index - 1);
    const share = Math.max(1, Math.min(remaining - reserved, Math.ceil(target.hp)));
    remaining -= share;
    host.applyRawDamageToMonster(target, share, false, GRIMTOOTH, 'neutral', undefined, 'venomFangs',
      undefined, undefined, true);
  }
}
