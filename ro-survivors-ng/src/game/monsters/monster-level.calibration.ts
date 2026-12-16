/**
 * 各關卡的怪物等級校準倍率。目標：角色等級等於關卡最高建議等級、穿該階完整裝備時通關率約 70%。
 * 倍率乘在等級曲線換算結果之後，血量與傷害各自一欄；沒列的關卡為 1。
 * 數值由 scripts/calibrate-monster-level.mjs 量測產生。
 */
export const MONSTER_LEVEL_CALIBRATION: Readonly<Record<string, { readonly hp: number; readonly damage: number }>> = {};
