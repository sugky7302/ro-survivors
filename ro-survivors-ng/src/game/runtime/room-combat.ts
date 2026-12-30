import { cellCenter, isWalkableCell, nearestWalkableCell, sweepGroundMotion } from '@engine';
import { createRuntimeMonster, type RuntimeMonster } from '../spawning/wave-spawner';
import type { BattleSimulationContext } from './battle-simulation-context';
import type { BattleState } from './battle-state';
import type { RoomCombat, RoomCombatState } from './room-combat-state';

export type { RoomCombatState } from './room-combat-state';

/** 進房及分批增援共用的戰場操作，沿用原本的怪物索引與事件。 */
type RoomHost = Pick<BattleSimulationContext,
  | 'roomCombat' | 'battlePet' | 'mapBounds' | 'playerX' | 'playerY' | 'playerVx' | 'playerVy' | 'moving'
  | 'waveState' | 'difficulty' | 'elapsedMs' | 'nextEntityId' | 'addMonster' | 'events' | 'monsters'
>;

const ROOM_RADIUS = 390;
const CLEARANCE = 48;
const FIGHT_CENTERS = [[0.5, 0.5], [0.25, 0.75], [0.75, 0.75], [0.25, 0.25], [0.75, 0.25]] as const;

/** 在目標區域附近找能容納整房與頭目碰撞半徑的空地。沒有完整空地時沿用安全出生點。 */
function roomCenter(host: RoomHost, kind: RoomCombatState['kind'], index: number) {
  const { spawnX: x, spawnY: y, walkGrid: grid, isWalkable } = host.mapBounds;
  if (!grid) return { x, y };
  const [u, v] = kind === 'boss' ? [0.5, 0.25] : kind === 'pursuit' ? [0.2, 0.45]
    : FIGHT_CENTERS[index] ?? FIGHT_CENTERS[0];
  const { width, height, cellSize, mask } = grid;
  const margin = Math.ceil((ROOM_RADIUS + CLEARANCE) / cellSize);
  const size = margin * 2 + 1;
  const row = new Uint16Array(width + 1);
  let best = -1;
  let closest = Infinity;
  // 每格記錄以它為右下角的最大連續可走正方形。只保留一列與前一列的左上角。
  for (let j = 0; j < height; j++) {
    let diagonal = 0;
    for (let i = 0; i < width; i++) {
      const above = row[i + 1]!;
      const side = mask[j * width + i] ? Math.min(above, row[i]!, diagonal) + 1 : 0;
      row[i + 1] = side;
      diagonal = above;
      if (side < size) continue;
      const dx = i - margin - u * width;
      const dy = j - margin - v * height;
      const distance = dx * dx + dy * dy;
      if (distance >= closest) continue;
      best = (j - margin) * width + i - margin;
      closest = distance;
    }
  }
  if (best >= 0) {
    const point = cellCenter(grid, best);
    if (!isWalkable || isWalkable(point.x, point.y)) return point;
  }
  return isWalkableCell(grid, x, y) ? { x, y } : nearestWalkableCell(grid, x, y);
}

/** 優先在玩家能直線到達的位置生成。狹窄地形採用最遠的可達點。 */
function nearby(host: RoomHost, room: RoomCombat, angle: number, distance: number) {
  const { centerX, centerY, radius } = room.view;
  const origin = { x: host.playerX, y: host.playerY };
  const bounds = host.mapBounds;
  let best = origin;
  let farthest = 0;
  for (let i = 0; i < 12; i++) {
    const a = angle + i * Math.PI / 6;
    const to = { x: origin.x + Math.cos(a) * distance, y: origin.y + Math.sin(a) * distance };
    if (Math.hypot(to.x - centerX, to.y - centerY) > radius ||
        to.x < 24 || to.y < 24 || to.x > bounds.width - 24 || to.y > bounds.height - 24) continue;
    const point = sweepGroundMotion(bounds, origin, to, false);
    const reached = Math.hypot(point.x - origin.x, point.y - origin.y);
    if (reached >= distance - 1) return point;
    if (reached > farthest) {
      farthest = reached;
      best = point;
    }
  }
  return best;
}

