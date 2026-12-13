import { BehaviorTree, BehaviorTreeState, type BehaviorHost } from '@engine';
import type { BossTreeAction, BossTreeCondition, BossTreeNode } from '../monsters/boss-trees.schema';

export { TreeStatus } from '@engine';

export const BossTree = BehaviorTree<BossTreeCondition, BossTreeAction>;
/** 同一份首領定義共用節點索引，選招編譯仍由遊戲層負責。 */
export type BossTree = BehaviorTree<BossTreeCondition, BossTreeAction>;

export const BossTreeState = BehaviorTreeState<BossTreeCondition, BossTreeAction>;
/** 同種首領各自保存游標、計時器及執行中的工作。 */
export type BossTreeState = BehaviorTreeState<BossTreeCondition, BossTreeAction>;

/** 在每次走訪時提供首領目前的場地條件與招式登記能力。 */
export type BossTreeHost = Required<BehaviorHost<BossTreeCondition, BossTreeAction>>;

/** 只有等待節點使用樹內計時器，其他動作交由首領工作佇列追蹤。 */
export function bossWaitMs(node: BossTreeAction): number | undefined {
  return node.kind === 'Wait' ? node.durationMs : undefined;
}

/** 主動位移或要求停步的等待節點會暫停一般追蹤移動。 */
export function holdsBossMovement(node: BossTreeAction): boolean {
  return node.kind === 'Move' || (node.kind === 'Wait' && node.holdMovement);
}

/** 候選表採用資料順序。專屬腳本先於血量切階與選招。 */
export interface DirectTreeSelector {
  readonly candidates: readonly Extract<BossTreeAction, { kind: 'Cast' }>[];
  readonly script?: Extract<BossTreeAction, { kind: 'Script' }>['script'];
}

/** 把固定形狀的選招樹編譯成候選表。其他樹形使用一般執行器。 */
export function compileDirectSelector(root: BossTreeNode): DirectTreeSelector | undefined {
  if (root.type !== 'Selector' || root.policy !== 'priority' ||
      (root.children.length !== 2 && root.children.length !== 3)) return undefined;
  const scriptNode = root.children.length === 3 ? root.children[0] : undefined;
  if (scriptNode && (scriptNode.type !== 'Action' || scriptNode.kind !== 'Script')) return undefined;
  const phase = root.children.at(-2);
  const normal = root.children.at(-1);
  if (phase?.type !== 'Action' || phase.kind !== 'AdvancePhase' ||
      normal?.type !== 'Sequence' || normal.children.length !== 2) return undefined;
  const [gate, choice] = normal.children;
  if (gate?.type !== 'Condition' || gate.kind !== 'CanSelectAttack' ||
      choice?.type !== 'Selector' || choice.policy !== 'uniformReady') return undefined;
  const candidates: Extract<BossTreeAction, { kind: 'Cast' }>[] = [];
  for (const leaf of choice.children) {
    if (leaf.type !== 'Action' || leaf.kind !== 'Cast' || leaf.join === 'finished') return undefined;
    candidates.push(leaf);
  }
  return { candidates, script: scriptNode?.script };
}
