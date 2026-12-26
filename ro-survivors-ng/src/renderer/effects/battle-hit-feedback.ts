import type { BattleEvent, SceneFrame } from '@game/presentation';

/** 受擊呈現只借用位置、朝向及判斷閃白和停幀的數值。 */
interface ImpactTarget {
  readonly id: number;
  readonly x: number;
  readonly y: number;
  readonly facingX: number;
  readonly maxHp: number;
  readonly hitFlashMs: number;
}

/** 只讀取當幀的目標與玩家位置，不修改模擬器的時鐘。 */
interface ImpactFrame {
  readonly player: Pick<SceneFrame['player'], 'x' | 'y'>;
  readonly monsters: readonly ImpactTarget[];
}

/** 傷害事件的座標與命中資訊，目標由畫面另行配對。 */
export type MonsterHit = Extract<BattleEvent, { type: 'damage' }>;

export const MAX_HIT_SPARK_GROUPS_PER_FRAME = 24;
const TARGET_MATCH_RADIUS = 24;
const MONSTER_FLASH_MS = 80;
const MONSTER_RECOIL_MS = 120;
const TALENT_RECOIL_SCALE = 1.85;

/** 單次命中要發出的火花群組，位置使用世界座標。 */
export interface HitSpark {
  readonly x: number;
  readonly y: number;
  readonly count: number;
  readonly durationMs: number;
  readonly color: number;
}

/** 單隻怪物的呈現期限，時間均以視覺時鐘為準。 */
interface MonsterImpact {
  readonly flashUntilMs: number;
  readonly stopUntilMs: number;
  readonly recoilAtMs: number;
  readonly directionX: number;
  readonly directionY: number;
  readonly defeated: boolean;
  readonly recoilScale?: number;
}

/** 精靈當下的受擊姿態，位移只套用於畫面。 */
export interface MonsterImpactPose {
  readonly flash: boolean;
  readonly stopped: boolean;
  readonly recoilPixels: number;
  readonly directionX: number;
  readonly directionY: number;
}

/** 辨識可觸發怪物回饋的直接傷害，排除持續傷害與玩家受擊。 */
export function isDirectMonsterHit(event: BattleEvent): event is MonsterHit {
  return event.type === 'damage'
    && !event.isPlayerTarget
    && event.amount > 0
    && !event.status
    && !event.skillId.startsWith('status_');
}

/** 取得有暴擊回饋的直接命中階級。舊存檔與重播的布林暴擊視為第一階。 */
export function criticalMonsterHitTier(event: BattleEvent): number {
  return isDirectMonsterHit(event) && event.crit ? Math.max(1, Math.trunc(event.critTier ?? 1)) : 0;
}

/** 計算精靈停幀毫秒數，頭目死亡優先於暴擊。 */
export function monsterHitStopMs(amount: number, maxHp: number, critical: boolean, bossDefeated: boolean): number {
  if (bossDefeated) return 80;
  return critical || (maxHp > 0 && amount / maxHp >= 0.15) ? 50 : 0;
}

/** 依停幀後經過的毫秒數計算後退與回彈的像素距離。 */
export function monsterRecoilPixels(elapsedMs: number): number {
  if (elapsedMs <= 0 || elapsedMs >= MONSTER_RECOIL_MS) return 0;
  if (elapsedMs < 24) return 6 * elapsedMs / 24;
  return 6 * (1 - (elapsedMs - 24) / (MONSTER_RECOIL_MS - 24)) ** 2;
}

/** 選取命中屬性的火花顏色，未知屬性使用白色。 */
function sparkColor(element: string | undefined): number {
  switch (element) {
    case 'fire': return 0xff462f;
    case 'ice':
    case 'water': return 0x65c8ff;
    case 'wind': return 0xffdc58;
    case 'earth': return 0xc88751;
    default: return 0xffffff;
  }
}

