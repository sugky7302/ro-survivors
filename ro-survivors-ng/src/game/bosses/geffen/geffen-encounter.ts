import { MonsterTier } from '../../monsters/monster.constants';
import type { BattleEvent } from '../../events/battle-event';
import type { BattleMapBounds } from '../../runtime/battle-input';
import type { RuntimeMonster } from '../../spawning/wave-spawner';
import type { BossMinion, Point } from '../cast';

const RUNNER = 'kobold_runner';
const BANNER = 'kobold_banner';
const BANNER_RADIUS = 650;
const DUEL_RADIUS = 340;
const BANNER_BUFF = 1.3;
const KOBOLD_MINIONS = new Set(['kobold', 'kobold_2', 'kobold_3', 'kobold_archer', RUNNER]);

/** 提供專屬遭遇共享的召喚、存活查詢與玩家位移。 */
export interface GeffenCombatHost {
  readonly enemies: readonly RuntimeMonster[];
  readonly maxPlayerHp: number;
  readonly tier3: boolean;
  enemyById?(id: number): RuntimeMonster | undefined;
  spawnMinion(defId: string, point: Point, quiet?: boolean): RuntimeMonster | undefined;
  despawnMinion(monster: BossMinion): void;
  forcePlayer(point: Point): void;
  slowPlayer(factor: number, durationMs?: number): void;
}

/** 以目前時間、地形和玩家狀態驅動這一步犬妖演出。 */
interface EncounterHost {
  readonly nowMs: number;
  readonly bounds: BattleMapBounds;
  readonly geffen?: GeffenCombatHost;
  emit(event: BattleEvent): void;
  target(): Point | undefined;
  hurt(damage: number): void;
}

/** 追蹤可抵達首領的跑者與集結時限。 */
interface Rally {
  readonly endsAt: number;
  readonly runners: RuntimeMonster[];
  lastTick: number;
}

/** 記錄決鬥邊界、玩家選定的一側及碰撞冷卻。 */
interface Duel extends Point {
  readonly startsAt: number;
  readonly endsAt: number;
  inside?: boolean;
  nextHitAt: number;
}

/** 追蹤旗幟及等待還原倍率的怪物。 */
interface Banner {
  readonly object: RuntimeMonster;
  readonly buffed: Set<RuntimeMonster>;
  lastTick: number;
}

/** 獨立保存每隻犬妖首領的持續機制。 */
interface LeaderState {
  stacks: number;
  rally?: Rally;
  duel?: Duel;
  banner?: Banner;
}

/** 從舊快照讀取可索引的資料物件。 */
function record(raw: unknown): Record<string, unknown> | undefined {
  return raw !== null && typeof raw === 'object' && !Array.isArray(raw) ? raw as Record<string, unknown> : undefined;
}

/** 拒絕快照中的無效時間與座標。 */
function finite(raw: unknown): raw is number {
  return typeof raw === 'number' && Number.isFinite(raw);
}

/** 解除旗幟加成，使用結算時的生命狀態還原傷害。 */
function removeBannerBuff(enemy: RuntimeMonster): void {
  enemy.speedMult /= BANNER_BUFF;
  if (!enemy.dead) enemy.damage = Math.max(1, Math.round(enemy.damage / BANNER_BUFF));
}

/** 清除旗幟的單一受益者及其既有倍率。 */
function unbuff(banner: Banner, enemy: RuntimeMonster): void {
  removeBannerBuff(enemy);
  banner.buffed.delete(enemy);
}

/** 以地面世界座標計算演出目標位置。 */
function toward(center: Point, angle: number, distance: number): Point {
  return { x: center.x + Math.cos(angle) * distance, y: center.y + Math.sin(angle) * distance };
}

/** 驅動犬妖首領的旗幟、來援與決鬥。每場類別實例隔離其首領狀態。 */
export class GeffenEncounter {
  private readonly leaders = new WeakMap<RuntimeMonster, LeaderState>();

  /** 接收共用移動掃掠，用於讓跑者避開碰撞。 */
  constructor(private readonly travel: (bounds: BattleMapBounds, from: Point, to: Point) => Point) {}

  /** 結束首領機制，解除仍生效的位移與旗幟倍率。 */
  cancel(leader: RuntimeMonster): void {
    const state = this.leaders.get(leader);
    if (state?.rally) {
      for (const runner of state.rally.runners) runner.vx = runner.vy = 0;
    }
    if (state?.banner) {
      for (const enemy of state.banner.buffed) unbuff(state.banner, enemy);
    }
    this.leaders.delete(leader);
  }

