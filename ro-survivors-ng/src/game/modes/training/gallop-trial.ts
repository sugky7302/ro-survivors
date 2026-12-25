import { WeaponType } from '../../items/item-identifiers';
import type { SkillTargetRef } from '../../skills/skill-atom-types';
import type { SkillPoint } from '../../skills/skill-host-values';

const FULL_SPEED_MS = 1200;
const LINE_LENGTH = 240;
const LINE_HALF_WIDTH = 38;
const MOVE_EPSILON = 0.001;

/** 記錄一條已結算的直線；同一敵人最多出現一次。 */
export interface GallopThrust {
  readonly origin: SkillPoint;
  readonly end: SkillPoint;
  readonly direction: SkillPoint;
  readonly targets: readonly SkillTargetRef[];
}

/** 跟蹤一局合成騎士的實際位移、全速和連刺。暫停時宿主不呼叫 advance。 */
export class GallopTrial {
  private continuousMs = 0;
  private runningMs = 0;
  private movingMs = 0;
  private readyCount = 0;
  private stoppedCount = 0;
  private castCount = 0;
  private targetCount = 0;
  private direction: SkillPoint = { x: 0, y: 0 };
  private lastThrust?: GallopThrust;

  /** 每局建立新實例。關閉時只統計移動時間。 */
  constructor(readonly enabled: boolean) {}

  /** 回傳全速燈號、最近一次貫穿和結算所需的累積值。 */
  read() {
    return {
      ready: this.continuousMs >= FULL_SPEED_MS,
      readyCount: this.readyCount,
      stoppedCount: this.stoppedCount,
      castCount: this.castCount,
      lastThrust: this.lastThrust,
      movementRatio: this.runningMs ? this.movingMs / this.runningMs : 0,
      targetsPerCast: this.castCount ? this.targetCount / this.castCount : 0,
    };
  }

  /** 以碰撞結算後的位移計時。停步、卡牆與失去合格武器都會清空全速。 */
  advance(ms: number, dx: number, dy: number, knight: boolean, weapon: WeaponType | undefined): void {
    const distance = Math.hypot(dx, dy);
    const moving = distance > MOVE_EPSILON;
    this.runningMs += ms;
    if (moving) this.movingMs += ms;
    if (!this.enabled) return;
    const ready = this.continuousMs >= FULL_SPEED_MS;
    if (!moving || !knight || (weapon !== WeaponType.Spear && weapon !== WeaponType.TwoHandSpear)) {
      if (ready) this.stoppedCount += 1;
      this.continuousMs = 0;
      return;
    }
    this.direction = { x: dx / distance, y: dy / distance };
    if (ready) return;
    this.continuousMs += ms;
    if (this.continuousMs >= FULL_SPEED_MS - 1e-6) {
      this.continuousMs = FULL_SPEED_MS;
      this.readyCount += 1;
    }
  }

  /** 只在連刺真的出手時耗用全速，從施放位置沿最後位移方向篩選敵人。 */
  thrust(origin: SkillPoint, enemies: (radius: number) => readonly SkillTargetRef[]): GallopThrust | undefined {
    if (this.continuousMs < FULL_SPEED_MS) return;
    this.continuousMs = 0;
    const { x, y } = this.direction;
    const targets = new Map<number, SkillTargetRef>();
    for (const target of enemies(Math.hypot(LINE_LENGTH, LINE_HALF_WIDTH))) {
      const dx = target.x - origin.x;
      const dy = target.y - origin.y;
      const forward = dx * x + dy * y;
      if (forward >= 0 && forward <= LINE_LENGTH && Math.abs(dx * y - dy * x) <= LINE_HALF_WIDTH) {
        targets.set(target.id, target);
      }
    }
    this.castCount += 1;
    this.targetCount += targets.size;
    this.lastThrust = {
      origin, end: { x: origin.x + x * LINE_LENGTH, y: origin.y + y * LINE_LENGTH },
      direction: this.direction, targets: [...targets.values()],
    };
    return this.lastThrust;
  }
}
