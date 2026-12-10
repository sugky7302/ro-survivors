import { computed, DOCUMENT, effect, inject, Injectable, signal } from '@angular/core';
import { LOCAL_STORAGE_PORT, patchJsonRecord, readJsonRecord } from '@shared/lib/storage';
import { normalizePreferences, resetSettingsTab, SETTINGS_KEY } from '../model/preferences';
import type { PlayerPreferences, SettingsTab } from '../model/preferences';

/** 保存玩家偏好，並將介面比例與外觀套用至文件根元素。 */
@Injectable({ providedIn: 'root' })
export class PlayerPreferencesRepository {
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly document = inject(DOCUMENT);
  private readonly current = signal(this.load());
  readonly preferences = this.current.asReadonly();
  readonly saveFailed = signal(false);

  /** 根層啟動時套用現有外觀，並在偏好更新時替換系統監聽。 */
  constructor() {
    const theme = computed(() => this.preferences().colorTheme);
    effect((onCleanup) => {
      const preference = theme();
      const root = this.document.documentElement;
      if (preference !== 'system') {
        root.dataset['theme'] = preference;
        return;
      }
      const system = this.document.defaultView?.matchMedia?.('(prefers-color-scheme: dark)');
      /** 根元素保留解析後的模式，供卡片、提示與瀏覽器控制項共用。 */
      const applySystem = () => { root.dataset['theme'] = system?.matches ? 'dark' : 'light'; };
      applySystem();
      system?.addEventListener('change', applySystem);
      onCleanup(() => system?.removeEventListener('change', applySystem));
    });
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
