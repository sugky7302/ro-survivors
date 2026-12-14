import { localeKeySegment } from '@web/adapters/locale';
import { getSpecialStageById, getStageById } from '@game/stages';

/** 取得選關、百科與塔樓共用的關卡顯示文字 key。 */
export function stageTranslationKey(id: string, field: 'name' | 'place' | 'description' = 'name'): string {
  const stage = getStageById(id, true);
  const key = stage?.[field] ?? (field === 'name' ? getSpecialStageById(id)?.name : undefined);
  return key ?? `stage.${localeKeySegment(id)}.${field}`;
}
