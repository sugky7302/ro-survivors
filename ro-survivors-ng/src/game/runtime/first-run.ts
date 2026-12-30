import { createRuntimeMonster } from '../spawning/wave-spawner';
import { createRuntimeSkillSlot, executeActiveSkill, type SkillExecutionHost } from '../skills/skill-executor';
import type { BattleSimulationContext } from './battle-simulation-context';
import type { BattleInitConfig } from './battle-init';
import type { FirstRun } from './first-run-state';

/** 僅為首場原野建立教學狀態。初心者不使用舊版的手動招牌與技能示範。 */
export function newFirstRun(config: BattleInitConfig): FirstRun | undefined {
  const core = config.expeditionPlan?.core;
  if (!core || config.firstRunManual === undefined || !config.firstExpedition || config.stageId !== 'prontera'
    || config.training || config.isStory || config.character.record.runs || config.achievementProgress?.runs) return;
  return {
    core, ...(config.noviceTrial && { novice: true }),
    manual: !config.noviceTrial && config.firstRunManual,
    demo: !config.noviceTrial && config.firstRunDemo !== false,
    gems: 0, charge: 0, capacity: 3, casts: 0, introduced: false, jumps: 0, waves: 0,
  };
}

/** 只讀取跳躍與核心施放需要的模擬器欄位。 */
type Host = Pick<BattleSimulationContext, 'elapsedMs' | 'playerX' | 'playerY' | 'stats' | 'hp' | 'events'
  | 'hurtPlayer' | 'skills' | 'monsters' | 'applyRawDamageToMonster' | 'toSkillTargetRef' | 'invulnMs' | 'mapBounds'
  | 'addMonster' | 'nextEntityId' | 'difficulty' | 'waveState' | 'monstersById' | 'emitShake'>;

/** 以平行數列安排波利，先選可走方向，避免全群在同一點互相推擠。 */
function spawnPack(host: Host, run: FirstRun, chief: boolean): void {
  const count = chief ? 1 : 10 + run.waves;
  const open = host.mapBounds.isWalkable;
  const axis = (chief ? 0 : run.waves) % 4;
  const angles = [0, 1, 2, 3].map(i => (axis + i) * Math.PI / 2 + Math.PI / 2);
  const angle = angles.find(a => !open || open(host.playerX + 154 * Math.cos(a), host.playerY + 154 * Math.sin(a)));
  if (angle === undefined && !chief) return;
  const dx = Math.cos(angle ?? 0), dy = Math.sin(angle ?? 0);
  for (let i = 0; i < count; i++) {
    const forward = chief ? (angle === undefined ? 0 : 154) : 134 + 29 * Math.floor(i / 5);
    const side = chief ? 0 : (i % 5 - 2) * 31;
    const x = host.playerX + forward * dx - side * dy;
    const y = host.playerY + forward * dy + side * dx;
    if (open && !open(x, y)) continue;
    const base = createRuntimeMonster({
      id: host.nextEntityId++, defId: 'poring', x, y, difficulty: host.difficulty,
      elapsedSec: host.elapsedMs / 1000, stageTier: host.waveState.script.stageTier,
      gemExpMult: 0, elite: false, isT3Unit: false,
    });
    if (!base) continue;
    const hp = chief ? 1000 : 16 + run.waves * 3;
    const damage = chief ? 5 : 2;
    const monster = { ...base, firstField: chief ? 'chief' as const : 'pack' as const,
      hp, maxHp: hp, baseDamage: damage, damage, speedMult: chief ? 0.95 : 0.65,
      scale: base.scale * (chief ? 2.1 : 1), radius: base.radius * (chief ? 1.6 : 1) };
    host.addMonster(monster);
    if (chief) {
      run.bossId = monster.id;
      run.bossJump = host.elapsedMs;
    }
    host.events.push({ type: 'monster_spawn', monsterId: monster.id, defId: monster.defId,
      tier: monster.tier, elite: false, x, y });
  }
}

/** 開局只補三隻會正常掉落的弱波利，讓近戰新手立即看見第一顆寶石。 */
function spawnPracticePorings(host: Host): void {
  for (const [dx, dy] of [[0, 38], [-47, 82], [47, 82]] as const) {
    const x = host.playerX + dx, y = host.playerY + dy;
    if (host.mapBounds.isWalkable && !host.mapBounds.isWalkable(x, y)) continue;
    const monster = createRuntimeMonster({
      id: host.nextEntityId++, defId: 'poring', x, y, difficulty: host.difficulty, elapsedSec: 0,
      stageTier: host.waveState.script.stageTier, gemExpMult: 1, elite: false, isT3Unit: false,
    });
    if (!monster) continue;
    monster.hp = monster.maxHp = 5;
    host.addMonster(monster);
    host.events.push({ type: 'monster_spawn', monsterId: monster.id, defId: monster.defId,
      tier: monster.tier, elite: false, x, y });
  }
}

