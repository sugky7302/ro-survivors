/** 僅提供訊息插值資料。顯示端依目前語系選取文字。 */
export type MessageArgs = Readonly<Record<string, string | number>>;

/** 關卡進度、劇情與結束通知，依產生順序交付。 */
export type StoryEvent =
  | { readonly type: 'castle_str'; readonly x: number; readonly y: number; readonly strKey: string; readonly radius: number }
  | {
      readonly type: 'castle_arrow';
      readonly x: number;
      readonly y: number;
      readonly targetX: number;
      readonly targetY: number;
      readonly durationMs: number;
    }
  | {
      readonly type: 'speech';
      readonly x: number;
      readonly y: number;
      readonly textKey: string;
      readonly emote?: number;
      readonly sound?: string;
      readonly durationMs?: number;
      readonly fadeMs?: number;
    }
  | {
      readonly type: 'announce';
      readonly key: string;
      readonly args?: MessageArgs;
    }
  | { readonly type: 'horde_announce'; readonly durationMs: number }
  | { readonly type: 'tower_theme'; readonly block: number; readonly themeId: string }
  | { readonly type: 'tower_floor_clear'; readonly floor: number; readonly points: number }
  | { readonly type: 'battle_end'; readonly victory: boolean };
