import type { DifficultyConfig } from '../../difficulty/difficulty.types';
import type { RunSnapshotV1 } from '../../saves/run-session/run-snapshot';
import type { StageTier } from '../../stages/stages.schema';
import type { Point } from '../../bosses/cast';
import type { BattleEvent } from '../../events/battle-event';
import type { BattleMapBounds } from '../../runtime/battle-input';
import type { BattleState } from '../../runtime/battle-state';
import { createMulberry32, nearestWalkablePoint } from '@engine';

const FESTIVAL_RARE_BOSS = 'dark_snake_lord';
const FESTIVAL_RITUAL_MS = 6000;

const ARMED_AT = 1e9;
const CHANCE = 0.2;

/** 稀有首領的 v1 快照欄位。位置為空時，須先擊倒儀式的觸發首領。 */
export interface FestivalRare {
  readonly at: number;
  readonly position: Point | null;
  readonly spawned?: true;
}

/** 自共用波次讀取排程與生成倍率。儀式只更新自己的狀態及相容索引。 */
interface FestivalSchedule {
  readonly script: {
    readonly stageId?: string;
    readonly bosses: readonly unknown[];
    readonly stageTier: StageTier;
    readonly gemExpMult: number;
  };
  nextBossIndex: number;
  festivalRare?: FestivalRare;
}

/** 生成後立即套用活動倍率。怪物的其他欄位由共用工廠維護。 */
interface FestivalSpawnedBoss extends Point {
  readonly defId: string;
  readonly def: { readonly hp: number };
  hp: number;
  maxHp: number;
  damage: number;
  baseDamage: number;
}

/** 從共用工廠建立具備正常識別碼與狀態的稀有首領。 */
interface FestivalSpawnSpec extends Point {
  readonly id: number;
  readonly defId: string;
  readonly elapsedSec: number;
  readonly difficulty: DifficultyConfig;
  readonly stageTier: StageTier;
  readonly gemExpMult: number;
  readonly elite: false;
}

/** 接回同一步的時鐘、怪物清單與通知佇列。 */
interface FestivalSpawnHost<Boss extends FestivalSpawnedBoss> {
  readonly elapsedSec: number;
  readonly dtSec: number;
  readonly difficulty: DifficultyConfig;
  readonly lootGraceActive?: boolean;
  /** 分配全局唯一的戰場識別碼。 */
  nextMonsterId(): number;
  /** 依共用生成順序加入實體。 */
  addMonster(monster: Boss): void;
  /** 排入與正式 MVP 相同的登場通知。 */
  onBossAnnounce(defId: string, tier: 'mvp', x: number, y: number): void;
  /** 宿主有事件佇列時，同步發出儀式聲光。 */
  emitBattleEvent?(event: BattleEvent): void;
}

/** 原作本機節慶於開局擲骰。點香必定排入稀有頭目。 */
export function festivalRareAtStart(seed: number, incense: boolean): FestivalRare | undefined {
  const rng = createMulberry32((seed ^ 0x10a7f421) >>> 0);
  return incense || rng() < CHANCE ? { at: ARMED_AT, position: null } : undefined;
}

/** 驗證舊快照欄位，並以已登場或擊殺紀錄補足早期快照缺少的旗標。 */
function restoreFestivalRare(value: unknown, alreadySpawned: boolean): FestivalRare | undefined {
  if (typeof value !== 'object' || !value || !('at' in value) || typeof value.at !== 'number' || !Number.isFinite(value.at)) {
    return undefined;
  }
  if (value.at >= ARMED_AT) return { at: ARMED_AT, position: null };
  if (!('position' in value)) return undefined;
  const position = value.position;
  if (!position || typeof position !== 'object' || !('x' in position) || !('y' in position)
    || typeof position.x !== 'number' || typeof position.y !== 'number'
    || !Number.isFinite(position.x) || !Number.isFinite(position.y)) return undefined;
  return {
    at: value.at, position: { x: position.x, y: position.y },
    ...(alreadySpawned || ('spawned' in value && value.spawned === true) ? { spawned: true } : {}),
  };
}

/** 回傳本步跨過的儀式事件，避免續玩時重播已發生的事件。 */
function festivalRitualEvents(event: FestivalRare, previousSec: number, nowSec: number): BattleEvent[] {
  if (!event.position || event.spawned) return [];
  const start = event.at - FESTIVAL_RITUAL_MS / 1000;
  /** 容許固定步進在邊界發生浮點誤差。 */
  const crossed = (at: number) => previousSec < at - 1e-8 && nowSec >= at - 1e-8;
  const out: BattleEvent[] = [];
  for (const fraction of [0.15, 0.5, 0.85]) {
    if (crossed(start + fraction * 6)) out.push({ type: 'shake', durationMs: 400, magnitude: 3 + fraction * 4 });
  }
  if (crossed(event.at - 0.05)) {
    out.push(
      { type: 'boss_area_fx', area: { kind: 'circle', ...event.position, radius: 299 }, style: 'ink_burst' },
      { type: 'shake', durationMs: 600, magnitude: 9 },
      { type: 'sfx', sound: 'ef_thunderstorm', volume: 0.55, limit: 2 },
      { type: 'announce', key: 'battle.announcement.theEvilSnakeLordHasAwakened' },
    );
  }
  return out;
}

