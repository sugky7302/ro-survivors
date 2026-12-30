import type { MirrorImage } from '../skills/mirror-image';
import { MonsterTier } from '../monsters/monster.constants';
import type { MonsterDef } from '../monsters/monsters.schema';
import { type MutableMonsterStatuses } from '../combat/damage-pipeline';

/** 場上可變怪物實體 */
export interface RuntimeMonster {
  /** 首場加演的魔物只計擊殺，不再產生正常經驗與裝備。 */
  readonly firstField?: 'pack' | 'chief';
  readonly id: number;
  readonly defId: string;
  readonly def: MonsterDef;
  readonly tier: MonsterTier;
  readonly elite: boolean;
  readonly isT3Unit: boolean;
  /** 頭目 AI 施放冷卻倍率（原作 `BossBrain.haste`，節慶同組狂暴降為 `0.55`）。 */
  bossBrainHaste: number;
  bossPhase?: number;
  /** 階段保護的模擬時間終點。 */
  phaseGuardUntilMs?: number;
  /** 與限時及節慶狂暴分開記錄，確保半血只觸發一次。 */
  tierFury?: true;
  frenzyUntilMs?: number;
  frenzyReadyMs?: number;
  meleeImpactMs?: number;
  enraged: boolean;
  x: number;
  y: number;
  vx: number;
  vy: number;
  kx: number;
  ky: number;
  facingX: number;
  facingY?: number;
  readonly radius: number;
  readonly scale: number;
  hp: number;
  maxHp: number;
  baseDamage: number;
  damage: number;
  speedMult: number;
  readonly exp: number;
  readonly gemMult: number;
  hitFlashMs: number;
  attackCooldownMs: number;
  pyramidTotemPulseAtSec?: number;
  rangedAnimLeftMs?: number;
  meleeAnimLeftMs?: number;
  hurtAnimLeftMs?: number;
  hurtAnimReadyAtMs?: number;
  telegraph: MutableTelegraph | null;
  rangedImpact?: { readonly x: number; readonly y: number; readonly radius: number; remainingMs: number };
  readonly statuses: MutableMonsterStatuses;
  dead: boolean;
  /** 最終 MVP 登場後以無獎勵的消失流程移除。 */
  mvpClearAtSec?: number;
  /** 由 MVP 召喚的單位可留在清場後的戰鬥。 */
  mvpSummon?: true;
  bornAtSec: number;
  /** 召喚出這隻怪物的首領識別碼。 */
  summonerId?: number;
}

/** 判斷是否使用 T3 薩滿的頭目排程。 */
export function isShamanCaster(monster: RuntimeMonster): boolean {
  return monster.isT3Unit && monster.defId === 't3_caster';
}

/** 保留飛箭與鏡像攻擊從預警到落地的倒數狀態。 */
export interface MutableTelegraph {
  readonly mirror?: MirrorImage;
  readonly kind: string;
  readonly x: number;
  readonly y: number;
  readonly radius: number;
  remainingMs: number;
  readonly totalMs: number;
  readonly fx: string;
  readonly isArrow: boolean;
  readonly arrowSpeed: number;
  readonly windupMs: number;
}
