/** 戰鬥 HUD 接受的畫面資料。正式戰鬥與訓練場可各自組裝。 */
import type { SkillTooltipData } from '@web/ui/skill';
import type { QualityTooltipContent } from '@web/ui/controls';
import type { TranslationArgs } from '@web/adapters/locale';

/** 提供技能圖示、提示及冷卻取樣。 */
export interface SkillCooldownView {
  readonly id: string;
  /** 技能名稱 key（西班牙文原文）。 */
  readonly nameKey: string;
  /** 技能圖示 URL（空字串表示無圖示）。 */
  readonly icon: string;
  readonly cooldownMs: number;
  readonly maxCooldownMs: number;
  readonly retrying?: boolean;
  /** 是否為基本武器攻擊（原作 `.skill-slot.basic` 後接 `.slot-sep`）。 */
  readonly isBasic?: boolean;
  /** 是否為被動技能（原作 `.skill-slot.passive`）。 */
  readonly isPassive?: boolean;
  /** 技能等級（原作右下角 `.lvl`）。 */
  readonly level?: number;
  /** 技能有裝備加值時，顯示局內、共享及裝備的等級算式。 */
  readonly levelFormula?: string;
  /** 聖靈召喚目前累積的靈魂充能層數，顯示在左下角小徽章；0 層時省略。 */
  readonly tooltip?: SkillTooltipData;
}

/** 角色腳下即時血條的螢幕投影（對齊原作 `placePlayerBar()`）。 */
export interface PlayerWorldBarView {
  readonly x: number;
  readonly y: number;
  readonly scale: number;
  readonly hpRatio: number;
  /** 護盾佔最大生命的比例（已限制在 0～1）。無護盾時省略。 */
  readonly shieldRatio?: number;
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
  /** 道具名稱的語系鍵。 */
  readonly id: string;
  /** 舊式呼叫端可省略，僅在有道具 ID 時覆寫通用物品圖。 */
  readonly itemId?: string | null;
  /** 已解析的圖示 URL。 */
  readonly icon: string;
  /** 升級數（原作 `+${s.vals.length - 1}`）。 */
  readonly level: number;
  readonly tooltip?: QualityTooltipContent;
}

/** 原作 df() 的固定槽位。由戰鬥頁面依原作順序提供。 */
export interface RunItemSlotHudView {
  readonly slot: 'bag1' | 'bag2' | 'bag3' | 'bag4' | 'bag5' | 'bag6' | 'potion' | 'elixir' | 'blessing' | 'dish' | 'skill';
  readonly nameKey: string;
  readonly nameArgs?: TranslationArgs;
  readonly itemId: string | null;
  readonly icon: string;
  readonly quality: number | null;
  readonly qualityCls: string;
  readonly level: number;
  readonly state: 'filled' | 'empty' | 'locked' | 'hidden';
  readonly tooltip?: QualityTooltipContent;
}

/** 依怪物實例區分同名首領的血量。 */
export interface BossHudView {
  readonly frenzyRate?: number;
  /** 場上實例識別碼，同種頭目各有一個。 */
  readonly id: number;
  readonly nameKey: string;
  /** 試玩的波利大王使用完整血條與頭目標籤，戰鬥中仍是普通波利。 */
  readonly tier: 'mvp' | 'mini' | 'chief';
  /** 屬性標籤：語系鍵、識別碼（決定顏色）與屬性等級。 */
  readonly elementKey?: string;
  readonly element?: string;
  readonly elementLevel?: number;
  readonly hp: number;
  readonly maxHp: number;
}

/** 戰鬥 HUD 的單一狀態圖示與品質提示。 */
export interface PlayerStatusHudView {
  readonly id: string;
  readonly labelKey: string;
  /** 已存在於原作素材目錄的圖示網址。 */
  readonly iconUrl: string;
  /** 無時限的效果省略倒數資料。比例介於零與一。 */
  readonly countdown?: { readonly ratio: number; readonly expiring: boolean };
  readonly stacks?: number;
  readonly isBuff?: boolean;
  /** 層數變動時重新播放入場動畫（減少動態效果時不播放）。 */
  readonly animateOnStackChange?: boolean;
  readonly tooltip?: QualityTooltipContent;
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

/** HUD 上的裝備效果徽章：本局觸發次數與可觸發進度。 */
export interface GearEffectHudBadge {
  readonly id: string;
  readonly nameKey: string;
  readonly triggered: number;
  readonly progress?: { readonly current: number; readonly target: number };
}

/** 提供同一取樣時間的戰況及面板狀態。 */
export interface BattleHudView {
  readonly hp: number;
  readonly maxHp: number;
  /** 目前護盾量。無護盾時省略。 */
  readonly shield?: number;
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
  /** 擴充模式：玩家進行中的異常狀態（無狀態時省略）。 */
  readonly playerStatuses?: readonly PlayerStatusHudView[];
  readonly kills: number;
  readonly combo: number;
  /** 本局持有 Zeny（原作 #zeny-text）。 */
  readonly zeny?: number;
  /** 下個寶箱所需 Zeny（原作 #chest-cost）。 */
  readonly chestCost?: number;
  /** 已接受的祭壇詛咒編號，持續到本局結束。 */
  readonly curses?: readonly string[];
  /** Zeny 圖示 URL（原作 #zeny-icon）。 */
  readonly zenyIcon?: string;
  /** 角色 96×96 頭像 Data URL（原作 #hud-portrait，僅進場渲染一次）。 */
  readonly portraitUrl?: string;
  /** 計時器下方時段與天氣文字（如「早晨 · 晴朗」，原作 `#weather`）。 */
  readonly weatherLabel?: string;
  /** 底部技能列（不含基本攻擊）的總槽數，預設 4（原作 `a.maxSkills`）。 */
  readonly maxSkills?: number;
  /** DPS 面板是否開啟（小地圖左下 `#dps-toggle` 啟用態）。 */
  readonly dpsOpen?: boolean;
  /** 角色腳下即時血條（原作 `placePlayerBar()`）。 */
  readonly playerBar?: PlayerWorldBarView | null;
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
  /** 裝備效果的觸發計數（無資料時不顯示）。 */
  readonly gearEffects?: readonly GearEffectHudBadge[];
  /** 角色資訊視窗是否開啟（右下角按鈕的 `aria-expanded`）。 */
  readonly statsOpen?: boolean;
}