/** 擊殺入帳後使用同一步的落點、時鐘和事件佇列排定儀式。 */
interface FestivalDeathHost {
  readonly waveState: { festivalRare?: FestivalRare; mvpEnrageAtSec: number | null };
  readonly mapBounds: BattleMapBounds;
  readonly elapsedMs: number;
  readonly events: BattleEvent[];
}

/** 擊倒儀式觸發首領後才排程。若落點不可走，改用最近的可走位置。 */
export function awakenFestivalRare(host: FestivalDeathHost, defeated: Point & { readonly defId: string }): void {
  if (!['bacsojin', 'knight_of_windstorm'].includes(defeated.defId) || host.waveState.festivalRare?.position !== null) return;
  const { isWalkable, width, height } = host.mapBounds;
  const point = isWalkable ? nearestWalkablePoint(isWalkable, width, height, defeated.x, defeated.y) : defeated;
  host.waveState.festivalRare = {
    at: host.elapsedMs / 1000 + FESTIVAL_RITUAL_MS / 1000,
    position: { x: point.x, y: point.y },
  };
  host.waveState.mvpEnrageAtSec = null;
  if (defeated.defId === 'knight_of_windstorm') return;
  host.events.push(
    { type: 'sfx', sound: 'ef_poisonattack', volume: 0.5, limit: 2 },
    { type: 'announce', key: 'battle.ui.somethingStirsBeneathTheLake' },
  );
}

/** 在原生成步結算儀式。回傳 true 代表稀有首領已作為最終 MVP 登場。 */
export function tickFestivalRare<Boss extends FestivalSpawnedBoss>(
  state: FestivalSchedule, host: FestivalSpawnHost<Boss>, createMonster: (spec: FestivalSpawnSpec) => Boss | null,
): boolean {
  const rare = state.festivalRare;
  if (!rare?.position || rare.spawned || host.lootGraceActive) return false;
  const snow = state.script.stageId === 'snow_festival';
  if (!snow) {
    for (const event of festivalRitualEvents(rare, host.elapsedSec - host.dtSec, host.elapsedSec)) host.emitBattleEvent?.(event);
  }
  if (host.elapsedSec < rare.at - 1e-8) return false;
  const boss = createMonster({
    id: host.nextMonsterId(), defId: snow ? 'garm' : FESTIVAL_RARE_BOSS, ...rare.position, elapsedSec: host.elapsedSec,
    difficulty: host.difficulty, stageTier: state.script.stageTier, gemExpMult: state.script.gemExpMult, elite: false,
  });
  if (!boss) return false;
  // 原作洛陽關卡覆寫 bossHp 與 mobDmg（soul @2693881）。
  boss.hp = boss.maxHp = Math.max(1, Math.round(boss.maxHp * (snow ? 10_500_000 : 3_125_000) / boss.def.hp));
  boss.damage = boss.baseDamage = Math.max(1, Math.round(boss.baseDamage * 0.75));
  state.festivalRare = { ...rare, spawned: true };
  host.addMonster(boss);
  host.onBossAnnounce(boss.defId, 'mvp', boss.x, boss.y);
  return state.nextBossIndex >= state.script.bosses.length;
}

/** 有儀式落點時，以儀式取代普通 MVP 的限時。已登場後仍維持此規則。 */
export function festivalReplacesMvpClock(rare: FestivalRare | undefined): boolean {
  return Boolean(rare?.position);
}

/** 稀有首領已排入且尚未登場時，延後一般關卡勝利。 */
export function isFestivalRarePending(rare: FestivalRare | undefined): boolean {
  return Boolean(rare && !rare.spawned);
}

/** 保持 v1 首領索引同時包含已登場的稀有首領。 */
export function captureFestivalRare(state: FestivalSchedule): Pick<RunSnapshotV1, 'nextBoss' | 'festivalRare'> {
  return {
    nextBoss: state.nextBossIndex + (state.festivalRare?.spawned ? 1 : 0),
    ...(state.festivalRare && { festivalRare: { ...state.festivalRare } }),
  };
}

/** 在共用流程讀入 v1 索引後，拆回普通排程與儀式排程。 */
export function restoreFestivalSchedule(state: FestivalSchedule, snapshot: RunSnapshotV1): void {
  const scriptedBossCount = state.script.bosses.length;
  const rareId = state.script.stageId === 'snow_festival' ? 'garm' : FESTIVAL_RARE_BOSS;
  const rareWasSpawned = state.nextBossIndex > scriptedBossCount
    || snapshot.bosses.some((boss) => boss['id'] === rareId)
    || Boolean(snapshot.mvpsKilled?.includes(rareId));
  state.festivalRare = restoreFestivalRare(snapshot.festivalRare, rareWasSpawned);
  state.nextBossIndex = Math.min(scriptedBossCount, state.nextBossIndex);
}

/** 提供介面尚未登場的首領及儀式進度。等待觸發時不揭露稀有首領。 */
export function viewFestivalRare(
  rare: FestivalRare | undefined, elapsedMs: number, stageId?: string,
): { readonly nextBoss: { readonly id: string; readonly t: number };
  readonly festivalRitual: NonNullable<BattleState['wave']['festivalRitual']> } | undefined {
  if (!rare?.position || rare.spawned) return undefined;
  return {
    nextBoss: { id: stageId === 'snow_festival' ? 'garm' : FESTIVAL_RARE_BOSS, t: rare.at },
    festivalRitual: {
      ...rare.position,
      elapsedMs: Math.max(0, Math.round(elapsedMs - rare.at * 1000 + FESTIVAL_RITUAL_MS)),
    },
  };
}
