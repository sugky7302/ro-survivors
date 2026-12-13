import { runActionNode } from '@engine';
import type { BossProgramNode } from '../monsters/boss-trees.schema';
import { bossAtomHandlers } from './atoms';
import type { BossAtomByType } from './atoms/handlers';
import type { BossAtomHost } from './boss-atom-queue';

/** 依葉節點類型登記招式。回傳 false 時由動作樹決定是否中止後續節點。 */
export function startBossAtom<K extends keyof BossAtomByType>(
  atom: BossAtomByType[K] & { type: K }, context: BossAtomHost,
): boolean {
  return bossAtomHandlers[atom.type](atom, context) !== false;
}

/** 透過技能原子的共用執行器登記一個首領技能程式。 */
export function startBossProgram(root: BossProgramNode, context: BossAtomHost): boolean {
  return runActionNode(root, context, 1, startBossAtom);
}
