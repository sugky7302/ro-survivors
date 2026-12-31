import { hasWalkableLine, sweepGroundMotion } from '@engine';
import { MonsterChaseNavigation } from '../spawning/monster-chase-navigation';
import { buildRoomLayout, roomBounds, shopLayout } from './room-layout';
import { roomPlate } from './room-plate';
import { RoomPractice, roomPractices } from './room-practice';
import { createRuntimeMonster, type RuntimeMonster } from '../spawning/wave-spawner';
import type { BattleSimulationContext } from './battle-simulation-context';
import type { BattleState } from './battle-state';
import type { RoomCombat, RoomCombatState } from './room-combat-state';

export type { RoomCombatState } from './room-combat-state';

/** 進房及分批增援共用的戰場操作，沿用原本的怪物索引與事件。 */
type RoomHost = Pick<BattleSimulationContext,
  | 'roomCombat' | 'battlePet' | 'mapBounds' | 'monsterNavigation' | 'playerX' | 'playerY' | 'playerVx' | 'playerVy' | 'moving'
  | 'config' | 'seed' | 'waveState' | 'difficulty' | 'elapsedMs' | 'nextEntityId' | 'addMonster' | 'events' | 'monsters'
>;

/** 優先在玩家能直線到達的位置生成。狹窄地形採用最遠的可達點。 */
function nearby(host: RoomHost, angle: number, distance: number) {
  const origin = { x: host.playerX, y: host.playerY };
  const bounds = host.mapBounds;
  let best = origin;
  let farthest = 0;
  for (let i = 0; i < 12; i++) {
    const a = angle + i * Math.PI / 6;
    const to = { x: origin.x + Math.cos(a) * distance, y: origin.y + Math.sin(a) * distance };
    const point = sweepGroundMotion(bounds, origin, to, false);
    const crowded = host.monsters.some(m => !m.dead && Math.hypot(point.x - m.x, point.y - m.y) < m.radius + 20);
    const reached = Math.hypot(point.x - origin.x, point.y - origin.y) - (crowded ? 28 : 0);
    if (reached >= distance - 1) return point;
    if (reached > farthest) {
      farthest = reached;
      best = point;
    }
  }
  return best;
}

/** 進入第二房和第五房時提高怪物生命。 */
function roomGrowth(index: number): number {
  return Math.min(2, Math.ceil(index / 3));
}

// 普通配裝以約一分鐘清房為目標。提高難度會讓更多怪物同時進場，不增加整房總數。
const EMPTY_ROOM_DELAY_MS = 2000;
// 正確處理機關可削減首領生命，洞穴召喚數也受同一上限約束。
const BOSS_COUNTERS = 40;

/** 一般房固定五十隻。依難度與房序縮短暖身，讓末段的群體技能有更多目標。 */
function fightPacks(index: number, count: number): readonly number[] {
  if (count >= 3.5) return index ? [11, 12, 13, 14] : [7, 8, 10, 12, 13];
  if (count >= 1.5) return index ? [5, 6, 6, 7, 8, 9, 9] : [3, 5, 5, 6, 7, 7, 8, 9];
  if (count >= 1.25 && index) return [4, 5, 5, 6, 6, 7, 8, 9];
  if (count >= 1.25 || index) return [3, 4, 4, 5, 5, 6, 7, 7, 9];
  return [2, 3, 3, 4, 4, 5, 6, 7, 8, 8];
}

/** 只計未生成的波次。訓練木樁會直接取消剩餘增援。 */
function pendingEnemies(sizes: readonly number[], packsLeft: number): number {
  let total = 0;
  for (let i = sizes.length - packsLeft; i < sizes.length; i++) total += sizes[i]!;
  return total;
}