/** 依寶石數或轉職時機啟動波次，只有舊版試玩會預留首波施放時間。 */
export function stepFirstField(host: Host, run: FirstRun): void {
  const now = host.elapsedMs;
  if (run.novice) {
    if (!run.introducedPack) {
      run.introducedPack = true;
      spawnPracticePorings(host);
    }
    stepJump(host, run);
    return;
  }
  // 只在退場時掃描一次。逃走的加演怪不計擊殺，不與下一波疊加。
  if (run.disperseAt !== undefined && now >= run.disperseAt) {
    run.disperseAt = undefined;
    for (const m of host.monsters) {
      if (m.firstField !== 'pack' || m.dead) continue;
      m.dead = true;
      m.hp = 0;
      host.events.push({ type: 'fx', fx: 'fx_smoke', x: m.x, y: m.y, radius: 22, durationMs: 350 });
    }
  }
  // 撿滿三顆後保留首抽技能的收尾時間。轉職時已排好首波，可直接出怪。
  if (run.gems >= 3 && run.nextWave === undefined) run.nextWave = now + 1400;
  if (now < 115000 && run.waves < 5 && run.gems >= 3 && now >= (run.nextWave ?? 0)) {
    spawnPack(host, run, false);
    if (!run.waves && (run.demo || run.manual)) {
      run.openingUntil = now + 1400;
      if (run.manual) run.charge = run.capacity;
    }
    run.waves++;
    run.nextWave = now + 22000;
    run.disperseAt = now + 15500;
  }
  if (!run.bossId && now >= 82000 && now < 110000) spawnPack(host, run, true);
  stepJump(host, run);
}

/** 轉職當下直接給職業技能第一群目標，不延後正常施放。 */
export function welcomeNewJob(host: Host, run: FirstRun): void {
  run.promotedAt = host.elapsedMs;
  run.jumps = 2;
  run.gems = Math.max(3, run.gems);
  run.nextWave = host.elapsedMs;
  stepFirstField(host, run);
  host.events.push({ type: 'sfx', sound: 'levelup', volume: 0.8 },
    { type: 'fx', fx: 'fx_heal_column', x: host.playerX, y: host.playerY, radius: 94, durationMs: 1500 },
    { type: 'fx', fx: 'fx_angelus', x: host.playerX, y: host.playerY, radius: 80, durationMs: 1200 });
}

/** 鎖定落點後不追蹤玩家。低血量、無敵及封閉地形不強制扣血。 */
export function stepJump(host: Host, run: FirstRun): void {
  const { elapsedMs: now, playerX: x, playerY: y } = host;
  const chief = run.bossId && !run.bossDown ? host.monstersById.get(run.bossId) : undefined;
  if (!run.landing && ((run.jumps < 2 && now >= 30000 + run.jumps * 23000)
      || (chief && now >= (run.bossJump ?? 0)))) {
    if (chief) run.bossJump = now + 6400;
    run.jumps++;
    const open = host.mapBounds.isWalkable;
    if (open && ![[105, 0], [-105, 0], [0, 105], [0, -105]].some(([dx, dy]) => open(x + dx!, y + dy!))) return;
    run.landing = { x, y, at: now + 1600, radius: 80 };
    host.events.push({ type: 'sfx', sound: 'poring_move', volume: 0.7 });
  }
  const spot = run.landing;
  if (!spot || now < spot.at) return;
  run.landing = undefined;
  host.events.push({ type: 'fx', x: spot.x, y: spot.y, radius: spot.radius, fx: 'fx_bash_hit', durationMs: 350 });
  if (chief) {
    chief.x = spot.x;
    chief.y = spot.y;
  }
  const avoided = Math.hypot(x - spot.x, y - spot.y) > spot.radius;
  const before = host.hp;
  if (!avoided && before > host.stats.maxHp * 0.25 && host.invulnMs <= 0) {
    host.hurtPlayer(Math.min(Math.floor(before - 1), Math.max(1, Math.round(host.stats.maxHp * (chief ? 0.09 : 0.05)))),
      undefined, /* trueDamage= */ true, 'poring', { hitSound: 'poring_attack' });
  }
  const value = Math.round(before - host.hp);
  run.feedback = { key: avoided ? 'evaded' : value ? 'hit' : 'guarded', until: now + 1300, value };
}

