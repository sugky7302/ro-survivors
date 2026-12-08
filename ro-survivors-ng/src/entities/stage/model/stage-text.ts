import { localeKeySegment } from '@shared/lib/i18n';

/** 取得選關、百科與塔樓共用的關卡顯示文字 key。 */
export function stageTranslationKey(id: string, field: 'name' | 'place' | 'description' = 'name'): string {
  return `stage.${localeKeySegment(id)}.${field}`;
}

/** 依活動轉蛋球顏色取得選單和百科共用的語言 key。 */
export const FESTIVAL_BALL_NAME_KEYS = [
  'festival.ball.standard',
  'festival.ball.whiteLady',
  'festival.ball.evilSnakeLord',
] as const;