/** 沿用區域怪物的屬性、掉落與經驗。短房間以房序取代整場生存時間的強度曲線。 */
function spawnEnemy(
  host: RoomHost, room: RoomCombat, defId: string,
  point: { x: number; y: number }, elite = false,
): RuntimeMonster {
  const { view, cave } = room;
  const boss = defId === 'mastering' || defId === 'moonlight';
  const { stageTier, gemExpMult } = host.waveState.script;
  const base = createRuntimeMonster({
    id: host.nextEntityId++, defId, ...point, difficulty: host.difficulty,
    elapsedSec: host.elapsedMs / 1000, stageTier, gemExpMult, elite,
  })!;
  const growth = Math.min(view.index, 5);
  const pursuit = view.kind === 'pursuit' ? room.threat : 0;
  const regularHp = (cave ? 21 + growth * 2 : 12 + growth * 6) + pursuit * 4;
  const rawHp = boss ? (cave ? 2450 : 2300) : regularHp * (elite ? 2 : 1);
  const hp = Math.round(rawHp * host.difficulty.hp);
  const rawDamage = boss ? (cave ? 5 : 8) : 2 + (elite ? 2 : 0) + Math.floor(growth / 3);
  const damage = Math.round(rawDamage * host.difficulty.damage);
  const monster: RuntimeMonster = {
    ...base, hp, maxHp: hp, damage, baseDamage: damage,
    scale: defId === 'mastering' ? 2.2 : base.scale,
    // 月夜貓以有出手時間的短程攻擊搭配符印，不啟用原關卡整套首領招式。
    def: {
      ...base.def,
      ...(defId === 'mastering' && { sprite: 'poring' }),
      ...(defId === 'moonlight' && { bossMelee: {
        reach: 24, intervalMs: 2100, multiplier: 1, animationMs: 650, impact: 0.6,
      } }),
    },
  };
  host.addMonster(monster);
  host.events.push({ type: 'monster_spawn', monsterId: monster.id, defId, tier: monster.tier, elite, ...point });
  return monster;
}

/** 追兵從同側包抄，威脅增加時加入菁英與區域特有兵種。 */
function spawnPack(host: RoomHost, room: RoomCombat): void {
  const { view, cave, threat, packSize } = room;
  const pursuit = view.kind === 'pursuit';
  const pool = cave ? ['zombie', 'skeleton', 'munak'] : ['poring', 'lunatic', 'fabre'];
  const opening = !cave && !pursuit && view.index === 0;
  room.packsLeft--;
  for (let i = 0; i < packSize; i++) {
    const angle = pursuit ? Math.PI + (i / packSize - 0.5) * 1.6
      : view.index + 0.9 * room.packsLeft + i * 2 * Math.PI / packSize;
    const point = nearby(host, room, angle, 150 + (i % 3) * 28);
    const flanker = pursuit && threat >= 3 && i === 1;
    const defId = flanker ? (cave ? 'skel_archer' : 'chonchon')
      : opening ? 'poring' : pool[(i + room.packsLeft) % pool.length]!;
    spawnEnemy(host, room, defId, point, pursuit && threat >= 2 && i === 0);
  }
  room.nextPackMs = pursuit ? 3700 : 5650;
}

/** 由初始化或已驗證的過門請求建立房間。保留角色、軌道、傷勢與累計戰利品。 */
export function startRoom(host: RoomHost, kind: RoomCombatState['kind'], index: number, threat: number): void {
  const { x: centerX, y: centerY } = roomCenter(host, kind, index);
  host.playerX = centerX;
  host.playerY = centerY;
  host.playerVx = host.playerVy = 0;
  host.moving = false;
  if (host.battlePet) {
    host.battlePet.x = centerX;
    host.battlePet.y = centerY;
    host.battlePet.moving = false;
  }
  const cave = host.waveState.script.stageId === 'payon_cave';
  const count = kind === 'pursuit' ? 3 + threat : 2 + Math.min(index, 3);
  const packSize = Math.round(count * host.difficulty.count);
  const packsLeft = kind === 'boss' ? 0 : kind === 'pursuit' ? 2 : 3;
  const view: RoomCombatState = {
    kind, index, centerX, centerY, radius: ROOM_RADIUS, cleared: false, remaining: packsLeft * packSize || 1,
  };
  const room: RoomCombat = {
    view, cave, threat, packSize, packsLeft, nextPackMs: 0, nextWarningMs: 1250,
    warnings: 0, sealsLeft: kind === 'boss' ? 10 : 2, freezeMs: 0,
  };
  host.roomCombat = room;
  if (kind === 'boss') {
    view.bossId = cave ? 'moonlight' : 'mastering';
    room.boss = spawnEnemy(host, room, view.bossId, nearby(host, room, 0, 185));
    view.bossHp = view.bossMaxHp = room.boss.maxHp;
  } else {
    spawnPack(host, room);
  }
}

