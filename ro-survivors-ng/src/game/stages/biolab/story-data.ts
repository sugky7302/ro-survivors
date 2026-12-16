/** 研究所劇情的場地座標，單位為地圖半格，與 `storyPoint` 一致。 */
export const BIOLAB_STORY_ID = 'biolab_story';
export const BIOLAB_STORY_MAP_ID = 'lhz_dun01';
/** 劇情從液態培養槽前的走道起步。 */
export const BIOLAB_START = [92, 147] as const;
/** 通往所長辦公室的閘門。踏入藍色光圈才會觸發所長對話。 */
export const BIOLAB_GATE = [49.5, 73.5] as const;
/** 三格寬的條紋走道，與原作光圈半徑相同。 */
export const BIOLAB_GATE_RADIUS = 96;

/** 依序現身的三場單挑首領。所長在第二場後才放出最後一位。 */
export const BIOLAB_STORY_BOSSES = ['lab_assassin', 'lab_hunter', 'lab_blacksmith'] as const;
/** 第一位首領在開場後的等待毫秒數，之後每場擊倒後間隔 5 秒。 */
export const BIOLAB_FIRST_BOSS_MS = 12_000;
export const BIOLAB_NEXT_BOSS_MS = 5_000;

/** 原作血量已含標準遠征 95% 校正，再縮為單挑的十分之一。 */
export const BIOLAB_STORY_BOSS_HP: Readonly<Record<string, number>> = {
  lab_assassin: Math.round(2_850_000 * 0.95 * 0.1),
  lab_hunter: Math.round(5_020_000 * 0.95 * 0.1),
  lab_blacksmith: Math.round(2_500_000 * 0.95 * 0.1),
};

/** 保存對話的講者與文字翻譯鍵。 */
type Line = readonly [speaker: string, text: string];

const S = 'battle.biolabStory.';
const speaker = (id: string) => S + 'speaker.' + id;
const line = (n: number) => S + 'line' + String(n).padStart(2, '0');
const say = (who: string, n: number): Line => [who === 'haru' || who === 'lain' || who === 'selene'
  ? { haru: 'battle.story.haruX96753e', lain: 'battle.story.lain', selene: 'battle.story.selene' }[who]!
  : speaker(who), line(n)];

export const BIOLAB_SCENES = {
  opening: [
    say('princess', 1), say('haru', 2), say('princess', 3), say('selene', 4), say('lain', 5),
    say('selene', 6), say('princess', 7), say('selene', 8), say('princess', 9), say('princess', 10),
    say('haru', 11), say('lain', 12), say('haru', 13), say('selene', 14), say('selene', 15),
  ],
  director: [
    say('director', 16), say('selene', 17), say('director', 18), say('selene', 19), say('director', 20),
  ],
  ending: [say('haru', 21), say('selene', 22)],
} satisfies Record<string, readonly Line[]>;

/** 任務框的翻譯鍵。`{n}` 是已擊倒的首領數。 */
export const BIOLAB_QUEST_KEYS = {
  intro: S + 'questMvps',
  search: S + 'questMvps',
  gate: S + 'questGate',
  director: S + 'questFinal',
  final: S + 'questFinal',
  ending: S + 'questFinal',
} as const;
