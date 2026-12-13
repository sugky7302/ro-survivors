/** 每八枚 Zeny 換一點。每筆費用與入帳個別進位，忽略無效或非正的金額。 */
export function zenyToKafra(zeny: number): number {
  if (!Number.isFinite(zeny) || zeny <= 0) return 0;
  return Math.ceil(Math.min(Number.MAX_SAFE_INTEGER, Math.floor(zeny)) / 8);
}
