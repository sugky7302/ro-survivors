import { computed, signal } from '@angular/core';
import { rollFieldGear, type BattleState, type BattleSummary } from '@game/stages';
import type { GearInstance } from '@game/inventory';
import { getEquipmentById } from '@game/equipment';
import { ROOM_ROUTES, ROUTE_LENGTH, routeDoors, type RouteReward } from './room-route';
import { RoomTracks, type RoomTrackOffer } from './room-tracks';

const ROOM_REWARDS = ['skill', 'boost', 'shop', 'chest', 'gear', 'material', 'expand', 'awaken'] as const;
/** 房間獎勵的用途決定是否推進主線、消耗金幣或結算關卡。 */
export type RoomReward = typeof ROOM_REWARDS[number];
const ROOM_ITEMS = ['heal', 'speed', 'freeze'] as const;
/** 試玩只開放手動使用的三種消耗品。 */
export type RoomItem = typeof ROOM_ITEMS[number];
const ROOM_SCREENS = ['combat', 'doors', 'choose', 'checkpoint', 'summary', 'leaving'] as const;
/** 同一時間只有一個面板可以消耗資源。 */
type RoomScreen = typeof ROOM_SCREENS[number];
/** 選項由目前開啟的房間持有，切換房間後舊選項失效。 */
export interface RoomChoice {
  readonly offer?: RoomTrackOffer;
  readonly item?: RoomItem;
  readonly cost: number;
  readonly equipment?: GearInstance;
  readonly material?: 'str' | 'dex' | 'int';
}
/** 由主線門或追兵決定下一次開戰的房型。 */
export interface RoomEncounter {
  readonly kind: 'fight' | 'pursuit' | 'boss';
  readonly index: number;
  readonly threat: number;
}
/** 只供房間制結算顯示，不保存戰場實例。 */
export interface RoomResult {
  readonly stage: string;
  readonly victory: boolean;
  readonly exp: number;
  readonly gold: number;
  readonly gear: number;
  readonly cards: number;
  readonly kills: number;
  readonly shards: number;
}

/** 模擬器生成的傷害與掉落先歸本區。已經結算的前一區不參與死亡扣減。 */
export function roomSettlement(source: BattleSummary, balance: number, prizes: readonly RoomChoice[] = []): BattleSummary {
  const rate = source.victory ? 1 : 0.5;
  /** 死亡折半後只發放完整的單位。 */
  const kept = (amount: number) => Math.floor(Math.max(0, amount) * rate);
  /** 倉庫只接受正整數增量，折半後為零的項目略過。 */
  const reduce = (record: Record<string, number>) =>
    Object.fromEntries(Object.entries(record).flatMap(([key, value]) => kept(value) ? [[key, kept(value)]] : []));
  const rewards = source.fieldRewards;
  const materials = { ...rewards?.materials };
  const shards = { ...rewards?.affixShards };
  const extraGear: GearInstance[] = [];
  for (const prize of prizes) {
    if (prize.equipment) extraGear.push(prize.equipment);
    if (prize.material) {
      shards[prize.material] = (shards[prize.material] ?? 0) + 2;
      materials[985] = (materials[985] ?? 0) + 2;
    }
  }
  return {
    ...source, jobExpGained: 0, baseExpGained: kept(source.baseExpGained),
    zenyEarned: kept(source.zenyEarned + balance),
    lootGear: [...source.lootGear, ...extraGear],
    fieldRewards: {
      materials: reduce(materials), affixShards: reduce(shards),
      baseStones: reduce(rewards?.baseStones ?? {}), salvaged: rewards?.salvaged ?? 0,
    },
  };
}

/** 記錄同一趟兩關的選路與軌道。換地圖時只重置本區計數，離開戰鬥頁後釋放。 */
export class RoomExpedition {
  readonly screen = signal<RoomScreen>('combat');
  readonly mapOpen = signal(false);
  readonly threat = signal(1);
  readonly distance = signal(2);
  readonly area = signal<0 | 1>(0);
  readonly cleared = signal(0);
  readonly detour = signal(false);
  readonly items = signal<readonly (RoomItem | null)[]>(['heal', 'freeze']);
  readonly replacing = signal<RoomChoice | null>(null);
  readonly reward = signal<RoomReward>('skill');
  readonly choices = signal<readonly RoomChoice[]>([]);
  readonly history = signal<readonly RoomResult[]>([]);
  readonly route = signal<readonly number[]>([ROOM_ROUTES[0][0].id]);
  readonly doors = computed(() => routeDoors(this.area(), this.route().at(-1)!));
  readonly full = signal(false);
  // 怪物掉落由戰鬥結算入帳，另記清房獎勵與消費差額，避免把掉落算兩次。
  readonly balance = signal(0);
  private readonly drops = signal(0);
  readonly wallet = computed(() => this.balance() + this.drops());
  readonly picked = signal<RoomChoice | null>(null);
  readonly tracks: RoomTracks;
  readonly prizes: RoomChoice[] = [];
  private branch: 'shop' | 'chest' = 'shop';
  private pendingPursuit = false;
  private readonly treasures: readonly number[];