const SIGNATURE_RADIUS = 340;
const SIGNATURE_TARGETS = 6;

/** 舊版試玩可額外示範一次核心技能或手動施放範圍衝擊。沒有目標時保留集氣。 */
export function castFirstRun(host: Host, run: FirstRun, skills: SkillExecutionHost, pressed: boolean): void {
  if (!run.manual && !run.demo) return;
  const learned = host.skills.find(slot => slot.id === run.core);
  const manual = pressed && run.manual && run.charge >= run.capacity;
  if (!manual && (!run.demo || !learned || run.introduced || host.elapsedMs < (run.openingUntil ?? 0))) return;
  const near = host.monsters.filter(m => !m.dead && m.hp > 0 &&
    Math.hypot(m.x - host.playerX, m.y - host.playerY) <= 520);
  near.sort((a, b) => Math.hypot(a.x - host.playerX, a.y - host.playerY) - Math.hypot(b.x - host.playerX, b.y - host.playerY));
  const target = manual ? near.find(m => m.firstField === 'chief') ??
    near.find(m => m.firstField === 'pack') ?? near[0] : near[0];
  if (!target) {
    if (manual) run.feedback = { key: 'wait', value: 0, until: host.elapsedMs + 800 };
    return;
  }
  if (manual) {
    const burst = { x: target.x, y: target.y, at: host.elapsedMs, hits: 0, kills: 0 };
    if (learned) run.introduced = true;
    run.casts++;
    run.charge = 0;
    run.capacity = SIGNATURE_RECHARGE[run.core] ?? 16;
    run.burst = burst;
    host.events.push({ type: 'fx', fx: 'signature_' + run.core, x: target.x, y: target.y, radius: SIGNATURE_RADIUS, durationMs: 650 });
    host.events.push({ type: 'sfx', sound: SIGNATURE_SOUNDS[run.core] ?? 'ef_hit4', volume: 0.75 });
    host.emitShake(115, 3);
    // 優先命中落點中央的目標。以命中數限制威力，保留原本的招式範圍與演出。
    const targets = near.filter(m => m !== target && Math.hypot(m.x - burst.x, m.y - burst.y) <= SIGNATURE_RADIUS);
    targets.sort((a, b) => Math.hypot(a.x - burst.x, a.y - burst.y) - Math.hypot(b.x - burst.x, b.y - burst.y));
    for (const enemy of [target, ...targets.slice(0, SIGNATURE_TARGETS - 1)]) {
      const dist = Math.hypot(enemy.x - host.playerX, enemy.y - host.playerY) || 1;
      const impulse = enemy.firstField === 'chief' ? 160 : 470;
      enemy.kx += impulse * (enemy.x - host.playerX) / dist;
      enemy.ky += impulse * (enemy.y - host.playerY) / dist;
      const before = enemy.hp;
      host.applyRawDamageToMonster(enemy, enemy.firstField === 'chief' ? 70 : 32, false, run.core);
      if (enemy.hp < before) burst.hits++;
      if (enemy.dead) burst.kills++;
    }
    return;
  }
  // 首張核心仍以原本的技能規格示範一次，不重置自動施放的冷卻。
  const slot = createRuntimeSkillSlot(run.core, false);
  slot.level = learned?.level ?? 1;
  executeActiveSkill(slot, skills, undefined, host.toSkillTargetRef(target));
  run.introduced = true;
  if (!target.dead) host.applyRawDamageToMonster(target, 12, false, run.core);
}

// 拾取較少的首場玩法縮短再集氣。首發仍共用三顆寶石，後續分母直接顯示在按鈕上。
const SIGNATURE_RECHARGE: Readonly<Record<string, number>> = {
  tornado_kick: 8, heel_drop: 8, envenom: 8, throw_stone: 8, shuriken: 12, flaming_petals: 12,
};

const SIGNATURE_SOUNDS: Record<string, string> = {
  firebolt: 'ef_firearrow', lightning: 'ef_thunderstorm', bash: 'ef_bash', sword_dance: 'hit_sword',
  double_strafe: 'hit_arrow', arrow_shower: 'arrowstorm', holy_light: 'ef_hit2', holy_smite: 'ef_bash',
  envenom: 'ef_poisonattack', throw_stone: 'monster_stone', mammonite: 'ef_coin2', cart_revolution: 'ef_hit4',
  tornado_kick: 'hit_fist3', heel_drop: 'hit_fist4', shuriken: 'hit_sword', flaming_petals: 'ef_firehit',
  triple_action: 'ef_hit2', rapid_shower: 'gs_rapidshower',
};
