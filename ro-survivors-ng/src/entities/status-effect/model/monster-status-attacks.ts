import source from '../data/monster-status-attacks.data.json';
import type { MonsterStatusAttack } from './monster-status-attacks.schema';

/** 硬控解除後對同一種狀態免疫的秒數。 */
export const HARD_CC_IMMUNITY_SEC = source.hardCcImmunitySec;

/** 保留原作怪物的登錄順序，並以怪物識別碼提供查找。 */
export const MONSTER_STATUS_ATTACK_LIST = source.attacks as readonly MonsterStatusAttack[];
export const MONSTER_STATUS_ATTACKS: Readonly<Record<string, MonsterStatusAttack>> =
  Object.fromEntries(MONSTER_STATUS_ATTACK_LIST.map((row) => [row.monsterId, row]));
