import type { RuntimeMonster } from '../spawning/runtime-monster';

/**
 * 房間佈局以中心格對齊世界座標。地面與石路分別用 . 和 P，牆與柱用 # 和 O。
 * 空白是場外空洞。D 是北面的出口，E 是南面的入口，作戰時都不可穿越。
 */
export interface RoomLayout {
  readonly theme: 'field' | 'cave';
  readonly rows: readonly string[];
  readonly tileSize: number;
}

/** 商店人物與練習靶一律使用和角色移動相同的世界座標。 */
interface ShopPoint {
  readonly x: number;
  readonly y: number;
}

/** 商店房的唯讀投影。只有玩家位於靶區時累計測試秒數與傷害，不影響遠征結算。 */
export interface RoomShopState {
  readonly merchant: ShopPoint;
  readonly smith: ShopPoint;
  readonly dummy: ShopPoint;
  readonly radius: number;
  readonly active: boolean;
  readonly damage: number;
  readonly elapsedMs: number;
  readonly dps: number;
}

/** 側室補給石板的世界位置與站定進度。啟動後保留已使用狀態到離房。 */
export interface RoomPlateState {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  readonly holdMs: number;
  readonly requiredMs: number;
  readonly used: boolean;
  /** 只在角色受傷且補給尚未領取時點亮。 */
  readonly available: boolean;
}

/** 提供房間 HUD 的世界座標與戰況。剩餘數量包含尚未登場的波次。 */
export interface RoomCombatState {
  kind: 'fight' | 'pursuit' | 'boss';
  index: number;
  readonly layout: RoomLayout;
  centerX: number;
  centerY: number;
  /** 供視野估算的外接半徑，碰撞一律依佈局行走格。 */
  radius: number;
  cleared: boolean;
  remaining: number;
  /** 商店為已開門的一般房，沒有正式魔物或清房獎勵。 */
  shop?: RoomShopState;
  plate?: RoomPlateState;
  /** 自進入本區起已擊殺取得的角色 Base EXP。未扣除死亡損失，與局內等級經驗分開。 */
  readonly baseExpGained?: number;
  bossId?: string;
  bossHp?: number;
  bossMaxHp?: number;
  warning?: {
    readonly x: number;
    readonly y: number;
    readonly radius: number;
    readonly remainingMs: number;
    readonly durationMs: number;
  };
}

/** 保存本房的有限波次、單一預警和召喚額度。對外只交付 view 的快照。 */
export interface RoomCombat {
  readonly view: RoomCombatState;
  readonly cave: boolean;
  readonly threat: number;
  readonly packSizes: readonly number[];
  packsLeft: number;
  nextPackMs: number;
  nextWarningMs: number;
  warnings: number;
  sealsLeft: number;
  freezeMs: number;
  /** 僅演練副本持有固定靶，主場不加入假怪物。 */
  practiceTarget?: RuntimeMonster;
  boss?: RuntimeMonster;
  jumping?: RuntimeMonster;
  elevation?: number;
}
