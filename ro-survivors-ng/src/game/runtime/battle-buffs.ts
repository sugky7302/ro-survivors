import { PSI_MANTLE_BUFF_ID } from '../skills/casts/mage/psi-mantle';
import { buffStat, isSourcedBuff } from './buff-sources';
import { type ActiveBuffSnapshot, EMPTY_BUFF_SNAPSHOT } from '../combat/damage-pipeline';
import { sparkAttackRate } from '../equipment/gear-effects/gear-effect-runtime';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleBuffs = Pick<BattleSimulationContext,
  | 'buffs' | 'shield' | 'derived' | 'gearEffectRules' | 'gearEffectState' | 'recomputeStats'
>;

const snapshots = new WeakMap<BattleBuffs['buffs'], { rate: number; value: ActiveBuffSnapshot }>();

/** 同一陣列內增益值或層數改變時清除快取。直接更換陣列會自然失效。 */
export function invalidateBuffs(buffs: BattleBuffs['buffs']): void {
  snapshots.delete(buffs);
}

/** 共用本次增益投影。剩餘時間不影響倍率，攻速效果會另外比對。 */
export function getBuffSnapshot(this: BattleBuffs, mode: 'cached' | 'direct' = 'cached'): ActiveBuffSnapshot {
  const spark = this.gearEffectRules === 2 ? sparkAttackRate(this.gearEffectState) : 1;
  // 首次計算角色屬性時會先讀取增益，卡片數值於該次計算後才可用。
  const attackRate = spark * (1 + (this.derived?.ext['basicAttackSpeed'] ?? 0));
  if (this.buffs.length === 0 && attackRate === 1) return EMPTY_BUFF_SNAPSHOT;
  const previous = snapshots.get(this.buffs);
  if (mode === 'cached' && previous?.rate === attackRate) return previous.value;
  const snap = { ...EMPTY_BUFF_SNAPSHOT, ...(attackRate > 1 && { basicAttackRate: attackRate }) };
  const sourced: Record<string, number> = {};
  for (const b of this.buffs) {
    if (isSourcedBuff(b.id)) {
      const stat = buffStat(b.id);
      sourced[stat] = Math.max(sourced[stat] ?? 0, b.value);
      continue;
    }
    switch (b.id) {
      case 'damage':
        snap.damage += b.value;
        break;
      case 'morale':
        snap.morale += b.value;
        break;
      case 'blessing':
        snap.blessing += b.value;
        break;
      case 'dodgeDmg':
        snap.dodgeDmg += b.value;
        break;
      case 'ambush':
        snap.ambush += b.value;
        break;
      case 'crit':
        snap.crit += b.value;
        break;
      case 'trueSight':
        snap.trueSight += b.value;
        break;
      case 'lifesteal':
        snap.lifesteal += b.value;
        break;
      case 'flee':
        snap.flee = Math.max(snap.flee, b.value);
        break;
      case 'armor':
        snap.armor += b.value;
        break;
      case 'advancedWard':
      case 'reduction':
        snap.reduction += b.value;
        break;
      case 'soulWard':
        snap.soulWard += b.value;
        break;
      case 'brace':
        snap.brace = Math.max(snap.brace, b.value);
        break;
      case 'immune':
        snap.immune = true;
        break;
      case 'haste':
        snap.haste += b.value;
        break;
      case 'adrenaline':
        snap.adrenaline += b.value;
        break;
      case 'speed':
        snap.speed += b.value;
        break;
      case 'slow':
        snap.slow = Math.max(snap.slow, b.value);
        break;
      case 'regen':
        snap.regen += b.value;
        break;
      case 'pickup':
        snap.pickup += b.value;
        break;
      case 'agiDex':
        snap.agiDex += b.value;
        break;
      case 'kaizel':
        snap.kaizel = true;
        break;
      case 'kaupe':
        snap.kaupeCharges += b.stacks;
        break;
      case 'autoguard':
        snap.autoguard = Math.max(snap.autoguard, b.value);
        break;
      case 'fervor':
        snap.fervorCharges += b.stacks;
        break;
      case 'bashGuard':
        snap.bashGuard = Math.max(snap.bashGuard, b.value);
        break;
      case 'wallRage':
        snap.wallRage = Math.max(snap.wallRage, b.value);
        break;
      case 'lastBreath':
        snap.lastBreath = Math.max(snap.lastBreath, b.value);
        break;
      case 'hindsight':
        snap.hindsight = true;
        break;
      case 'enchant_poison':
        snap.enchantPoison = true;
        break;
      case 'safetywall':
        snap.safetywallCharges += b.stacks;
        break;
      case 'kaahi':
        snap.kaahi = true;
        break;
      case 'grace':
        snap.grace += b.value;
        break;
      case 'drum':
        snap.drumActive = true;
        break;
      case 'siegfried':
        snap.siegActive = true;
        break;
      case 'impositio':
        snap.impoActive = true;
        break;
      case 'magnificat':
        snap.magniActive = true;
        break;
      case 'quicken':
        snap.quickenActive = true;
        break;
      case 'wp':
        snap.wpActive = true;
        break;
      case 'cp':
        snap.cpActive = true;
        break;
      default:
        break;
    }
  }
  // 獨立來源與一般增益取最高者，不相加。
  snap.damage = Math.max(snap.damage, sourced['damage'] ?? 0);
  snap.speed = Math.max(snap.speed, sourced['speed'] ?? 0);
  snap.crit = Math.max(snap.crit, sourced['crit'] ?? 0);
  if (mode === 'cached') snapshots.set(this.buffs, { rate: attackRate, value: snap });
  return snap;
}

/** 登記或刷新指定增益的持續時間與層數。 */
export function addOrRefreshBuff(this: BattleBuffs, id: string, value: number, durationMs: number, stacks = 1): void {
  invalidateBuffs(this.buffs);
  const existing = this.buffs.find((b) => b.id === id);
  if (existing) {
    existing.value = Math.max(existing.value, value);
    existing.remainingMs = Math.max(existing.remainingMs, durationMs);
    existing.durationMs = Math.max(existing.durationMs, durationMs);
    existing.stacks = Math.max(existing.stacks, stacks);
  } else {
    this.buffs.push({ id, value, remainingMs: durationMs, durationMs, stacks });
  }
  if (id === 'agiDex') {
    this.recomputeStats(false);
  }
}

/** 按模擬時間扣除增益並移除到期項目。 */
export function tickBuffs(this: BattleBuffs, dtMs: number): void {
  const hadMantle = this.buffs.some((b) => b.id === PSI_MANTLE_BUFF_ID);
  for (let i = this.buffs.length - 1; i >= 0; i--) {
    const b = this.buffs[i]!;
    b.remainingMs -= dtMs;
    if (b.remainingMs <= 0 || b.stacks <= 0) {
      invalidateBuffs(this.buffs);
      this.buffs.splice(i, 1);
    }
  }
  if (!hadMantle) return;
  // 能量外套的護盾量即時顯示在 buff 欄；護盾被打破則收起圖示，buff 到期則一併移除剩餘護盾。
  const mantle = this.buffs.find((b) => b.id === PSI_MANTLE_BUFF_ID);
  if (!mantle) {
    this.shield = 0;
  } else if (this.shield <= 0) {
    this.buffs.splice(this.buffs.indexOf(mantle), 1);
  } else {
    mantle.value = Math.round(this.shield);
  }
}