/** 僅容許清房後切換一次。追兵的觸發與返回路線由選門流程決定。 */
export function enterRoom(
  this: RoomHost & Pick<BattleSimulationContext, 'getState' | 'dead' | 'summary'>,
  kind: RoomCombatState['kind'], index: number, threat: number,
): BattleState {
  const view = this.roomCombat?.view;
  if (view?.cleared && view.kind !== 'boss' && !this.dead && !this.summary) {
    startRoom(this, kind, index, threat);
  }
  return this.getState();
}

/** 王房清空且玩家已確認獎勵後，沿用正式結算入口產生單一摘要。 */
export function finishRooms(
  this: Pick<BattleSimulationContext, 'roomCombat' | 'finishBattle' | 'getState' | 'dead' | 'summary'>,
): BattleState {
  const view = this.roomCombat?.view;
  if (view?.cleared && view.kind === 'boss' && !this.dead && !this.summary) this.finishBattle(true, false);
  return this.getState();
}

/** 成功應對一次頭目機關即反傷一成。沿用命中、傷害數字、擊殺與掉落紀錄。 */
function counterBoss(host: Pick<BattleSimulationContext, 'applyRawDamageToMonster' | 'events'>, boss: RuntimeMonster): void {
  const damage = Math.ceil(boss.maxHp / 10);
  host.applyRawDamageToMonster(boss, damage, false, 'roomCounter', 'neutral');
  host.events.push({ type: 'fx', fx: 'fx_arrow_repel_hit', x: boss.x, y: boss.y, radius: 82, durationMs: 360 });
}

/** 在固定步內處理有限增援及互斥的預警。凍結只暫停敵方時鐘。 */
export function advanceRoom(
  host: RoomHost & Pick<BattleSimulationContext, 'hurtPlayer' | 'emitShake' | 'applyRawDamageToMonster'>, room: RoomCombat, dtMs: number,
): void {
  if (room.freezeMs > 0) {
    room.freezeMs = Math.max(0, room.freezeMs - dtMs);
    return;
  }
  const { view, cave, boss } = room;
  if (room.packsLeft && (room.nextPackMs -= dtMs) <= 0) spawnPack(host, room);
  if (room.jumping?.dead || boss?.dead || !host.monsters.some(m => !m.dead) || (cave && !room.sealsLeft)) {
    room.jumping = undefined;
    view.warning = undefined;
    return;
  }
  if (!view.warning) {
    room.nextWarningMs -= dtMs;
    if (room.nextWarningMs > 0) return;
    if (!cave) {
      room.elevation = 0;
      room.jumping = boss ?? host.monsters.find(m => !m.dead && m.defId === 'poring');
      if (!room.jumping) return;
    }
    const point = cave ? nearby(host, room, room.warnings * 2.4, 112) : { x: host.playerX, y: host.playerY };
    const durationMs = cave ? 2050 : boss ? 1150 : 1350;
    view.warning = { ...point, radius: cave ? 64 : boss ? 90 : 64, durationMs, remainingMs: durationMs };
    return;
  }
  const { x, y, radius, remainingMs } = view.warning;
  if (remainingMs > dtMs) {
    // 前半段蓄力，起跳後的位置同時供命中判定和畫面使用，落點不再追蹤玩家。
    if (room.jumping && remainingMs - dtMs < 740) {
      const t = 1 - (remainingMs - dtMs) / 740;
      const step = 1 - (remainingMs - dtMs) / Math.min(740, remainingMs);
      room.jumping.x += step * (x - room.jumping.x);
      room.jumping.y += step * (y - room.jumping.y);
      room.elevation = 4 * t * (1 - t) * (boss ? 132 : 76);
    }
    view.warning = { ...view.warning, remainingMs: remainingMs - dtMs };
    return;
  }
  view.warning = undefined;
  room.warnings++;
  const inside = Math.hypot(host.playerX - x, host.playerY - y) <= radius;
  if (cave) {
    // 符印熄滅時站在圈內即可封印。本房召喚額度有限，避免只剩亡者仍不停召喚。
    room.sealsLeft--;
    room.nextWarningMs = boss ? 2150 : 2900;
    if (inside && boss) counterBoss(host, boss);
    if (!inside) spawnEnemy(host, room, boss ? 'munak' : 'skeleton', { x, y });
    host.events.push({ type: 'fx', fx: inside ? 'fx_blessing' : 'fx_smoke', x, y, radius, durationMs: 450 });
    return;
  }
  const attacker = room.jumping;
  room.jumping = undefined;
  room.nextWarningMs = boss ? (room.warnings % 2 ? 650 : 4600) : 2700;
  if (!attacker || attacker.dead) return;
  attacker.x = x;
  attacker.y = y;
  attacker.meleeAnimLeftMs = 420;
  attacker.attackCooldownMs = 750;
  host.events.push({ type: 'fx', fx: 'fx_smoke', x, y, radius, durationMs: 420 });
  host.emitShake(120, boss ? 4 : 2);
  if (!inside && boss) counterBoss(host, boss);
  if (inside) host.hurtPlayer(attacker.damage * (boss ? 1 : 2), attacker, true, undefined, { kind: 'boss' });
}

