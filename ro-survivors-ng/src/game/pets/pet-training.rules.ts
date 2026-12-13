import { PET_CATALOG } from './pet.rules';
import type { PetId } from './pet-catalog.schema';
import { PET_SIGNATURES, PET_TRAINING_SETTINGS } from './pet-training.catalog';
import type { PetSignatureDefinition, PetTraining, PetTrainingChoice, PetTrainingId } from './pet-training.types';

const { costs: PET_TRAINING_COST, signatureCosts: PET_SIGNATURE_COST, pickup, cooldownReductionSec } = PET_TRAINING_SETTINGS;

/** 需要先購買的技能，或目前互斥的技能。 */
type PetTrainingBlock = { readonly reason: 'prerequisite' | 'exclusive'; readonly id: PetTrainingId };

/** 供管理員顯示操作成本及先決條件。 */
export interface PetTrainingOffer {
  readonly level: number;
  readonly max: number;
  readonly price?: number;
  readonly refund?: number;
  readonly blocked: boolean;
  readonly blockedBy?: PetTrainingBlock;
  readonly dependent: boolean;
  readonly dependents: readonly PetTrainingChoice[];
}

/** 需要先解鎖寵物拾取的技能。 */
const GATHER_DEPENDENTS: readonly PetTrainingId[] = ['leash', 'paws', 'crystal', 'gold'];

export const EMPTY_PET_TRAINING: PetTraining = Object.freeze({
  shared: Object.freeze({}), signatures: Object.freeze({}),
});

/** 取得寵物的固定技能資料及等級。沒有解鎖時等級為零。 */
export function petSignature(id: PetId, training = EMPTY_PET_TRAINING) {
  const definition: PetSignatureDefinition = PET_SIGNATURES[id];
  const bonus = training.signatures[id] ?? 0;
  return {
    ...definition,
    rank: training.shared.instinct ? 1 + bonus : 0,
    value: definition.value + definition.growth * bonus,
    cooldown: definition.cooldown - cooldownReductionSec * bonus,
  };
}

/** 從存檔取安全且受上限限制的等級。 */
function readRank(value: unknown, max: number): number {
  return typeof value === 'number' && Number.isInteger(value) ? Math.max(0, Math.min(value, max)) : 0;
}

/** 取得非陣列的存檔物件，避開原型上的欄位。 */
function record(value: unknown): Record<string, unknown> {
  return value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
}

/** 正規化舊存檔及匯入資料。互斥等級同時存在時保留結晶本能。 */
export function readPetTraining(raw: unknown): PetTraining {
  const data = record(raw);
  const savedShared = record(data['shared']);
  const savedSignatures = record(data['signatures']);
  const shared: Partial<Record<PetTrainingId, number>> = {};
  for (const id of Object.keys(PET_TRAINING_COST) as PetTrainingId[]) {
    const rank = readRank(savedShared[id], PET_TRAINING_COST[id].length);
    if (rank) shared[id] = rank;
  }
  if (!shared.gather) {
    delete shared.leash;
    delete shared.paws;
    delete shared.crystal;
    delete shared.gold;
  }
  if (shared.crystal) delete shared.gold;
  const signatures: Partial<Record<PetId, number>> = {};
  if (shared.instinct) {
    for (const { id } of PET_CATALOG) {
      const rank = readRank(savedSignatures[id], PET_SIGNATURE_COST.length);
      if (rank) signatures[id] = rank;
    }
  }
  return { shared, signatures };
}

/** 把帳號等級換成戰鬥用的距離、移速與休息時間。 */
export function petFetchStats(training: PetTraining) {
  return {
    enabled: Boolean(training.shared.gather),
    searchRadius: pickup.searchRadius * (1 + (training.shared.leash ?? 0) * pickup.radiusGrowth),
    speed: pickup.speed * (1 + (training.shared.paws ?? 0) * pickup.speedGrowth),
    restMs: pickup.restMs - (training.shared.paws ?? 0) * pickup.restReductionMs,
    preference: training.shared.crystal ? 'gem' : training.shared.gold ? 'zeny' : undefined,
  } as const;
}

/** 轉換存在的費用。超過等級上限時保留未定義。 */
function trainingCost(zeny: number | undefined, quote: (zeny: number) => number): number | undefined {
  return zeny === undefined ? undefined : quote(zeny);
}

