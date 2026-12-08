import { inject, Injectable, signal } from '@angular/core';
import { LOCAL_STORAGE_PORT } from '@shared/lib/storage';
import { CHARACTER_STORAGE_KEY, isCharacterRosterV1, migrateStandalonePromotion } from '../model/character';
import type { CharacterV1 } from '../model/character.types';

const ACTIVE_CHARACTER_KEY = 'ro-survivors.selected-character.v1';

@Injectable({ providedIn: 'root' })
export class CharacterRepository {
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly active = signal<string | null>(this.readSelection());
  readonly activeId = this.active.asReadonly();

  /** 讀取 v1 角色名單，並在記憶體中轉換舊式二轉角色。 */
  read(): readonly CharacterV1[] {
    const raw = this.storage.read(CHARACTER_STORAGE_KEY);
    if (raw === null) return [];
    const characters: unknown = JSON.parse(raw);
    if (!isCharacterRosterV1(characters)) throw new Error('角色存檔無效。');
    return characters.map(migrateStandalonePromotion);
  }

  /** 儲存完整角色名單，並以原作格式寫入二轉進度。 */
  save(characters: readonly CharacterV1[]): void {
    if (!isCharacterRosterV1(characters)) throw new Error('角色存檔無效。');
    this.storage.write(CHARACTER_STORAGE_KEY, JSON.stringify(characters.map(migrateStandalonePromotion)));
  }

  select(id: string): void {
    this.active.set(id);
    try {
      this.storage.write(ACTIVE_CHARACTER_KEY, id);
    } catch {
      // 選取仍可供本次工作階段使用。
    }
  }

  private readSelection(): string | null {
    try {
      return this.storage.read(ACTIVE_CHARACTER_KEY);
    } catch {
      return null;
    }
  }
}
