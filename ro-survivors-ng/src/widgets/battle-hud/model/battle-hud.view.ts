/** 戰鬥 HUD 的 view 型別（本 widget 自行定義，不匯入 @pages）。 */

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
  /** 局內道具（無資料時不顯示）。 */
  readonly runItems?: readonly RunItemHudView[];
  /** 已填充槽位數。 */
  readonly runItemSlots?: number;
  /** 槽位上限（原作 `Hi.length`）。 */
  readonly runItemMaxSlots?: number;
}
