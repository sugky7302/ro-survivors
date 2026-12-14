/** 進階職業沿用單機版存檔識別碼。原二轉職業仍決定裝備及技能樹。 */
export const AdvancedJob = {
  LordKnight: 'lord_knight',
  Paladin: 'paladin',
  HighWizard: 'high_wizard',
  Professor: 'professor',
  Sniper: 'sniper',
  Clown: 'clown',
  HighPriest: 'high_priest',
  Champion: 'champion',
  AssassinCross: 'assassin_cross',
  Stalker: 'stalker',
  Whitesmith: 'whitesmith',
  Creator: 'creator',
  Gypsy: 'gypsy',
} as const;
/** 已支援的進階二轉路線。 */
export type AdvancedJob = (typeof AdvancedJob)[keyof typeof AdvancedJob];

/** 供職業、專精與地圖共用的最小角色資料，未升版的存檔可省略進階欄位。 */
export interface AdvancedProfile {
  readonly standalonePromotion?: { readonly baseJob: string; readonly baseJobLevel: number };
  readonly id?: string;
  readonly job?: string;
  readonly dev?: unknown;
  readonly look?: { readonly gender: string };
  readonly advancedJob?: string;
  readonly glastRescued?: boolean;
  readonly spec?: number;
  readonly secondarySpec?: number;
}

const routes = new Map<string, AdvancedJob>([
  ['knight', AdvancedJob.LordKnight],
  ['crusader', AdvancedJob.Paladin],
  ['wizard', AdvancedJob.HighWizard],
  ['sage', AdvancedJob.Professor],
  ['hunter', AdvancedJob.Sniper],
  ['bard', AdvancedJob.Clown],
  ['priest', AdvancedJob.HighPriest],
  ['monk', AdvancedJob.Champion],
  ['assassin', AdvancedJob.AssassinCross],
  ['rogue', AdvancedJob.Stalker],
  ['blacksmith', AdvancedJob.Whitesmith],
  ['alchemist', AdvancedJob.Creator],
]);

/** 只查詢可進階的職業，不授予轉職資格。 */
export function advancementFor(hero: AdvancedProfile): AdvancedJob | undefined {
  if (!hero.job || hero.id === 'dev' || hero.dev) return;
  return hero.job === 'bard' && hero.look?.gender === 'f' ? AdvancedJob.Gypsy : routes.get(hero.job);
}

/** 只有與當前職業及性別相符的進階紀錄能解鎖技能與等級。 */
export function activeAdvancement(hero: AdvancedProfile): AdvancedJob | undefined {
  const route = advancementFor(hero);
  return hero.advancedJob === route ? route : undefined;
}

/** 救援與跳過都要求本人達到職業等級並擊敗巴風特，不能借用其他角色的戰績。 */
export function meetsRescueRequirements(hero: {
  readonly jobLevel?: number;
  readonly mvpsDefeated?: readonly string[];
}): boolean {
  return (hero.jobLevel ?? 0) >= 50 && !!hero.mvpsDefeated?.includes('baphomet');
}

/** 尚未領取進階的舊角色可再次救援，沒有進階路線的角色只需救援。 */
export function rescueComplete(hero: AdvancedProfile): boolean {
  return !!hero.glastRescued && (!advancementFor(hero) || !!activeAdvancement(hero));
}

/** 僅供舊檔正規化，保留進階角色有效且相異的第二專精。 */
export function secondarySpecialization(hero: AdvancedProfile): number | undefined {
  const { spec, secondarySpec } = hero;
  return activeAdvancement(hero) && [0, 1, 2].includes(spec ?? -1) &&
    [0, 1, 2].includes(secondarySpec ?? -1) && spec !== secondarySpec ? secondarySpec : undefined;
}

/** 介面使用小駝峰翻譯鍵，存檔保留原本的底線識別碼。 */
export function advancedJobNameKey(job: AdvancedJob): string {
  return 'global.advancedJobs.' + job.replace(/_([a-z])/g, (_, letter: string) => letter.toUpperCase());
}