/** 依房型與進度套用強度。一般房以持續作戰調整生命與起手時間，保留原始擊殺獎勵。 */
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
  const growth = roomGrowth(view.index);
  const pursuit = view.kind === 'pursuit' ? room.threat : 0;
  // 同一角色可從任意地點出發。每過一房增加一級，換樓或重選地點不額外疊加。
  const level = host.config.character.level + view.index;
  const regularHp = view.kind === 'fight' ? 9 + growth * 2 : 12 + growth * 6 + pursuit * 4;
  const rawHp = boss ? 24000 : regularHp * (elite ? 2 : 1);
  // 怪物也會取得等級防禦。生命採平方根成長，避免高等角色換回初始裝備後無法清房。
  const hp = Math.round(rawHp * (1 + Math.sqrt(level - 1) / (boss ? 10 : 16)) * host.difficulty.hp);
  const rawDamage = view.kind === 'fight' ? 1 : boss ? 3 : elite ? 4 : 2;
  const damage = Math.round(rawDamage * (1 + (level - 1) * 0.025) * host.difficulty.damage);
  const monster: RuntimeMonster = {
    ...base, hp, maxHp: hp, damage, baseDamage: damage,
    // 近身起手前留出普攻時間，讓短武器能在第一輪包圍合攏前打出第一擊。
    attackCooldownMs: view.kind === 'fight' ? 2700 : base.attackCooldownMs,
    scale: defId === 'mastering' ? 2.2 : base.scale,
    // 月夜貓以有出手時間的短程攻擊搭配符印，不啟用原關卡整套首領招式。
    def: {
      ...base.def, level,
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
  const { view, cave, threat } = room;
  const pursuit = view.kind === 'pursuit';
  const pool = cave ? ['zombie', 'skeleton', 'munak'] : ['poring', 'lunatic', 'fabre'];
  const opening = !cave && !pursuit && view.index === 0;
  const packSize = room.packSizes[room.packSizes.length - room.packsLeft]!;
  room.packsLeft--;
  for (let i = 0; i < packSize; i++) {
    const angle = pursuit ? Math.PI + (i / packSize - 0.5) * 1.6
      : view.index + 0.9 * room.packsLeft + i * 2 * Math.PI / packSize;
    const point = nearby(host, angle, pursuit ? 150 + (i % 3) * 28 : (view.index ? 345 : 195) + (i % 3) * 40);
    const flanker = pursuit && threat >= 3 && i === 1;
    const defId = flanker ? (cave ? 'skel_archer' : 'chonchon')
      : opening ? 'poring' : pool[(i + room.packsLeft) % pool.length]!;
    spawnEnemy(host, room, defId, point, pursuit && threat >= 2 && i === 0);
  }
  // 後續房的包圍圈較遠，延後殘敵尚存時的增援。全滅仍沿用短間隔。
  room.nextPackMs = pursuit ? 3700 : view.index ? 7400 : 5650;
}

/** 由初始化或已驗證的過門請求建立房間。保留角色、軌道、傷勢與累計戰利品。 */
export function startRoom(
  host: RoomHost, kind: RoomCombatState['kind'], index: number, threat: number, doorCount = 3,
  practice?: () => BattleSimulationContext,
): void {
  const cave = host.waveState.script.stageId === 'payon_cave';
  const theme = cave ? 'cave' : 'field';
  const layout = practice ? shopLayout(theme, doorCount) : buildRoomLayout(theme, kind, index, kind === 'boss' ? 1 : doorCount, host.seed, host.config.roomFloor);
  host.mapBounds = roomBounds(layout);
  // 流場和視線快取都以舊房的遮罩為準。重建後，上一房的繞路不會影響新怪物。
  host.monsterNavigation = new MonsterChaseNavigation(host.mapBounds);
  const { spawnX: centerX, spawnY: centerY } = host.mapBounds;
  host.playerX = centerX;
  host.playerY = centerY + (practice ? layout.tileSize * 2.6 : 0);
  host.playerVx = host.playerVy = 0;
  host.moving = false;
  if (host.battlePet) {
    host.battlePet.x = centerX;
    host.battlePet.y = host.playerY;
    host.battlePet.moving = false;
  }
  const pursuitSize = Math.round((3 + threat) * host.difficulty.count);
  const packSizes = kind === 'boss' ? [] : kind === 'pursuit' ? [pursuitSize, pursuitSize] : fightPacks(index, host.difficulty.count);
  const packsLeft = packSizes.length;
  const view: RoomCombatState = {
    kind, index, centerX, centerY, layout, cleared: false, remaining: kind === 'boss' ? 1 : pendingEnemies(packSizes, packsLeft),
    radius: Math.max(layout.rows.length, layout.rows[0]!.length) * layout.tileSize / 2,
  };
  const room: RoomCombat = {
    view, cave, threat, packSizes, packsLeft, nextPackMs: 0, nextWarningMs: 1250,
    warnings: 0, sealsLeft: kind === 'boss' ? BOSS_COUNTERS : 2, freezeMs: 0,
  };
  host.roomCombat = room;
  if (!practice) view.plate = roomPlate(view, host.seed, host.config.roomFloor);
  if (practice) {
    view.cleared = true;
    view.remaining = room.packsLeft = 0;
    const practiceSession = new RoomPractice(view, practice);
    roomPractices.set(room, practiceSession);
    view.shop = practiceSession.view;
    return;
  }
  if (kind === 'boss') {
    view.bossId = cave ? 'moonlight' : 'mastering';
    room.boss = spawnEnemy(host, room, view.bossId, nearby(host, 0, 185));
    view.bossHp = view.bossMaxHp = room.boss.maxHp;
  } else {
    spawnPack(host, room);
  }
}

/** 僅容許清房後切換一次。追兵的觸發與返回路線由選門流程決定。 */
export function enterRoom(
  this: RoomHost & Pick<BattleSimulationContext, 'getState' | 'dead' | 'summary'>,
  kind: RoomCombatState['kind'], index: number, threat: number, doorCount?: number,
  practice?: () => BattleSimulationContext,
): BattleState {
  const view = this.roomCombat?.view;
  if (view?.cleared && view.kind !== 'boss' && !this.dead && !this.summary) {
    startRoom(this, kind, index, threat, doorCount, kind === 'fight' ? practice : undefined);
  }
  return this.getState();
}

/** 重設當前商店的測試數字，未進入商店時不改動正式戰況。 */
export function resetRoomDummy(this: Pick<BattleSimulationContext, 'roomCombat' | 'getState'>): BattleState {
  const room = this.roomCombat;
  const practice = room && roomPractices.get(room);
  if (room && practice) {
    practice.reset();
    room.view.shop = practice.view;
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

/** 成功應對頭目機關時依最大生命反傷。沿用命中、傷害數字、擊殺與掉落紀錄。 */
function counterBoss(host: Pick<BattleSimulationContext, 'applyRawDamageToMonster' | 'events'>, boss: RuntimeMonster): void {
  const damage = Math.ceil(boss.maxHp / BOSS_COUNTERS);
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
  if (room.packsLeft) {
    // 清完本波後只留短暫喘息。上一波還有多人時暫緩增援，首房必須全滅才推進。
    const alive = host.monsters.reduce((count, monster) => count + Number(!monster.dead), 0);
    if (view.kind === 'fight' && !alive) room.nextPackMs = Math.min(room.nextPackMs, EMPTY_ROOM_DELAY_MS);
    room.nextPackMs -= dtMs;
    if (room.nextPackMs <= 1e-6 && (view.kind === 'pursuit' || alive <= (view.index === 0 ? 0 : 1))) {
      spawnPack(host, room);
    }
  }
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
      // 未取得直達玩家的路線時仍須讓怪物沿流場追擊，不能隔牆跳進另一個房段。
      const { isWalkable, walkCells } = host.mapBounds;
      if (!hasWalkableLine(isWalkable, room.jumping.x, room.jumping.y, host.playerX, host.playerY, walkCells)) {
        room.jumping = undefined;
        return;
      }
    }
    const point = cave ? nearby(host, room.warnings * 2.4, 112) : { x: host.playerX, y: host.playerY };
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
      const next = sweepGroundMotion(host.mapBounds, room.jumping, {
        x: room.jumping.x + step * (x - room.jumping.x), y: room.jumping.y + step * (y - room.jumping.y),
      }, false);
      room.jumping.x = next.x;
      room.jumping.y = next.y;
      room.elevation = 4 * t * (1 - t) * (boss ? 132 : 76);
    }
    view.warning = { ...view.warning, remainingMs: remainingMs - dtMs };
    return;
  }
  view.warning = undefined;
  room.warnings++;
  const inside = Math.hypot(host.playerX - x, host.playerY - y) <= radius &&
    hasWalkableLine(host.mapBounds.isWalkable, x, y, host.playerX, host.playerY, host.mapBounds.walkCells);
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
  // 其他怪物的分離推力可能改變起跳點。被牆角擋下時不可直接瞬移到預警區。
  if (!hasWalkableLine(host.mapBounds.isWalkable, attacker.x, attacker.y, x, y, host.mapBounds.walkCells)) return;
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
    | 'moving' | 'playerVx' | 'playerVy' | 'playerStatuses' | 'scheduled' | 'skills' | 'skillDash' | 'mirrorImage'
    | 'battlePet' | 'vending' | 'vendingMachines'>, room: RoomCombat,
): void {
  const { view } = room;
  view.remaining = host.monsters.length + pendingEnemies(room.packSizes, room.packsLeft);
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
  // 回音與詠唱落點由技能槽另外保存，不能在新房間沿用舊目標。
  for (const slot of host.skills) {
    slot.echoes = undefined;
    slot.echoGroundCast = undefined;
    slot.echoDelayMs = 0;
    slot.groundCast = undefined;
    if (slot.castingMs > 0 && slot.phases) slot.phases.castMs = slot.castingTotalMs;
    slot.castingMs = 0;
  }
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
