import type { RunSnapshotV1 } from '@entities/run-session';
import type { BattlePickerChoice, BattlePickerState } from './battle-state';

const sources = new Set<BattlePickerState['source']>(['level', 'chest', 'bank']);
const kinds = new Set<BattlePickerChoice['kind']>(['new_skill', 'upgrade_skill', 'passive', 'run_item', 'deity', 'heal', 'zeny']);

export function savePickerHand(picker: BattlePickerState | null): RunSnapshotV1['hand'] {
  if (!picker || !sources.has(picker.source)) return undefined;
  return picker.source === 'chest'
    ? { chest: [], cost: picker.chestCost, angular: picker }
    : { level: [], angular: picker };
}

export function loadPickerHand(hand: RunSnapshotV1['hand']): BattlePickerState | null {
  const picker = hand?.['angular'] as BattlePickerState | undefined;
  if (!picker || !sources.has(picker.source) || !Array.isArray(picker.choices) || !picker.choices.length ||
      !picker.choices.every((choice) => choice && kinds.has(choice.kind) &&
        typeof choice.id === 'string' && typeof choice.targetId === 'string' &&
        typeof choice.titleKey === 'string' && typeof choice.descriptionKey === 'string' &&
        typeof choice.icon === 'string' && Number.isFinite(choice.rarity))) {
    return null;
  }
  return picker;
}

export function readPerkCount(left: unknown, id: string, fallback: number): number {
  if (!left || typeof left !== 'object' || !Object.hasOwn(left, id)) return fallback;
  const value = (left as Record<string, unknown>)[id];
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : fallback;
}
