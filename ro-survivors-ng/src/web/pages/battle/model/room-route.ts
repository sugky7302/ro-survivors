const ROUTE_REWARDS = ['skill', 'boost', 'gear', 'material'] as const;

/** 主路上的門以獎勵區分。同一岔路不會有兩扇相同的門。 */
export type RouteReward = (typeof ROUTE_REWARDS)[number];

/** 每區獨立編號。節點標示清房後能領取的獎勵，王房另行結算。 */
export interface RouteNode {
  readonly id: number;
  readonly depth: number;
  readonly lane: number;
  readonly reward: RouteReward | 'shop' | 'chest' | null;
  readonly boss: boolean;
}

/** 各房門沿用房型名稱。王房另行顯示頭目名稱。 */
export function roomTextKey(reward: RouteNode['reward']): string | undefined {
  switch (reward) {
    case 'skill': return 'battle.rooms.skillRoom';
    case 'gear': return 'battle.rooms.gearRoom';
    case 'boost': return 'battle.rooms.boost';
    case 'shop': return 'battle.rooms.shop';
    case 'material': return 'battle.rooms.material';
    case 'chest': return 'battle.rooms.chest';
    default: return undefined;
  }
}

/** 主線節點依層數排列。技能起點和王房之間，每層另有一間付費房。 */
const field: readonly (readonly RouteReward[])[] = [
  ['skill'],
  ['skill', 'boost'],
  ['gear', 'skill', 'boost'],
  ['material', 'skill', 'boost'],
  ['boost', 'skill', 'gear'],
  ['boost', 'skill', 'material'],
  ['skill', 'boost'],
  [],
];
export const ROUTE_LENGTH = field.length;

/** 付費房與其他房型同層。洞穴反轉方向並交換裝備與材料房。 */
function buildRoute(area: 0 | 1): readonly RouteNode[] {
  let id = 0;
  return field.flatMap((layer, depth) => {
    const boss = depth === ROUTE_LENGTH - 1;
    const nodes: RouteNode[] = layer.map((reward, index) => {
      const lane = index - (layer.length - 1) / 2;
      const swap = area && layer.length === 3;
      return {
        id: ++id, depth, lane: swap ? -lane : lane, boss,
        reward: swap && reward === 'gear' ? 'material' : swap && reward === 'material' ? 'gear' : reward,
      };
    });
    if (depth > 0) nodes.push({ id: ++id, depth, lane: boss ? 0 : 2, boss, reward: boss ? null : 'shop' });
    return nodes;
  });
}

export const ROOM_ROUTES = [buildRoute(0), buildRoute(1)] as const;

/** 一般路線可走向相鄰兩房或付費房。付費房下一層可接回主線。王房只留單一門。 */
export function routeDoors(area: 0 | 1, id: number, chestDepth?: number, shopRoll = 0): readonly RouteNode[] {
  const map = ROOM_ROUTES[area];
  const from = map.find(node => node.id === id);
  if (!from || from.boss) return [];
  const layer = map.filter(node => node.depth === from.depth + 1);
  if (layer[0]?.boss) return layer;
  const main = layer.filter(node => node.reward !== 'shop').sort((a, b) => a.lane - b.lane);
  const paid = layer.find(node => node.reward === 'shop')!;
  // 由中線出發時偏向輪流開放的兩側，讓每一條免費路線都可達。
  const preferLeft = from.reward === 'shop' ? shopRoll >= .5 : from.lane === 0 ? from.depth % 2 === 0 : from.lane < 0;
  const options = preferLeft ? main.slice(0, 2) : main.slice(-2);
  const doors: RouteNode[] = [...options, paid.depth === chestDepth ? { ...paid, reward: 'chest' } : paid];
  // 進店時才抽一次，畫面更新和反覆開地圖都不會重新洗牌。
  const shift = from.reward === 'shop' ? Math.floor(shopRoll * doors.length) : 0;
  return [...doors.slice(shift), ...doors.slice(0, shift)];
}
