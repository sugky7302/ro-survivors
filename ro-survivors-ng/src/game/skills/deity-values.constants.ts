/** 首階倍率和之後每階增幅，取自原作 dM、aT 與 Pp。 */
const DEITY_SCALE = {
  basic: [0.05, 0.01],
  coldbolt: [0.2, 0.1],
  lightning: [0.25, 0.02],
  napalm: [0.15, 0.01],
  sight: [0.35, 0.02],
  thunderstorm: [0.15, 0.01],
} as const;

/** 依目前階級取得技能實際使用的倍率。顯示命中機率時由呼叫端限制為 100%。 */
export function deityScale(effect: keyof typeof DEITY_SCALE, rank: number): number {
  const [base, step] = DEITY_SCALE[effect];
  return base + step * (rank - 1);
}

/** 火箭術每次施放後的燃燒加成、疊層上限及持續時間，對應原作 _d。 */
export const FIREBOLT_BURN_RAMP = { perStack: 0.01, maxStacks: 20, seconds: 4 } as const;

/** 法師神祇常數，供施放邏輯與說明共同使用。 */
export const MAGE_DEITY = {
  lightningJumps: 2,
  napalmExtraHits: 2,
  napalmMarkSeconds: 4,
  frostDiverFreezeSeconds: 5,
  sightPulseSeconds: 2,
  sightPulseRadiusMeters: 1.5,
} as const;

/** 冰箭術神祇「極寒」觸發時的傷害加成；原作 `Rj` 為 1，即兩倍傷害。 */
export const COLD_BOLT_DEEP_FREEZE_BONUS = 1;

/** 連鎖閃電的跳擊半徑（公尺）；原作 `zp = 3 * Us`，1 公尺換算 60 世界單位。 */
export const LIGHTNING_CHAIN_RADIUS_METERS = 3;