  /** 取得跑者已抵達而累積的減傷。 */
  guard(leader: RuntimeMonster): number {
    return (this.leaders.get(leader)?.stacks ?? 0) * 0.05;
  }

  /** 依場次時鐘輸出可供繪製的決鬥範圍。 */
  duelView(leader: RuntimeMonster, now: number) {
    const duel = this.leaders.get(leader)?.duel;
    if (!duel) return;
    const grow = Math.min(1, (now - duel.startsAt) / 700);
    const fade = Math.min(1, (duel.endsAt + 500 - now) / 500);
    return { x: duel.x, y: duel.y, radius: DUEL_RADIUS, grow, opacity: Math.max(0, fade) };
  }

  /** 旗幟仍存在時輸出其加成範圍。 */
  bannerView(leader: RuntimeMonster) {
    const banner = this.leaders.get(leader)?.banner;
    if (!banner || banner.object.dead) return;
    return { x: banner.object.x, y: banner.object.y, radius: BANNER_RADIUS };
  }

  /** 原作 hF。跑者朝頭目前進，抵達後加一層常駐防禦。 */
  startRally(leader: RuntimeMonster, host: EncounterHost, rng: () => number, safe: (point: Point) => Point): void {
    host.emit({
      type: 'announce', key: 'battle.announcement.theKoboldsRallyToNameKillThemBeforeTheyArrive',
      args: { name: leader.def.announcementNameKey ?? leader.def.name },
    });
    host.emit({ type: 'shake', durationMs: 400, magnitude: 5 });
    if (!host.geffen) return;
    const runners: RuntimeMonster[] = [];
    const angle = rng() * Math.PI * 2;
    for (let side = 0; side < 4; side++) {
      const direction = angle + Math.PI / 2 * side;
      const row = toward(leader, direction, 720);
      for (const offset of [-70, 0, 70]) {
        const runner = host.geffen.spawnMinion(RUNNER, safe(toward(row, direction + Math.PI / 2, offset)));
        if (!runner) continue;
        runner.maxHp = runner.hp = Math.max(1, Math.round(runner.maxHp * 0.4));
        runners.push(runner);
      }
    }
    this.stateFor(leader).rally = { runners, endsAt: host.nowMs + 12_000, lastTick: host.nowMs };
  }

  /** 原作 pF。柵欄於 700 ms 內升起，從 420 ms 起保留玩家所在一側。 */
  startDuel(leader: RuntimeMonster, center: Point, host: EncounterHost, safe: (point: Point) => Point): void {
    const angle = Math.atan2(leader.y - center.y, leader.x - center.x);
    host.emit({ type: 'announce', key: 'battle.announcement.duelThePalisadeWonTLetAnyoneOutUntilItFalls' });
    host.emit({ type: 'fx', x: leader.x, y: leader.y, radius: 52, fx: 'fx_smoke', strKey: 'fx_smoke' });
    Object.assign(leader, safe(toward(center, angle, DUEL_RADIUS * 0.45)));
    host.emit({ type: 'fx', x: leader.x, y: leader.y, radius: 52, fx: 'fx_smoke', strKey: 'fx_smoke' });
    this.stateFor(leader).duel = { ...center, startsAt: host.nowMs, endsAt: host.nowMs + 20_000, nextHitAt: host.nowMs };
  }

  /** 原作 uF。每場同時最多一面旗幟。 */
  startBanner(leader: RuntimeMonster, aim: Point, host: EncounterHost, safe: (point: Point) => Point): number {
    if (!host.geffen) return 1000;
    if (host.geffen.enemies.some((enemy) => enemy.defId === BANNER && !enemy.dead)) return 500;
    const direction = Math.atan2(leader.y - aim.y, leader.x - aim.x);
    const object = host.geffen.spawnMinion(BANNER, safe(toward(leader, direction, 150)));
    if (!object) return 1000;
    object.maxHp = object.hp = Math.max(1, Math.round(leader.maxHp * 0.03));
    host.emit({ type: 'fx', x: object.x, y: object.y, radius: 34, fx: 'fx_smoke', strKey: 'fx_smoke' });
    host.emit({
      type: 'announce', key: 'battle.announcement.tribalBannerBreakItItEmpowersTheKoboldsAndHealsName',
      args: { name: leader.def.announcementNameKey ?? leader.def.name },
    });
    this.stateFor(leader).banner = { object, buffed: new Set(), lastTick: host.nowMs };
    return 1000;
  }

