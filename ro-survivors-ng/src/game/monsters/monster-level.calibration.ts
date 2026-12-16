/**
 * 各關卡的怪物等級校準倍率。目標：角色等級等於關卡最高建議等級、穿該階完整裝備時通關率約 70%。
 * 倍率乘在等級曲線換算結果之後，血量與傷害各自一欄；沒列的關卡為 1（後段關卡的模擬樣本太弱，尚未可信，見 docs/monster-level.md）。
 * 數值由 scripts/calibrate-monster-level.mjs 量測產生。
 */
export const MONSTER_LEVEL_CALIBRATION: Readonly<Record<string, { readonly hp: number; readonly damage: number }>> = {
  prontera: { hp: 0.37, damage: 0.37 },
  sewer: { hp: 0.24, damage: 0.24 },
  sunken: { hp: 0.06, damage: 0.06 },
  byalan: { hp: 0.03, damage: 0.03 },
};