  /** 每區隨機一處寶箱支線，保證兩張地圖都能遇到商人與寶箱。 */
  constructor(pool: readonly string[], loadout: { designated: readonly string[]; banished: readonly string[] },
    private readonly random: () => number = Math.random) {
    this.tracks = new RoomTracks(pool, loadout);
    this.treasures = [1 + Math.floor(random() * (ROUTE_LENGTH - 1)), 1 + Math.floor(random() * (ROUTE_LENGTH - 1))];
  }

  /** 變更主要畫面時離開地圖，避免舊路線覆蓋新房間。 */
  private transition(screen: RoomScreen): void {
    this.mapOpen.set(false);
    this.screen.set(screen);
  }

  /** 場景載入後恢復操作。跨區載入期間不接受下一次進房請求。 */
  ready(): void {
    if (this.screen() === 'leaving') this.transition('combat');
  }

  /** 新一般房預留支線，追兵戰已消耗支線。王房不開放下一區的選門。 */
  doorCount(kind: RoomEncounter['kind']): number {
    if (kind === 'boss') return 0;
    return this.doors().length + (kind === 'fight' ? 1 : 0);
  }

  /** 地圖只揭露已抵達岔路的支線類型。 */
  sideAt(depth: number): 'shop' | 'chest' {
    return this.treasures[this.area()] === depth ? 'chest' : 'shop';
  }

  /** 只處理一次清房。追兵戰不再給主線金幣，也不重複開放支線。 */
  observe(state: BattleState): void {
    this.drops.set(state.loot.zeny);
    const room = state.roomCombat;
    if (!room?.cleared || state.summary || this.screen() !== 'combat') return;
    // 模擬器切換戰場前仍可能交付前一房的畫面。只接受本次請求的進度與房型。
    const expected = this.pendingPursuit ? 'pursuit' : this.route().length === ROUTE_LENGTH ? 'boss' : 'fight';
    if (room.kind !== expected || room.index !== this.cleared()) return;
    if (room.kind === 'pursuit') {
      this.distance.set(2);
      this.threat.update(v => Math.min(5, v + 1));
      this.pendingPursuit = false;
      this.open(this.branch);
    } else if (room.kind === 'boss') {
      this.cleared.set(ROUTE_LENGTH);
      this.afterBoss();
    } else {
      this.cleared.set(room.index + 1);
      this.balance.update(v => v + 10);
      this.detour.set(false);
      this.transition('doors');
    }
  }

  /** 支線每個岔路只能探索一次。追兵追上時先戰鬥，擊退後才可購買。 */
  visitSide(): RoomEncounter | undefined {
    if (this.screen() !== 'doors' || this.detour() || this.pendingPursuit) return;
    this.detour.set(true);
    this.branch = this.sideAt(this.cleared());
    this.distance.update(gap => gap - 1);
    if (!this.distance()) {
      this.pendingPursuit = true;
      return this.fight('pursuit');
    }
    this.open(this.branch);
    return;
  }

  /** 只接受當前相鄰門的獎勵。追兵尚未擊退或已選擇時不可重抽。 */
  chooseDoor(kind: RouteReward): void {
    if (this.screen() !== 'doors' || this.pendingPursuit || !this.doors().some(door => door.reward === kind)) return;
    this.open(kind);
  }

  /** 建立一次性選項。每房花費上限為清房保底收入，空錢包也能走主線。 */
  private open(reward: RoomReward): void {
    this.reward.set(reward);
    this.full.set(false);
    this.picked.set(null);
    this.replacing.set(null);
    let choices: RoomChoice[];
    if (reward === 'shop') {
      const card = this.tracks.offers('skill', { market: true })[0];
      const boost = this.tracks.offers('boost')[0];
      choices = [
        ...(card ? [{ offer: card, cost: 10 }] : []),
        ...(boost ? [{ offer: boost, cost: 8 }] : []),
        ...ROOM_ITEMS.map(item => ({ item, cost: 5 })),
      ];
    } else if (reward === 'gear') {
      // 依區域魔物的裝備池給出兩件可辨識的實物。選取後直到本關結算才入庫。
      choices = (this.area() ? [2305, 2404] : [2102, 2262]).filter(id => getEquipmentById(id)).map(id => ({
        equipment: rollFieldGear(`room-${this.area()}-${this.cleared()}-${id}`, id, this.area() ? 2 : 1, 1, 1, 0, this.random), cost: 0,
      }));
    } else if (reward === 'material') {
      choices = (['str', 'dex', 'int'] as const).map(material => ({ material, cost: 0 }));
    } else if (reward === 'chest') {
      choices = [{ cost: 10 }];
    } else {
      choices = this.tracks.offers(reward).map(offer => ({ offer, cost: 0 }));
    }
    this.choices.set(choices);
    this.transition('choose');
  }

