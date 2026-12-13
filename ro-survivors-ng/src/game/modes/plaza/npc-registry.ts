/** 普隆德拉廣場的 NPC 註冊資料。來源：build/main-B5fPZH1M.js 的 `addNpc(...)`。 */

/** 廣場角色的場景位置與翻譯 key。 */
export interface PlazaNpc {
  readonly id: string;
  readonly spriteId: string;
  readonly nameKey: string;
  readonly actionKey: string;
  /** RO 座標 X。 */
  readonly roX: number;
  /** RO 座標 Z。 */
  readonly roZ: number;
  /** 面向（0..7，原作 pU 方向表）。 */
  readonly direction: number;
}

/** 靠近 NPC 可互動的距離（世界單位）。來源：`T0=170`。 */
export const NPC_INTERACTION_DISTANCE = 170;

/** 點擊地面時視為「點 NPC」的距離（世界單位）。來源：`Math.hypot(...)<60`。 */
export const NPC_CLICK_DISTANCE = 60;

/** 廣場地圖 id。 */
export const PLAZA_MAP_ID = 'prontera_plaza';

/** 玩家起始 RO 座標。來源：main-B5fPZH1M.js 的 `this.spot(0, 330)`。 */
export const PLAZA_START = { roX: 0, roZ: 330 } as const;

/** 訓練場入口的廣場 NPC 識別碼。 */
export const TRAINING_GROUND_NPC_ID = 'training_ground';

/** 依地圖佈局排列的 NPC 與互動翻譯 key。 */
export const PLAZA_NPCS: readonly PlazaNpc[] = [
  { id: 'captain', spriteId: 'npc_knight', nameKey: 'npc.names.captain', actionKey: 'npc.interact.captain', roX: 141, roZ: 378, direction: 0 },
  { id: 'vendor', spriteId: 'npc_vendor', nameKey: 'npc.names.vendor', actionKey: 'npc.interact.vendor', roX: 475, roZ: 584, direction: 3 },
  { id: 'smith', spriteId: 'npc_smith', nameKey: 'npc.names.smith', actionKey: 'npc.interact.smith', roX: 652, roZ: 408, direction: 3 },
  { id: 'jeweler', spriteId: 'npc_jeweler', nameKey: 'npc.names.jeweler', actionKey: 'npc.interact.jeweler', roX: 560, roZ: 496, direction: 3 },
  { id: 'petkeeper', spriteId: 'npc_petkeeper', nameKey: 'npc.names.petkeeper', actionKey: 'npc.interact.petkeeper', roX: -250, roZ: 352, direction: 6 },
  { id: 'stylist', spriteId: 'npc_stylist', nameKey: 'npc.names.stylist', actionKey: 'npc.interact.stylist', roX: -475, roZ: 584, direction: 5 },
  { id: 'librarian', spriteId: 'npc_librarian', nameKey: 'npc.names.librarian', actionKey: 'npc.interact.librarian', roX: -211, roZ: 910, direction: 0 },
  { id: 'chronicle', spriteId: 'npc_minister', nameKey: 'npc.names.chronicle', actionKey: 'npc.interact.chronicle', roX: -153, roZ: 384, direction: 6 },
  { id: 'festival', spriteId: 'npc_lantern_girl', nameKey: 'npc.names.festival', actionKey: 'npc.interact.festival', roX: 377, roZ: 135, direction: 0 },
  { id: 'tower', spriteId: 'npc_tower', nameKey: 'npc.names.tower', actionKey: 'npc.interact.tower', roX: -652, roZ: 408, direction: 7 },
  { id: 'armory', spriteId: 'npc_weapons', nameKey: 'npc.names.armory', actionKey: 'npc.interact.armory', roX: 362, roZ: 720, direction: 3 },
  { id: 'kafra', spriteId: 'npc_kafra', nameKey: 'npc.names.kafra', actionKey: 'npc.interact.kafra', roX: -362, roZ: 720, direction: 5 },
  // 原作 `addAvatarNpc("event", ..., -6, 470, 0, ...)`：特殊副本（原 Ms008）入口。
  // 原作使用線上下載的活動頭像，單機改用既有的顧問精靈，避免與遠征隊長共圖。
  { id: 'special', spriteId: 'npc_counselor', nameKey: 'npc.names.special', actionKey: 'npc.interact.special', roX: -6, roZ: 470, direction: 0 },
  { id: TRAINING_GROUND_NPC_ID, spriteId: 'poring', nameKey: 'npc.names.trainingGround', actionKey: 'npc.interact.trainingGround', roX: -48, roZ: 164, direction: 0 },
];

/** 依 id 查詢 NPC。 */
export function plazaNpc(id: string): PlazaNpc | undefined {
  return PLAZA_NPCS.find((npc) => npc.id === id);
}
