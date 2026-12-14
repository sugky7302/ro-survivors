/** 區分同一地點的入場與結算方式。 */
export const WorldEntryMode = {
  Hunt: 'hunt',
  Story: 'story',
  Festival: 'festival',
  Tower: 'tower',
  Arena: 'arena',
} as const;
/** 由目錄指定模式。網址不得另行覆寫。 */
export type WorldEntryMode = (typeof WorldEntryMode)[keyof typeof WorldEntryMode];

/** 角色實際取得的里程碑。覺醒與進階二轉分開記錄。 */
export const JobMilestone = {
  Second: 'second',
  AdvancedSecond: 'advanced_second',
  Awakened: 'awakened',
  Third: 'third',
  Fourth: 'fourth',
} as const;
/** 表示職業路線上的資格，與裝備階級和難度無關。 */
export type JobMilestone = (typeof JobMilestone)[keyof typeof JobMilestone];

/** 地圖可逐項列出尚未滿足的入場條件。 */
export const EntryLock = {
  GearScore: 'gear_score',
  BaseLevel: 'base_level',
  JobLevel: 'job_level',
  Milestone: 'milestone',
  Mvp: 'mvp',
  Clear: 'clear',
  Story: 'story',
  Closed: 'closed',
  Tower: 'tower',
} as const;
/** 供畫面選取說明文字，核心不產生翻譯結果。 */
export type EntryLock = (typeof EntryLock)[keyof typeof EntryLock];
