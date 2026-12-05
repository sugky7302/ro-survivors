import { DOCUMENT, effect, inject, Injectable, signal } from '@angular/core';
import { LOCAL_STORAGE_PORT, patchJsonRecord, readJsonRecord } from '@shared/lib/storage';
import { normalizePreferences, resetSettingsTab, SETTINGS_KEY } from '../model/preferences';
import type { PlayerPreferences, SettingsTab } from '../model/preferences';

@Injectable({ providedIn: 'root' })
export class PlayerPreferencesRepository {
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly document = inject(DOCUMENT);
  private readonly current = signal(this.load());
  readonly preferences = this.current.asReadonly();
  readonly saveFailed = signal(false);

  constructor() {
    effect(() => {
      const scale = this.preferences().uiScale;
      const style = this.document.documentElement.style;
      if (scale) style.setProperty('--ui', String(scale));
      else style.removeProperty('--ui');
    });
  }

  patch(patch: Partial<PlayerPreferences>): void {
    const updated = normalizePreferences({ ...this.current(), ...patch });
    this.current.set(updated);
    try {
      patchJsonRecord(this.storage, SETTINGS_KEY, { ...updated });
      this.saveFailed.set(false);
    } catch {
      this.saveFailed.set(true);
    }
  }

  reset(tab: SettingsTab): void {
    this.patch(resetSettingsTab(tab));
  }

  private load(): PlayerPreferences {
    try {
      return normalizePreferences(readJsonRecord(this.storage, SETTINGS_KEY) ?? {});
    } catch {
      return normalizePreferences();
    }
  }
}