  /** 以同一模擬步依序處理來援、決鬥與旗幟。 */
  advance(leader: RuntimeMonster, host: EncounterHost): void {
    const state = this.leaders.get(leader);
    if (!state || !host.geffen) return;
    if (state.rally && !this.advanceRally(leader, state, state.rally, host)) state.rally = undefined;
    if (state.duel && !this.advanceDuel(leader, state.duel, host)) state.duel = undefined;
    if (state.banner && !this.advanceBanner(leader, state.banner, host)) state.banner = undefined;
  }

  /** 新局以穩定 ID 保存跑者與旗幟。舊局保留原本的跑者格式。 */
  snapshot(leader: RuntimeMonster, stable = false) {
    const state = this.leaders.get(leader);
    if (!state) return;
    const rally = state.rally && {
      endsAt: state.rally.endsAt,
      runners: state.rally.runners.filter((runner) => !runner.dead).map(({ id, x, y, hp, maxHp }) =>
        stable ? { id } : { x, y, hp, maxHp }),
      ...(stable && { lastTick: state.rally.lastTick }),
    };
    const banner = stable && state.banner && {
      objectId: state.banner.object.id, lastTick: state.banner.lastTick,
      buffed: [...state.banner.buffed].filter((unit) => !unit.dead).map(({ id }) => id),
    };
    return { stacks: state.stacks, ...(stable && { stable: true as const }), ...(rally && { rally }),
      ...(banner && { banner }), ...(state.duel && { duel: { ...state.duel } }) };
  }

  /** 只有已保存整個戰場的快照才以 ID 重新繫結跑者與旗幟。 */
  resume(
    leader: RuntimeMonster, saved: unknown, now: number, spawn: GeffenCombatHost['spawnMinion'],
    find?: (id: number) => RuntimeMonster | undefined,
  ): void {
    if (leader.defId !== 'kobold_leader') return;
    const data = record(saved);
    if (!data) return;
    const state = this.stateFor(leader);
    const stacks = data['stacks'];
    if (finite(stacks)) state.stacks = Math.min(6, Math.max(0, Math.floor(stacks)));
    const rally = record(data['rally']);
    const endsAt = rally?.['endsAt'];
    if (finite(endsAt) && endsAt > now && Array.isArray(rally?.['runners'])) {
      const runners: RuntimeMonster[] = [];
      for (const raw of rally['runners'].slice(0, 12)) {
        const values = record(raw);
        if (data['stable'] === true) {
          const id = values?.['id'];
          const runner = finite(id) ? find?.(id) : undefined;
          if (runner?.defId === RUNNER && !runner.dead) runners.push(runner);
          continue;
        }
        const x = values?.['x'];
        const y = values?.['y'];
        const hp = values?.['hp'];
        const maxHp = values?.['maxHp'];
        if (!finite(x) || !finite(y) || !finite(hp) || !finite(maxHp) || hp <= 0 || maxHp < hp) continue;
        const runner = spawn(RUNNER, { x, y }, true);
        if (!runner) continue;
        runner.hp = hp;
        runner.maxHp = maxHp;
        runners.push(runner);
      }
      const lastTick = rally['lastTick'];
      state.rally = { endsAt, runners, lastTick: finite(lastTick) ? Math.min(lastTick, now) : now };
    }

    const banner = record(data['banner']);
    const bannerId = banner?.['objectId'];
    if (data['stable'] === true && finite(bannerId) && Array.isArray(banner?.['buffed'])) {
      const object = find?.(bannerId);
      const buffed = new Set<RuntimeMonster>();
      for (const id of banner['buffed']) {
        const unit = finite(id) ? find?.(id) : undefined;
        if (unit && !unit.dead) buffed.add(unit);
      }
      if (object?.defId === BANNER && !object.dead) {
        const lastTick = banner['lastTick'];
        state.banner = { object, buffed, lastTick: finite(lastTick) ? Math.min(lastTick, now) : now };
      } else {
        for (const unit of buffed) removeBannerBuff(unit);
      }
    }

    const duel = record(data['duel']);
    const x = duel?.['x'];
    const y = duel?.['y'];
    const start = duel?.['startsAt'];
    const end = duel?.['endsAt'];
    const hit = duel?.['nextHitAt'];
    const inside = duel?.['inside'];
    if (finite(x) && finite(y) && finite(start) && finite(end) && finite(hit)
      && start <= now && end > start && now < end + 500) {
      state.duel = { x, y, startsAt: start, endsAt: end, nextHitAt: hit, inside: typeof inside === 'boolean' ? inside : undefined };
    }
  }

