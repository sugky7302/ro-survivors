/**
 * 技能升級卡的數量上限（原作 soul_linker-JI7_ZzFw.js）。
 * - `NU = 3`：投射物（proyectil）類技能最多 +3 投射物（main 以 `Hl` 匯入）。
 * - `GU = 4`：脈衝類技能最多 +4 脈衝，實際為 `Math.min(GU, pulseRoom())`（main 以 `mq` 匯入）。
 * - `Rw = 4`：目標（objetivo）類技能最多 +4 目標（main 以 `Gl` 匯入）。
 * - `OU = 3`：近戰普通攻擊最多 +3 目標（main 以 `fq` 匯入）。
 */
export const CARD_PROJECTILE_CAP = 3;
export const CARD_PULSE_CAP = 4;
export const CARD_TARGET_CAP = 4;
export const CARD_MELEE_BASIC_TARGET_CAP = 3;
