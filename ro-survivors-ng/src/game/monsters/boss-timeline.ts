import { TimelineEvent } from '@engine';

/** 僅允許實際可發出的事件。等待只會自然到期，預警即使落空也會結算。 */
export function acceptsTimelineEvent(
  source: { readonly type: string; readonly multiplier?: number }, signal: TimelineEvent,
): boolean {
  if (source.type === 'Wait') return signal === TimelineEvent.OnExpire;
  if (source.type !== 'Telegraph') return false;
  return signal === TimelineEvent.OnResolve ||
    ((source.multiplier ?? 0) > 0 && (signal === TimelineEvent.OnHit || signal === TimelineEvent.OnKill));
}
