import type { BossAtom } from '../../monsters/boss-trees.schema';
import type { BossAtomHost } from '../boss-atom-queue';

/** 以招式名稱索引參數。共用同一個 Schema 的招式也各有一個入口。 */
export type BossAtomByType = { [Atom in BossAtom as Atom['type']]: Atom };

/** 各組只宣告需要的宿主能力。只有明確回傳 false 才拒絕登記。 */
export type BossAtomHandlers<Host = BossAtomHost> = {
  readonly [K in keyof BossAtomByType]: (atom: BossAtomByType[K], host: Host) => void | boolean;
};