/** 高階暴擊以少量額外火花提示。已有專屬命中特效的連刺沿用獨立的火花。 */
export function hitSparkGroups(hits: readonly MonsterHit[], reducedMotion: boolean): readonly HitSpark[] {
  const sparks: HitSpark[] = [];
  for (const hit of hits) {
    if (hit.skillId === 'pierce') continue;
    sparks.push({
      x: hit.x,
      y: hit.y,
      count: (hit.crit ? 10 + 2 * Math.min(2, Math.max(0, (hit.critTier ?? 1) - 1)) : 8) / (reducedMotion ? 2 : 1),
      durationMs: hit.crit ? 280 : 240,
      color: sparkColor(hit.element),
    });
    if (sparks.length === MAX_HIT_SPARK_GROUPS_PER_FRAME) break;
  }
  return sparks;
}

/** 將受擊區域的整數格座標組成索引鍵。 */
function cellKey(x: number, y: number): string {
  return `${x}:${y}`;
}

/** 傷害事件只有座標。以最近受傷目標配對，等距時保留不依賴目標的火花。 */
class ImpactTargets {
  private readonly cells = new Map<string, ImpactTarget[]>();

  /** 只為當幀仍有受擊標記的目標建立索引。 */
  constructor(monsters: readonly ImpactTarget[]) {
    for (const monster of monsters) {
      if (monster.hitFlashMs <= 0) continue;
      const key = cellKey(Math.floor(monster.x / TARGET_MATCH_RADIUS), Math.floor(monster.y / TARGET_MATCH_RADIUS));
      const cell = this.cells.get(key);
      if (cell) cell.push(monster);
      else this.cells.set(key, [monster]);
    }
  }

  /** 找出半徑內唯一最近的受擊目標，等距時略過配對。 */
  at(x: number, y: number): ImpactTarget | undefined {
    const cx = Math.floor(x / TARGET_MATCH_RADIUS);
    const cy = Math.floor(y / TARGET_MATCH_RADIUS);
    let candidate: ImpactTarget | undefined;
    let closest = TARGET_MATCH_RADIUS ** 2;
    for (let gy = cy - 1; gy <= cy + 1; gy++) {
      for (let gx = cx - 1; gx <= cx + 1; gx++) {
        const cell = this.cells.get(cellKey(gx, gy));
        if (!cell) continue;
        for (const monster of cell) {
          const distance = (monster.x - x) ** 2 + (monster.y - y) ** 2;
          if (distance < closest) {
            closest = distance;
            candidate = monster;
          } else if (distance === closest) {
            candidate = undefined;
          }
        }
      }
    }
    return candidate;
  }
}

/** 記錄渲染時間。所有輸入狀態與事件均為唯讀。 */
export class BattleHitFeedback {
  private readonly monsters = new Map<number, MonsterImpact>();
  private readonly iceFrostUntil = new Map<number, number>();
  private previousMonsters: readonly ImpactTarget[] = [];

