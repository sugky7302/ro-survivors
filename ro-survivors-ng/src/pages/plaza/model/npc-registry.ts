/** 普隆德拉廣場的 NPC 註冊資料。來源：build/main-B5fPZH1M.js 的 `addNpc(...)`。 */

export interface PlazaNpc {
  readonly id: string;
  readonly spriteId: string;
  readonly name: string;
  readonly actionLabel: string;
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

export const PLAZA_NPCS: readonly PlazaNpc[] = [
  { id: 'captain', spriteId: 'npc_knight', name: 'Expedition Captain', actionLabel: 'Talk to the captain', roX: 141, roZ: 378, direction: 0 },
  { id: 'vendor', spriteId: 'npc_vendor', name: 'Mineral Vendor', actionLabel: 'Talk to the vendor', roX: 475, roZ: 584, direction: 3 },
  { id: 'smith', spriteId: 'npc_smith', name: 'Blacksmith Hollgrehenn', actionLabel: 'Talk to the blacksmith', roX: 652, roZ: 408, direction: 3 },
  { id: 'jeweler', spriteId: 'npc_jeweler', name: 'Jeweler', actionLabel: 'Talk to the jeweler', roX: 560, roZ: 496, direction: 3 },
  { id: 'petkeeper', spriteId: 'npc_petkeeper', name: 'Pet Keeper', actionLabel: 'Talk to the pet keeper', roX: -250, roZ: 352, direction: 6 },
  { id: 'stylist', spriteId: 'npc_stylist', name: 'Stylist', actionLabel: 'Talk to the stylist', roX: -475, roZ: 584, direction: 5 },
  { id: 'chronicle', spriteId: 'npc_minister', name: 'Chronicle Keeper', actionLabel: 'Talk to the chronicler', roX: -153, roZ: 384, direction: 6 },
  { id: 'festival', spriteId: 'npc_lantern_girl', name: 'Festival Host', actionLabel: 'Talk to the host', roX: 377, roZ: 135, direction: 0 },
  { id: 'tower', spriteId: 'npc_tower', name: 'Tower Guardian', actionLabel: 'Talk to the guardian', roX: -652, roZ: 408, direction: 7 },
];

/** 依 id 查詢 NPC。 */
export function plazaNpc(id: string): PlazaNpc | undefined {
  return PLAZA_NPCS.find((npc) => npc.id === id);
}