  /** 滿級招式及擴充選項分開處理，避免領取一項便失去另一項。 */
  private afterBoss(): void {
    this.open('expand');
    if (!this.choices().length) this.awaken();
  }

  /** 沒有符合條件的技能便直接前往關卡結算。 */
  private awaken(): void {
    this.open('awaken');
    if (!this.choices().length) this.transition('checkpoint');
  }

  /** 只接受本房產生的選項。接收失敗時保留錢與選項，滿格的消耗品由玩家選擇替換。 */
  take(choice: RoomChoice, slot?: number): void {
    if (this.screen() !== 'choose' || this.picked() || !this.choices().includes(choice)) return;
    if (this.wallet() < choice.cost) return;
    if (this.reward() === 'chest' && !choice.offer) {
      const pool = this.tracks.offers('boost');
      const offer = pool[Math.floor(this.random() * pool.length)];
      if (!offer) return;
      this.balance.update(gold => gold - choice.cost);
      this.choices.set([{ offer: { ...offer, level: 2 }, cost: 0 }]);
      return;
    }
    if (choice.equipment || choice.material) {
      this.prizes.push(choice);
    } else if (choice.item) {
      const index = slot ?? this.items().indexOf(null);
      if (index < 0) { this.replacing.set(choice); return; }
      if (index > 1 || (slot !== undefined && this.replacing() !== choice)) return;
      this.items.update(items => items.map((item, i) => i === index ? choice.item! : item));
    } else if (!choice.offer || !this.tracks.take(choice.offer)) {
      this.full.set(true);
      return;
    }
    this.balance.update(gold => gold - choice.cost);
    this.replacing.set(null);
    this.full.set(false);
    this.picked.set(choice);
  }

  /** 主線必須先選取一張。滿格時仍能跳過，支線可以不購物直接離開。 */
  proceed(): RoomEncounter | undefined {
    if (this.screen() !== 'choose' || this.replacing()) return;
    const reward = this.reward();
    if (reward === 'shop' || reward === 'chest') {
      this.transition('doors');
      return;
    }
    if ((reward === 'expand' || reward === 'awaken') && this.choices().length && !this.picked()) return;
    if (reward === 'expand') { this.awaken(); return; }
    if (reward === 'awaken') { this.transition('checkpoint'); return; }
    if (!this.picked() && this.choices().length && !this.full()) return;
    const door = this.doors().find(node => node.reward === reward);
    if (!door) return;
    this.route.update(path => [...path, door.id]);
    return this.fight(door.boss ? 'boss' : 'fight');
  }

  /** 產生同一張地圖的開戰請求，主線索引與追兵強度分開計算。 */
  private fight(kind: RoomEncounter['kind']): RoomEncounter {
    this.transition('combat');
    return { kind, index: this.cleared(), threat: this.threat() };
  }

  /** 模擬器確認使用成功後才消耗物品。 */
  use(slot: number, apply: (id: RoomItem) => boolean): void {
    const item = this.items()[slot];
    if (!item || this.screen() !== 'combat' || this.mapOpen()) return;
    if (apply(item)) this.items.update(items => items.map((it, i) => i === slot ? null : it));
  }

  /** 正式結算成功後追加紀錄。第一區勝利只保留至下一區，不提供中途回城。 */
  settle(summary: BattleSummary): void {
    if (this.history().some(r => r.stage === summary.stageId)) return;
    this.history.update(rows => [...rows, {
      stage: summary.stageId, victory: summary.victory, exp: summary.baseExpGained, gold: summary.zenyEarned,
      shards: Object.values(summary.fieldRewards?.affixShards ?? {}).reduce((a, b) => a + b, 0),
      gear: summary.lootGear.length, cards: summary.lootCards.length, kills: summary.kills,
    }]);
    this.mapOpen.set(false);
    this.transition('summary');
  }

  /** 只允許成功結算原野後前往斐揚。跨關不清除軌道、兩格補給和追兵距離。 */
  cross(): boolean {
    if (this.area() || this.screen() !== 'summary' || !this.history()[0]?.victory) return false;
    this.area.set(1);
    this.transition('leaving');
    this.cleared.set(0);
    this.balance.set(0);
    this.drops.set(0);
    this.detour.set(false);
    this.route.set([ROOM_ROUTES[1][0].id]);
    this.prizes.length = 0;
    return true;
  }
}