  /** 依本幀事件更新受擊期限並回傳火花。前一幀的名單須保留到本次呼叫結束。 */
  consume(
    state: ImpactFrame,
    events: readonly BattleEvent[],
    now: number,
    reducedMotion: boolean,
    contactTargets?: Pick<WeakMap<BattleEvent, number>, 'get'>,
  ): readonly HitSpark[] {
    const previous = this.previousMonsters;
    this.previousMonsters = state.monsters;
    for (const [id, impact] of this.monsters) {
      if (now >= Math.max(impact.flashUntilMs, impact.stopUntilMs, impact.recoilAtMs + MONSTER_RECOIL_MS)) {
        this.monsters.delete(id);
      }
    }
    for (const [id, until] of this.iceFrostUntil) {
      if (now >= until) this.iceFrostUntil.delete(id);
    }
    if (events.length === 0) return [];

    const hits = events.filter(isDirectMonsterHit);
    const strongestHits = new Map<string, MonsterHit>();
    for (const hit of hits) {
      const key = cellKey(hit.x, hit.y);
      const current = strongestHits.get(key);
      if (!current || (!current.crit && (hit.crit || hit.amount > current.amount))) strongestHits.set(key, hit);
    }
    const defeatedPositions = new Set<string>();
    let previousById: Map<number, ImpactTarget> | undefined;
    for (const event of events) {
      if (event.type !== 'monster_die') continue;
      const key = cellKey(event.x, event.y);
      defeatedPositions.add(key);
      const boss = event.tier !== 'normal';
      const hit = strongestHits.get(key);
      if (!boss && hit && !previousById) previousById = new Map(previous.map((monster) => [monster.id, monster]));
      const maxHp = previousById?.get(event.monsterId)?.maxHp ?? 0;
      const duration = monsterHitStopMs(hit?.amount ?? 0, maxHp, hit?.crit ?? false, boss);
      if (duration === 0 || reducedMotion) {
        this.monsters.delete(event.monsterId);
        continue;
      }
      this.monsters.set(event.monsterId, {
        flashUntilMs: now + MONSTER_FLASH_MS,
        stopUntilMs: now + duration,
        recoilAtMs: Number.NEGATIVE_INFINITY,
        directionX: 0,
        directionY: 0,
        defeated: true,
      });
    }

    if (hits.length > 0 || events.some(event => event.type === 'fx' && event.fx === 'fx_trial_ice_prison_enemy')) {
      const targets = new ImpactTargets(state.monsters);
      for (const event of events) {
        if (event.type !== 'fx' || event.fx !== 'fx_trial_ice_prison_enemy') continue;
        const target = targets.at(event.x, event.y);
        if (target) this.iceFrostUntil.set(target.id, now + (event.durationMs ?? 640));
      }
      for (const hit of hits) {
        if (defeatedPositions.has(cellKey(hit.x, hit.y))) continue;
        const meleeTarget = contactTargets?.get(hit);
        const target = meleeTarget === undefined ? targets.at(hit.x, hit.y) : state.monsters.find(monster => monster.id === meleeTarget);
        if (!target) continue;
        const dx = hit.x - state.player.x;
        const dy = hit.y - state.player.y;
        const distance = Math.hypot(dx, dy);
        const heavy = hit.part === 'icePrison' || hit.part === 'gunpowderBash';
        const current = this.monsters.get(target.id);
        // 一般受擊可延長閃白，但不要在重擊回彈尚未結束時蓋掉姿態。
        if (!heavy && current?.recoilScale && now < current.recoilAtMs + MONSTER_RECOIL_MS) {
          this.monsters.set(target.id, { ...current, flashUntilMs: now + MONSTER_FLASH_MS });
          continue;
        }
        const currentStop = current?.stopUntilMs ?? now;
        const stopUntilMs = reducedMotion
          ? now : Math.max(currentStop, now + Math.max(heavy ? 28 : 0, monsterHitStopMs(hit.amount, target.maxHp, hit.crit, false)));
        this.monsters.set(target.id, {
          flashUntilMs: now + MONSTER_FLASH_MS,
          stopUntilMs,
          recoilAtMs: stopUntilMs,
          directionX: distance > 0 ? dx / distance : -target.facingX,
          directionY: distance > 0 ? dy / distance : 0,
          defeated: false,
          ...(heavy && { recoilScale: TALENT_RECOIL_SCALE }),
        });
      }
    }
    return hitSparkGroups(hits, reducedMotion);
  }

  /** 依呈現時間查詢姿態，減少動態效果時只保留閃白。 */
  pose(id: number, now: number, reducedMotion: boolean): MonsterImpactPose | undefined {
    const impact = this.monsters.get(id);
    if (!impact) return undefined;
    return {
      flash: now < impact.flashUntilMs,
      stopped: !reducedMotion && now < impact.stopUntilMs,
      recoilPixels: reducedMotion ? 0 : monsterRecoilPixels(now - impact.recoilAtMs) * (impact.recoilScale ?? 1),
      directionX: impact.directionX,
      directionY: impact.directionY,
    };
  }

  /** 只讓收到冰牢定身呈現事件的敵人染霜，與一般冰凍的規則分開。 */
  hasIceFrost(id: number, now: number): boolean {
    return (this.iceFrostUntil.get(id) ?? 0) > now;
  }

  /** 判斷是否仍須繪製停幀中的死亡精靈。 */
  retainsDefeated(id: number, now: number, reducedMotion: boolean): boolean {
    const impact = this.monsters.get(id);
    return !!impact?.defeated && !reducedMotion && now < impact.stopUntilMs;
  }

  /** 結束一局時清除受擊期限並歸還前一幀的名單。 */
  clear(): void {
    this.monsters.clear();
    this.iceFrostUntil.clear();
    this.previousMonsters = [];
  }
}
