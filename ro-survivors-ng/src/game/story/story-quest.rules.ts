/** 交付 HUD 的既有文字與倒數參數。 */
export interface StoryObjectiveText {
  readonly key: string;
  readonly n: number;
  readonly mvp: string;
  readonly time: string;
  readonly charge: number;
}

/** 產生任務框的語系鍵與插值參數。畫面須先翻譯首領名稱再代入。 */
export function buildStoryObjective(
  key: string,
  activatedCount: number,
  remainingMs: number,
  chargeMs: number,
  chargeTotalMs: number,
): StoryObjectiveText {
  return {
    key,
    n: activatedCount,
    mvp: 'monster.highOrc.name',
    time: `${Math.ceil(remainingMs / 1000)}s`,
    charge: chargeTotalMs > 0 ? chargeMs / chargeTotalMs : 0,
  };
}