/** 查詢指定卡片目前可升級或退級的條件與費用。 */
export function petTrainingOffer(
  training: PetTraining, choice: PetTrainingChoice, quote: (zeny: number) => number = (zeny) => zeny,
): PetTrainingOffer {
  if ('pet' in choice) {
    const extra = training.signatures[choice.pet] ?? 0;
    const active = Boolean(training.shared.instinct);
    return {
      level: active ? extra + 1 : 0, max: 1 + PET_SIGNATURE_COST.length, price: trainingCost(PET_SIGNATURE_COST[extra], quote),
      refund: trainingCost(PET_SIGNATURE_COST[extra - 1], quote), blocked: !active,
      blockedBy: active ? undefined : { reason: 'prerequisite', id: 'instinct' },
      dependent: false, dependents: [],
    };
  }
  const { shared, signatures } = training;
  const id = choice.shared;
  const costs = PET_TRAINING_COST[id];
  const level = shared[id] ?? 0;
  const requiresGather = GATHER_DEPENDENTS.includes(id) && !shared.gather;
  const exclusive = id === 'crystal' && shared.gold ? 'gold' : id === 'gold' && shared.crystal ? 'crystal' : undefined;
  const blockedBy: PetTrainingBlock | undefined = requiresGather ? { reason: 'prerequisite', id: 'gather' }
    : exclusive ? { reason: 'exclusive', id: exclusive } : undefined;
  const dependents: PetTrainingChoice[] = id === 'gather'
    ? GATHER_DEPENDENTS.filter((skill) => shared[skill]).map((skill) => ({ shared: skill }))
    : id === 'instinct'
      ? PET_CATALOG.filter(({ id: pet }) => (signatures[pet] ?? 0) > 0).map(({ id: pet }) => ({ pet }))
      : [];
  return {
    level, max: costs.length, price: trainingCost(costs[level], quote), refund: trainingCost(costs[level - 1], quote),
    blocked: Boolean(blockedBy), blockedBy, dependent: dependents.length > 0, dependents,
  };
}

/** 計算一次升降級的帳號結果。先決條件不符時不產生帳務動作。 */
export function changePetTraining(
  training: PetTraining, wallet: number, choice: PetTrainingChoice, delta: 1 | -1,
  quote: (zeny: number) => number = (zeny) => zeny,
) {
  const offer = petTrainingOffer(training, choice, quote);
  const amount = delta === 1 ? offer.price : offer.refund;
  if (amount === undefined || (delta === 1 && (offer.blocked || wallet < amount))
      || (delta === -1 && offer.dependent)) return undefined;
  const balance = wallet - delta * amount;
  if (!Number.isSafeInteger(balance)) return undefined;
  const shared = { ...training.shared };
  const signatures = { ...training.signatures };
  if ('shared' in choice) {
    const next = offer.level + delta;
    if (next) shared[choice.shared] = next;
    else delete shared[choice.shared];
  } else {
    const next = (signatures[choice.pet] ?? 0) + delta;
    if (next) signatures[choice.pet] = next;
    else delete signatures[choice.pet];
  }
  return { training: { shared, signatures }, balance };
}

/** 分別計算各階退款。呼叫端使用和升級相同的費用換算。 */
export function petTrainingRefund(training: PetTraining, quote: (zeny: number) => number = (zeny) => zeny): number {
  let refund = 0;
  for (const id of Object.keys(PET_TRAINING_COST) as PetTrainingId[]) {
    refund += PET_TRAINING_COST[id].slice(0, training.shared[id] ?? 0).reduce((sum: number, cost) => sum + quote(cost), 0);
  }
  for (const rank of Object.values(training.signatures)) {
    refund += PET_SIGNATURE_COST.slice(0, rank).reduce((sum: number, cost) => sum + quote(cost), 0);
  }
  return refund;
}

/** 以角色面向計算側後方 80 世界單位的停靠點。 */
export function petFollowPosition(x: number, y: number, facingX: number, facingY: number, side = 1) {
  const length = Math.hypot(facingX, facingY);
  const dx = length ? facingX / length : 0;
  const dy = length ? facingY / length : 1;
  return { x: x - dx * 48 - dy * 64 * side, y: y - dy * 48 + dx * 64 * side };
}
