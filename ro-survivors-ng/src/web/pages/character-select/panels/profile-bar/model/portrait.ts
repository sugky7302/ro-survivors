import { readJsonRecord, patchJsonRecord, type StoragePort } from '@web/adapters/storage';

export const portraitIds = ['poring', 'drops', 'poporing'] as const;
export type PortraitId = (typeof portraitIds)[number];
const key = 'ro-survivors.profile.v1';

export function readPortrait(storage: StoragePort): PortraitId {
  try {
    const value = readJsonRecord(storage, key)?.['portrait'];
    return portraitIds.find((portrait) => portrait === value) ?? 'poring';
  } catch {
    return 'poring';
  }
}

export function savePortrait(storage: StoragePort, portrait: PortraitId): void {
  patchJsonRecord(storage, key, { portrait });
}
