const ROUTE_REWARDS = ['skill', 'boost', 'gear', 'material'] as const;

/** 主路上的門以獎勵區分。同一岔路不會有兩扇相同的門。 */
export type RouteReward = (typeof ROUTE_REWARDS)[number];

/** 每個區域獨立編號。起點沒有入場獎勵，其餘節點的獎勵在進房前選取。 */
export interface RouteNode {
  readonly id: number;
  readonly depth: number;
  readonly lane: number;
  readonly reward: RouteReward | null;
  readonly boss: boolean;
}

/** 相鄰節點皆有獎勵，不能經由選門返回起點。 */
export type RouteDoor = RouteNode & { readonly reward: RouteReward };

const field: readonly (readonly (RouteReward | null)[])[] = [
  [null],
  ['skill', 'boost'],
  ['gear', 'skill', 'boost'],
  ['material', 'skill', 'boost'],
  ['boost', 'skill', 'gear'],
  ['boost', 'skill', 'material'],
  ['skill', 'boost'],
  ['skill'],
];
export const ROUTE_LENGTH = field.length;

/** 將各層排在相對中央的路線上。洞穴的兩側交換，並改變支援房的順序。 */
function buildRoute(area: 0 | 1): readonly RouteNode[] {
  let id = 0;
  return field.flatMap((layer, depth) => layer.map((reward, index) => {
    const lane = index - (layer.length - 1) / 2;
    const swap = area && layer.length === 3;
    return {
      id: ++id, depth, lane: swap ? -lane : lane, boss: depth === ROUTE_LENGTH - 1,
      reward: swap && reward === 'gear' ? 'material' : swap && reward === 'material' ? 'gear' : reward,
    };
  }));
}

export const ROOM_ROUTES = [buildRoute(0), buildRoute(1)] as const;

/** 只連往下一層同路或相鄰的節點。兩側路線可在中央匯合，王房前最後兩門對各路開放。 */
export function routeDoors(area: 0 | 1, id: number): readonly RouteDoor[] {
  const map = ROOM_ROUTES[area];
  const from = map.find(node => node.id === id);
  if (!from) return [];
  return map.filter((node): node is RouteDoor =>
    node.reward !== null && node.depth === from.depth + 1 &&
    (node.depth === ROUTE_LENGTH - 2 || Math.abs(node.lane - from.lane) <= 1),
  ).sort((a, b) => a.lane - b.lane);
}
