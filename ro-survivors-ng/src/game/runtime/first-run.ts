import { createRuntimeSkillSlot, executeActiveSkill, type SkillExecutionHost } from '../skills/skill-executor';
import type { BattleSimulationContext } from './battle-simulation-context';
import type { BattleInitConfig } from './battle-init';
import type { FirstRun } from './first-run-state';

/** 首場教學不接受訓練、劇情、已玩角色或未通過裝備檢查的核心。 */
export function newFirstRun(config: BattleInitConfig): FirstRun | undefined {
  const core = config.expeditionPlan?.core;
  if (!core || config.firstRunManual === undefined || !config.firstExpedition || config.stageId !== 'prontera'
    || config.training || config.isStory || config.character.record.runs || config.achievementProgress?.runs) return;
  return { core, manual: config.firstRunManual, gems: 0, charge: 0, capacity: 3, casts: 0, introduced: false, jumps: 0 };
}

/** 只讀取跳躍與核心施放需要的模擬器欄位。 */
type Host = Pick<BattleSimulationContext, 'elapsedMs' | 'playerX' | 'playerY' | 'stats' | 'hp' | 'events'
  | 'hurtPlayer' | 'skills' | 'monsters' | 'applyRawDamageToMonster' | 'toSkillTargetRef' | 'invulnMs' | 'mapBounds'>;

/** 鎖定落點後不追蹤玩家。低血量、無敵及封閉地形不強制扣血。 */
export function stepJump(host: Host, run: FirstRun): void {
  const { elapsedMs: now, playerX: x, playerY: y } = host;
  if (!run.landing && run.jumps < 2 && now >= 30000 + run.jumps * 23000) {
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
  const avoided = Math.hypot(x - spot.x, y - spot.y) > spot.radius;
  const before = host.hp;
  if (!avoided && before > host.stats.maxHp * 0.25 && host.invulnMs <= 0) {
    host.hurtPlayer(Math.min(Math.floor(before - 1), Math.max(1, Math.round(host.stats.maxHp * 0.05))),
      undefined, /* trueDamage= */ true, 'poring', { hitSound: 'poring_attack' });
  }
  const value = Math.round(before - host.hp);
  run.feedback = { key: avoided ? 'evaded' : value ? 'hit' : 'guarded', until: now + 1300, value };
}

/** 首次學會時示範原招。手動施放另有範圍衝擊，沒有目標時保留集氣。 */
export function castFirstRun(host: Host, run: FirstRun, skills: SkillExecutionHost, pressed: boolean): void {
  const learned = host.skills.find(slot => slot.id === run.core);
  const manual = pressed && run.manual && run.charge >= run.capacity;
  if (!manual && (!learned || run.introduced)) return;
  const near = host.monsters.filter(m => !m.dead && m.hp > 0 &&
    Math.hypot(m.x - host.playerX, m.y - host.playerY) <= 520);
  near.sort((a, b) => Math.hypot(a.x - host.playerX, a.y - host.playerY) - Math.hypot(b.x - host.playerX, b.y - host.playerY));
  const target = near[0];
  if (!target) {
    if (manual) run.feedback = { key: 'wait', value: 0, until: host.elapsedMs + 800 };
    return;
  }
  // 另建槽位，不重置平常自動施放的冷卻和詠唱。
  const slot = createRuntimeSkillSlot(run.core, false);
  slot.level = learned?.level ?? 1;
  executeActiveSkill(slot, skills, undefined, host.toSkillTargetRef(target));
  if (learned) run.introduced = true;
  if (manual) {
    // 窄螢幕可能看不見目標，同步在角色腳下播放原有光效和音效。
    host.events.push({ type: 'fx', x: host.playerX, y: host.playerY, radius: 70, fx: 'fx_blessing', durationMs: 600 });
    host.events.push({ type: 'sfx', sound: 'ef_blessing', volume: 0.6 });
    run.casts++;
    run.charge = 0;
    run.capacity = 8;
    run.feedback = { key: 'burst', value: 0, until: host.elapsedMs + 1000 };
  }
  // 示範補上一次近目標衝擊，避免遠距擊殺使第一次招式一直等不到近戰目標。
  const radius = manual ? 245 : 42;
  host.events.push({ type: 'fx', x: target.x, y: target.y, radius, fx: 'fx_bash_hit', durationMs: 380 });
  for (const enemy of near) {
    if (enemy.dead || Math.hypot(enemy.x - target.x, enemy.y - target.y) > radius) continue;
    host.applyRawDamageToMonster(enemy, manual ? 70 : 12, false, run.core);
  }
}
