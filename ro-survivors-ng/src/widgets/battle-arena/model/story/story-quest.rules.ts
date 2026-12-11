/** 任務框文字（原作 story-controller 的 QUESTS）。純函式供頁面與控制器共用。 */

/** 交付 HUD 的既有文字與倒數參數。 */
export interface StoryObjectiveText {
  readonly key: string;
  readonly n: number;
  readonly mvp: string;
  readonly time: string;
  readonly charge: number;
}

/** 產生任務框文字與參數（原作 StoryController.objective）。 */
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
    mvp: 'High Orc',
    time: `${Math.ceil(remainingMs / 1000)}s`,
    charge: chargeTotalMs > 0 ? chargeMs / chargeTotalMs : 0,
  };
}
