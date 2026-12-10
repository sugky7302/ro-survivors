import { cumulativeHitSounds } from '../../model/battle-skill-audio';
import type { BattleEvent, DamageNumberSeries } from '../../model/battle-state';

/** 依同一累計浮字的段數設定音高，第一段維持原音。 */
export function cumulativeHitPlaybackRate(hits: number): number {
  return Math.min(1.45, 1 + 0.03 * Math.max(0, hits - 1));
}

/** 以施放與目標追蹤累計段數。畫面品質、靜音及聲部限流可各自捨棄呈現。 */
export class CumulativeHitPitch {
  private readonly hitsByCast = new WeakMap<DamageNumberSeries, Map<number, number>>();

  /** 在起音前為本影格的命中音效算出音高。預先讀取傷害可保留音效原本的播放順序。 */
  collect(
    events: readonly BattleEvent[], enabled: boolean,
  ): ReadonlyMap<BattleEvent, number> | undefined {
    let rates: Map<BattleEvent, number> | undefined;
    for (const event of events) {
      if (event.type !== 'damage' || !event.numberSeries || event.numberTargetId === undefined) continue;
      let hitsByTarget = this.hitsByCast.get(event.numberSeries);
      if (!hitsByTarget) {
        hitsByTarget = new Map();
        this.hitsByCast.set(event.numberSeries, hitsByTarget);
      }
      const target = event.numberTargetId;
      const hits = (hitsByTarget.get(target) ?? 0) + 1;
      hitsByTarget.set(target, hits);
      if (!enabled || hits === 1) continue;
      const sound = cumulativeHitSounds.get(event);
      if (sound) (rates ??= new Map()).set(sound, cumulativeHitPlaybackRate(hits));
    }
    return rates;
  }
}
