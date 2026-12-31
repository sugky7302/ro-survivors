import { computed, signal } from '@angular/core';
import type { Character } from '@game/characters';
import { forgeStepAt, getBlacksmithRefinePreview, isRefinableGear, performLocalRefine } from '@game/equipment';
import type { AccountStash, GearInstance } from '@game/inventory';
import type { BankedRefinements } from '@web/adapters/run-progress';

/** 本次進店可用的原始戰利品。材料與裝備尚未扣除本區精煉消耗，金幣直接查詢遠征錢包。 */
export interface RoomSmithStock {
  readonly character: Character;
  readonly gear: readonly GearInstance[];
  readonly materials: Readonly<Record<number, number>>;
  readonly wallet: () => number;
  /** 同步扣除遠征金幣。交易已失效時可回傳 false 拒絕扣款。 */
  readonly spend: (amount: number) => void | boolean;
  readonly active?: () => boolean;
}

/** 只對當前選取的裝備有效。改選、交易或離開商店後，舊報價無法再次付款。 */
export interface RoomSmithQuote {
  readonly gear: GearInstance;
  readonly currentLevel: number;
  readonly nextLevel: number;
  readonly maxLevel: number;
  readonly ore: number;
  readonly oreCount: number;
  readonly oreOwned: number;
  readonly successRate: number;
  readonly cost: number;
  readonly blocked?: 'smithCap' | 'smithOre' | 'smithGold' | 'smithBlocked';
}

/** 每次嘗試的結果。失敗仍保留本次保底進度與支出。 */
interface SmithResult {
  readonly success: boolean;
  readonly level: number;
}

/** 把已用礦石從原始數量中扣除。無效數量及零值不能交給正式結算。 */
function remainingOre(raw: Readonly<Record<number, number>>, spent: Readonly<Record<number, number>>) {
  const available: Record<number, number> = {};
  for (const [id, count] of Object.entries(raw)) {
    const left = count - (spent[+id] ?? 0);
    if (Number.isSafeInteger(left) && left > 0) available[+id] = left;
  }
  return available;
}

/** 隔離正式鐵匠的單件交易。點數只供規則檢查，不讀寫帳號資產，也不遷移其他掉裝。 */
function singleItem(gear: GearInstance, materials: Record<number, number>, kafra: number): AccountStash {
  return { inventory: [gear], materials, kafra, cards: {}, unlocks: [] };
}

/** 管理遠征鐵匠的本區交易。跨區前先套用到未結算的戰利品，成功結算後才可重設。 */
export class RoomSmith {
  private bankedGear: readonly GearInstance[] = [];
  private bankedMaterials: Record<number, number> = {};
  private readonly stock = signal<RoomSmithStock | null>(null);
  private readonly updated = signal<ReadonlyMap<string, GearInstance>>(new Map());
  private readonly spent = signal<Readonly<Record<number, number>>>({});
  private readonly selected = signal<string | null>(null);
  readonly result = signal<SmithResult | null>(null);
  private readonly protectedGear = new Set<string>();

  /** 戰鬥設定持有同一份可複製的編號集合，精煉後能立即排除自動拆解，且不把函式帶進王房快照。 */
  attemptedUids(): ReadonlySet<string> {
    return this.protectedGear;
  }

  readonly items = computed(() => {
    const stock = this.stock();
    if (!stock) return [];
    return this.apply(stock.gear, stock.materials).gear.filter(item =>
      isRefinableGear(item, stock.character.id) && getBlacksmithRefinePreview(item, singleItem(item, {}, 0)));
  });
  readonly quote = computed<RoomSmithQuote | undefined>(() => {
    const stock = this.stock();
    const gear = this.items().find(item => item.uid === this.selected()) ?? this.items()[0];
    if (!stock || !gear) return;
    const materials = remainingOre(stock.materials, this.spent());
    // 先讀取正式報價，再以本趟金幣取代點數門檻。機率、保底和材料數量均依裝備本身。
    const preview = getBlacksmithRefinePreview(gear, singleItem(gear, materials, Number.MAX_SAFE_INTEGER));
    if (!preview) return;
    const { currentLevel, nextLevel, maxLevel, ore, oreCount, oreOwned, successRate } = preview;
    const cost = Math.max(1, Math.round(forgeStepAt(nextLevel)!.zeny * .2));
    const blocked = currentLevel >= maxLevel ? 'smithCap' : oreOwned < oreCount ? 'smithOre'
      : this.wallet() < cost ? 'smithGold' : !preview.canRefine || stock.active?.() === false ? 'smithBlocked' : undefined;
    return { gear, currentLevel, nextLevel, maxLevel, ore, oreCount, oreOwned, successRate, cost, blocked };
  });

  /** 測試可指定精煉擲骰，正式場次與戰鬥、掉落亂數相互獨立。 */
  constructor(private readonly random: () => number = Math.random) {}

  /** 同步讀取遠征錢包，商店購物後不得沿用進店前的金額。 */
  wallet(): number {
    return this.stock()?.wallet() ?? 0;
  }

