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
  ['material', 'skill', 'gear'],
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
      const swap = area === 1;
      return {
        id: ++id, depth, lane: swap && layer.length === 3 ? -lane : lane, boss,
        reward: swap && reward === 'gear' ? 'material' : swap && reward === 'material' ? 'gear' : reward,
      };
    });
    if (depth > 0) nodes.push({ id: ++id, depth, lane: boss ? 0 : 2, boss, reward: boss ? null : 'shop' });
    return nodes;
  });
}

export const ROOM_ROUTES = [buildRoute(0), buildRoute(1)] as const;

/** 依同一樓層的亂數排列獎勵。三個支路保證至少一間商店與一間稀有寶箱房。 */
export function floorNodes(area: 0 | 1, seed: number): readonly RouteNode[] {
  const nodes = ROOM_ROUTES[area];
  const roll = Math.floor(seed * 1296);
  const firstChest = 1 + roll % 3;
  const secondChest = Math.floor(roll / 3) % 2 ? 1 + firstChest % 3 : 0;
  return nodes.map(node => {
    if (node.reward === 'shop') {
      return node.depth === firstChest || node.depth === secondChest ? { ...node, reward: 'chest' } : node;
    }
    if (!node.depth || node.boss) return node;
    const layer = nodes.filter(other => other.depth === node.depth && other.reward !== 'shop');
    const offset = Math.floor(roll / [1, 6, 12, 36][node.depth]) % layer.length;
    return { ...node, reward: layer[(layer.indexOf(node) + offset) % layer.length].reward };
  });
}

/** 依當層種子連接兩條免費路線。資源房可連續取得裝備與材料，兩側仍能匯合。 */
export function routeDoors(
  nodes: readonly RouteNode[], id: number, seed: number,
): readonly RouteNode[] {
  const from = nodes.find(node => node.id === id);
  if (!from || from.boss || from.lane === 2) return [];
  const layer = nodes.filter(node => node.depth === from.depth + 1);
  if (layer[0]?.boss) return layer;
  const main = layer.filter(node => node.lane !== 2).sort((a, b) => a.lane - b.lane);
  const paid = layer.find(node => node.lane === 2)!;
  if (main.length === 2) return [...main, paid];
  // 每對分流共用技能房。第二次分流依來源獎勵決定，保證可接到互補資源。
  const roll = Math.floor(seed * 1296);
  const resource = from.depth === 1 ? (from.lane < 0) !== !!(Math.floor(roll / 108) % 2)
    : from.reward === 'skill' ? Math.floor(roll / 216) % 2 === 0 : from.reward !== 'boost';
  const wanted = from.depth === 1 ? main.find(node => node.reward !== 'boost' && node.reward !== 'skill')!.reward
    : nodes.find(node => node.depth === 2 && (node.reward === 'gear' || node.reward === 'material'))!.reward === 'gear'
      ? 'material' : 'gear';
  return [...main.filter(node => node.reward === 'skill' || (node.reward === wanted) === resource), paid];
}
