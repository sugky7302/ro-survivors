import { petDefinition } from '@game/inventory';
import { localeKeySegment } from '@web/adapters/locale';

/** 回傳寵物名稱的翻譯 key。保留名牌與說明各自的翻譯語境。 */
export function petkeeperNameKey(id: string, context: 'name' | 'monster'): string | undefined {
  return petDefinition(id) ? `pet.keeper.${context}.${localeKeySegment(id)}` : undefined;
}