  /** 每層成功入帳後，在重設交易前呼叫一次。以本層精煉結果更新前層庫存，再加入有新編號的獎勵。 */
  captureBanked(gear: readonly GearInstance[], materials: Readonly<Record<number, number>>): void {
    const previous = this.apply(this.bankedGear, this.bankedMaterials);
    this.bankedGear = [...previous.gear, ...gear];
    this.bankedMaterials = previous.materials;
    for (const [id, count] of Object.entries(remainingOre(materials, {}))) {
      this.bankedMaterials[+id] = (this.bankedMaterials[+id] ?? 0) + count;
    }
  }

  /** 每次進店只需提供本區的原始戰利品。前區已結算的物品會一起顯示。 */
  open(stock: RoomSmithStock): void {
    const materials = remainingOre(stock.materials, {});
    for (const [id, count] of Object.entries(this.bankedMaterials)) {
      materials[+id] = (materials[+id] ?? 0) + count;
    }
    this.stock.set({ ...stock, gear: [...this.bankedGear, ...stock.gear], materials });
    this.result.set(null);
    this.selected.set(null);
  }

  /** 僅可選取本趟可精煉的裝備。 */
  select(uid: string): void {
    if (!this.items().some(item => item.uid === uid) || uid === this.quote()?.gear.uid) return;
    this.selected.set(uid);
    this.result.set(null);
  }

  /** 每份報價只能嘗試一次。交易成立才扣金幣和礦石，回傳是否已支付本次精煉。 */
  attempt(quote: RoomSmithQuote): boolean {
    const stock = this.stock();
    if (!stock || quote !== this.quote() || quote.blocked || stock.active?.() === false) return false;
    const gold = stock.wallet();
    if (!Number.isSafeInteger(gold) || gold < quote.cost) return false;
    const materials = remainingOre(stock.materials, this.spent());
    const item = quote.gear;
    const stockItem = singleItem(item, materials, 0);
    const preview = getBlacksmithRefinePreview(item, stockItem);
    if (!preview || preview.oreOwned < quote.oreCount || preview.currentLevel !== quote.currentLevel) return false;
    const outcome = performLocalRefine(stock.character, { ...stockItem, kafra: preview.kafra }, item.uid, [], this.random);
    if (!outcome.attempted || stock.spend(quote.cost) === false) return false;
    this.protectedGear.add(item.uid);
    this.updated.update(previous => new Map(previous).set(item.uid, outcome.stash.inventory[0]!));
    this.spent.update(previous => ({ ...previous, [quote.ore]: (previous[quote.ore] ?? 0) + quote.oreCount }));
    this.result.set({ success: outcome.success, level: outcome.newRefine });
    return true;
  }

  /** 從原始清單產生結算副本。相同編號只保留一件，重試結算不再加裝備或累扣材料。 */
  apply(gear: readonly GearInstance[], materials: Readonly<Record<number, number>>) {
    const unique = new Map<string, GearInstance>();
    const edits = this.updated();
    for (const item of gear) {
      const refined = edits.get(item.uid);
      unique.set(item.uid, refined?.itemId === item.itemId ? refined : item);
    }
    return { gear: [...unique.values()], materials: remainingOre(materials, this.spent()) };
  }

  /** 本區結算只發新掉落。礦石先扣前區餘額，超出的消耗才從本區扣除，供死亡折半前使用。 */
  settle(gear: readonly GearInstance[], materials: Readonly<Record<number, number>>) {
    const bankedIds = new Set(this.bankedGear.map(item => item.uid));
    const fresh = gear.filter(item => !bankedIds.has(item.uid));
    const spentHere = remainingOre(this.spent(), this.bankedMaterials);
    return { gear: this.apply(fresh, materials).gear, materials: remainingOre(materials, spentHere) };
  }

  /** 回傳前區裝備的成功或保底變更與已用礦石。沒有異動時沿用既有結算流程。 */
  bankedChanges(): BankedRefinements | undefined {
    const updated = this.updated();
    const gear = this.bankedGear.flatMap(before => {
      const after = updated.get(before.uid);
      return after ? [{ before, after }] : [];
    });
    const materials: Record<number, number> = {};
    for (const [id, count] of Object.entries(this.spent())) {
      const amount = Math.min(count, this.bankedMaterials[+id] ?? 0);
      if (amount > 0) materials[+id] = amount;
    }
    return gear.length || Object.keys(materials).length ? { gear, materials } : undefined;
  }

  /** 撤銷店內操作資格，保留精煉紀錄供再訪與結算。 */
  close(): void {
    this.stock.set(null);
    this.result.set(null);
    this.selected.set(null);
  }

  /** 跨區時清空當區交易。保留已授予的裝備與材料，下一趟遠征另建實例。 */
  reset(): void {
    this.close();
    this.protectedGear.clear();
    this.updated.set(new Map());
    this.spent.set({});
  }
}
