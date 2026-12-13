/** 以世界座標表示瞄準點或施放起點。 */
export interface SkillPoint {
  readonly x: number;
  readonly y: number;
}

/** 以物件身分識別同一次施放的各次命中，結束時間使用模擬時鐘。 */
export interface SkillHitGroup {
  readonly endsAtMs: number;
  readonly echoesOnDeadTarget?: true;
}

/** 指定獵鷹抵達、停留及俯衝次數，供命中與畫面共用。 */
export interface SkillFalconTiming {
  readonly outMs: number;
  readonly stayMs: number;
  readonly dives: number;
}