/** 死亡清理後判定。收取散落物並移除所有可能越房命中的攻擊。 */
export function checkRoomClear(
  host: Pick<BattleSimulationContext, 'dead' | 'monsters' | 'pickups' | 'collectPickup' | 'projectiles' | 'zones'
    | 'moving' | 'playerVx' | 'playerVy' | 'playerStatuses' | 'scheduled' | 'skillDash' | 'mirrorImage'
    | 'battlePet' | 'vending' | 'vendingMachines'>, room: RoomCombat,
): void {
  const { view } = room;
  view.remaining = host.monsters.length + room.packsLeft * room.packSize;
  if (room.boss) view.bossHp = Math.max(0, room.boss.hp);
  if (host.dead || view.remaining || view.cleared) return;
  view.cleared = true;
  room.jumping = undefined;
  view.warning = undefined;
  // 搬運中的掉落仍在地上清單。先撤銷寵物的搬運參照，避免下一房再次交付。
  if (host.battlePet) {
    host.battlePet.cargo = undefined;
    host.battlePet.target = undefined;
  }
  for (const pickup of host.pickups) {
    if (!pickup.dead) host.collectPickup(pickup, pickup.kind === 'gem');
  }
  host.pickups.length = 0;
  host.projectiles.length = 0;
  host.zones.length = 0;
  host.scheduled.length = 0;
  host.playerStatuses = [];
  host.moving = false;
  host.playerVx = host.playerVy = 0;
  host.skillDash = null;
  host.vending = null;
  host.vendingMachines.length = 0;
  host.mirrorImage = undefined;
}

/** 套用已持有的道具效果，數量由呼叫端在成功後扣除。 */
export function useRoomItem(
  this: Pick<BattleSimulationContext, 'roomCombat' | 'phase' | 'dead' | 'hp' | 'stats' | 'healPlayer'
    | 'addOrRefreshBuff' | 'monsters' | 'events' | 'playerX' | 'playerY'>,
  id: 'heal' | 'speed' | 'freeze',
): boolean {
  const room = this.roomCombat;
  if (!room || room.view.cleared || this.phase !== 'running' || this.dead) return false;
  if (id === 'heal') {
    if (this.hp >= this.stats.maxHp) return false;
    this.healPlayer(this.stats.maxHp * 0.4);
  } else if (id === 'speed') {
    this.addOrRefreshBuff('speed', 0.4, 6000);
  } else {
    if (room.freezeMs > 0 || !this.monsters.length) return false;
    room.freezeMs = 3000;
    for (const monster of this.monsters) {
      monster.statuses.freezeMs = Math.max(room.freezeMs, monster.statuses.freezeMs);
    }
  }
  this.events.push({ type: 'fx', fx: id === 'freeze' ? 'fx_frost_nova' : 'fx_blessing',
    x: this.playerX, y: this.playerY, radius: id === 'freeze' ? 180 : 58, durationMs: 500 });
  return true;
}