  /** 需要開始或還原遭遇時才建立首領狀態。 */
  private stateFor(leader: RuntimeMonster): LeaderState {
    let state = this.leaders.get(leader);
    if (!state) {
      state = { stacks: 0 };
      this.leaders.set(leader, state);
    }
    return state;
  }

  /** 推進跑者並以抵達次數累積首領減傷。 */
  private advanceRally(leader: RuntimeMonster, state: LeaderState, rally: Rally, host: EncounterHost): boolean {
    const elapsed = Math.max(0, Math.min(host.nowMs, rally.endsAt) - rally.lastTick);
    rally.lastTick = host.nowMs;
    for (const runner of rally.runners) {
      if (runner.dead) continue;
      const distance = Math.hypot(leader.x - runner.x, leader.y - runner.y);
      if (distance < leader.radius + 30) {
        host.geffen?.despawnMinion(runner);
        state.stacks = Math.min(6, state.stacks + 1);
        host.emit({ type: 'fx', x: runner.x, y: runner.y, radius: 22, fx: 'fx_smoke', strKey: 'fx_smoke' });
      } else {
        const direction = Math.atan2(leader.y - runner.y, leader.x - runner.x);
        runner.facingX = Math.cos(direction) >= 0 ? 1 : -1;
        const next = this.travel(host.bounds, runner, toward(runner, direction, Math.min(distance, 165 * elapsed / 1000)));
        runner.vx = elapsed ? (next.x - runner.x) * 1000 / elapsed : 0;
        runner.vy = elapsed ? (next.y - runner.y) * 1000 / elapsed : 0;
        Object.assign(runner, next);
      }
    }
    const active = host.nowMs < rally.endsAt && rally.runners.some((runner) => !runner.dead);
    if (!active) {
      for (const runner of rally.runners) runner.vx = runner.vy = 0;
    }
    return active;
  }

  /** 限制首領與玩家的位置，並以既有冷卻處理撞擊傷害。 */
  private advanceDuel(leader: RuntimeMonster, duel: Duel, host: EncounterHost): boolean {
    if (host.nowMs >= duel.endsAt) return host.nowMs < duel.endsAt + 500;
    if (host.nowMs < duel.startsAt + 420) return true;
    const player = host.target();
    if (player) {
      const distance = Math.hypot(player.x - duel.x, player.y - duel.y);
      const angle = Math.atan2(player.y - duel.y, player.x - duel.x);
      duel.inside ??= distance < DUEL_RADIUS;
      const limit = duel.inside ? DUEL_RADIUS - 16 : DUEL_RADIUS + 16;
      if (duel.inside ? distance > limit : distance < limit) host.geffen?.forcePlayer(toward(duel, angle, limit));
      if (Math.abs(distance - DUEL_RADIUS) < 28 && host.nowMs >= duel.nextHitAt) {
        duel.nextHitAt = host.nowMs + 600;
        host.hurt(leader.damage);
      }
    }
    const distance = Math.hypot(leader.x - duel.x, leader.y - duel.y);
    const limit = DUEL_RADIUS - leader.radius;
    if (distance > limit) Object.assign(leader, toward(duel, Math.atan2(leader.y - duel.y, leader.x - duel.x), limit));
    return true;
  }

  /** 依場次時計結算旗幟治療與範圍加成。 */
  private advanceBanner(leader: RuntimeMonster, banner: Banner, host: EncounterHost): boolean {
    if (banner.object.dead) {
      for (const enemy of banner.buffed) unbuff(banner, enemy);
      return false;
    }
    const elapsed = host.nowMs - banner.lastTick;
    if (elapsed < 500) return true;
    banner.lastTick = host.nowMs;
    leader.hp = Math.min(leader.maxHp, leader.hp + leader.maxHp * 0.004 * elapsed / 1000);
    for (const enemy of host.geffen?.enemies ?? []) {
      if (enemy.dead || enemy.tier !== MonsterTier.Normal || !KOBOLD_MINIONS.has(enemy.defId)) continue;
      const inside = Math.hypot(enemy.x - banner.object.x, enemy.y - banner.object.y) < BANNER_RADIUS;
      const buffed = banner.buffed.has(enemy);
      if (inside && !buffed) {
        banner.buffed.add(enemy);
        enemy.speedMult *= BANNER_BUFF;
        enemy.damage = Math.round(enemy.damage * BANNER_BUFF);
      } else if (!inside && buffed) unbuff(banner, enemy);
    }
    return true;
  }
}
