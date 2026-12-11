import type { BattleEvent } from '../../model/battle-state';

const IMPACT_DURATION_MS = 150;
const REST_POSE = { scaleX: 1, scaleY: 1, roll: 0, tint: 0xffffff };

/** 只讓實際扣血的直接傷害觸發受擊回饋。 */
export function hasPlayerImpact(events: readonly BattleEvent[]): boolean {
  return events.some((event) =>
    event.type === 'damage'
    && event.isPlayerTarget
    && event.amount > 0
    && !event.status
    && !event.skillId.startsWith('status_'),
  );
}

/** 受傷期間維持固定色調。縮身與傾斜以腳底為錨點回復。 */
export function playerImpactPose(elapsedMs: number, reducedMotion: boolean): typeof REST_POSE {
  if (elapsedMs < 0 || elapsedMs >= IMPACT_DURATION_MS) return REST_POSE;
  const strength = (1 - elapsedMs / IMPACT_DURATION_MS) ** 2;
  return {
    scaleX: reducedMotion ? 1 : 1 + 0.08 * strength,
    scaleY: reducedMotion ? 1 : 1 - 0.18 * strength,
    roll: reducedMotion ? 0 : -0.12 * strength,
    tint: 0xff8080,
  };
}
