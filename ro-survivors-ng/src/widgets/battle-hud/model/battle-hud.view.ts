/** 戰鬥 HUD 的 view 型別（本 widget 自行定義，不匯入 @pages）。 */
import type { TranslationArgs } from '@shared/lib/i18n';

export interface SkillCooldownView {
  readonly id: string;
  /** 技能名稱 key（西班牙文原文）。 */
  readonly nameKey: string;
  /** 技能圖示 URL（空字串表示無圖示）。 */
  readonly icon: string;
  readonly cooldownMs: number;
  readonly maxCooldownMs: number;
}

/** 小地圖上的單一標記（玩家／Boss／T3／寶箱）。 */
export interface MinimapDotView {
  readonly x: number;
  readonly y: number;
  /** mvp=紅、mini=橘、t3=紫。 */
  readonly kind: 'mvp' | 'mini' | 't3';
}

/** 小地圖上的寶箱標記（原作 #ffc83c 方塊）。 */
export interface MinimapChestView {
  readonly x: number;
  readonly y: number;
}

/** 局內道具顯示（原作 HUD `#runitems` 的 `df()` 格子）。 */
export interface RunItemHudView {
  /** 槽位 id（potion/elixir/blessing/dish/deity）。 */
  readonly id: string;
  /** 已解析的圖示 URL。 */
  readonly icon: string;
  /** 升級數（原作 `+${s.vals.length - 1}`）。 */
  readonly level: number;
}

/** 原作 df() 的固定槽位。由戰鬥頁面依原作順序提供。 */
export interface RunItemSlotHudView {
  readonly slot: 'potion' | 'elixir' | 'blessing' | 'dish' | 'deity' | 'skill';
  readonly nameKey: string;
  readonly nameArgs?: TranslationArgs;
  readonly itemId: string | null;
  readonly icon: string;
  readonly quality: number | null;
  readonly qualityCls: string;
  readonly level: number;
  readonly state: 'filled' | 'empty' | 'pending' | 'locked' | 'hidden';
}

export interface BossHudView {
  /** 場上實例識別碼，同種頭目各有一個。 */
  readonly id: number;
  readonly nameKey: string;
  readonly tier: 'mvp' | 'mini';
  readonly hp: number;
  readonly maxHp: number;
}

/** 小地圖 view：世界座標範圍 + 玩家位置／朝向 + 標記 + 底圖。 */
export interface MinimapView {
  readonly width: number;
  readonly height: number;
  readonly playerX: number;
  readonly playerY: number;
  readonly facingX: number;
  readonly facingY: number;
  /** 地圖底圖 URL（原作 `e.map.minimap`）。空字串表示無底圖。 */
  readonly imageUrl: string;
  /** 區域名稱（原作 `minimap-name`）。 */
  readonly areaName: string;
  /** 網格座標（原作 `minimap-coords`）。 */
  readonly coordX: number;
  readonly coordY: number;
  readonly dots: readonly MinimapDotView[];
  readonly chests: readonly MinimapChestView[];
}

export interface BattleHudView {
  readonly hp: number;
  readonly maxHp: number;
  readonly exp: number;
  readonly expNext: number;
  readonly level: number;
  readonly elapsedMs: number;
  /** 擊敗 MVP 的期限，與 elapsedMs 使用同一時間軸。 */
  readonly mvpEnrageAtMs?: number | null;
  /** 勝利後拾取戰利品的期限，與 elapsedMs 使用同一時間軸。 */
  readonly lootUntilMs?: number | null;
  /** 場上頭目。無資料時不顯示血條。 */
  readonly bosses?: readonly BossHudView[];
  readonly kills: number;
  readonly combo: number;
  /** 角色名稱（原作 #hud-name）。 */
  readonly playerName: string;
  /** 職業名稱（原作 #hud-name small）。 */
  readonly jobLabel: string;
  /** 累積升級模式（原作 `banking`）。為 false 時不顯示累積按鈕。 */
  readonly banking: boolean;
  /** 待選的累積升級數（原作 `bankCount`）。 */
  readonly bankCount: number;
  readonly skills: readonly SkillCooldownView[];
  /** 小地圖資料（null 表示不顯示）。 */
  readonly minimap: MinimapView | null;
  /** 提供時以固定槽位取代舊有的道具列。 */
  readonly runItemSlotViews?: readonly RunItemSlotHudView[];
  /** 局內道具（無資料時不顯示）。 */
  readonly runItems?: readonly RunItemHudView[];
  /** 已填充槽位數。 */
  readonly runItemSlots?: number;
  /** 槽位上限（原作 `Hi.length`）。 */
  readonly runItemMaxSlots?: number;
}
