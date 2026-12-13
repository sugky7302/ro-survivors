import type {
  BattleAttackTelegraph, BattleBossAttackTelegraph, BattleBossZone, BattleBossTrace, BattleGoblinThrone,
  BattleBossBlade, BattleBossDuel, BattleMoonBell,
} from '../bosses/telegraph';
import type { BattleMonsterStatuses } from '../combat/damage.types';
import type { MonsterTier } from './monster.constants';

/** 場上怪物實例狀態。 */
export interface BattleMonsterState {
  readonly id: number;
  readonly defId: string;
  readonly name: string;
  readonly sprite: string;
  readonly tier: MonsterTier;
  readonly elite: boolean;
  readonly enraged: boolean;
  readonly x: number;
  readonly y: number;
  readonly vx: number;
  readonly vy: number;
  readonly facingX: number;
  readonly facingY?: number;
  readonly radius: number;
  readonly scale: number;
  readonly hp: number;
  readonly maxHp: number;
  readonly speed: number;
  readonly damage: number;
  readonly exp: number;
  readonly hitFlashMs: number;
  readonly attackCooldownMs: number;
  readonly rangedAttackAnimMs?: number;
  readonly meleeAttackAnimMs?: number;
  readonly hurtAnimMs?: number;
  readonly telegraph?: BattleAttackTelegraph;
  readonly bossTelegraphs?: readonly BattleBossAttackTelegraph[];
  readonly bossZones?: readonly BattleBossZone[];
  readonly moonBell?: BattleMoonBell;
  readonly bossDuel?: BattleBossDuel;
  readonly bossBanner?: { readonly x: number; readonly y: number; readonly radius: number };
  readonly bossBlades?: readonly BattleBossBlade[];
  readonly bossTraces?: readonly BattleBossTrace[];
  readonly bossInkVision?: boolean;
  readonly goblinThrone?: BattleGoblinThrone;
  readonly bossBurrowed?: boolean;
  readonly bossOpacity?: number;
  readonly isT3Unit?: boolean;
  readonly bossGuardMs?: number;
  readonly bossGuardHitMs?: number;
  readonly bossElevation?: number;
  readonly bossAttackAnimMs?: number;
  readonly statuses: BattleMonsterStatuses;
}
