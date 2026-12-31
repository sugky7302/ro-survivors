import { computed, signal } from '@angular/core';
import { rollFieldGear, type BattleState, type BattleSummary } from '@game/stages';
import type { GearInstance } from '@game/inventory';
import { getEquipmentById } from '@game/equipment';
import { ROOM_ROUTES, ROUTE_LENGTH, routeDoors, type RouteReward } from './room-route';
import type { Character } from '@game/characters';
import { RoomSmith } from './room-smith';
import { nearbyChest, portalTargets } from './room-portals';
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
export function roomSettlement(source: BattleSummary, balance: number, prizes: readonly RoomChoice[] = [], smith?: RoomSmith): BattleSummary {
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
  const gear = [...source.lootGear, ...extraGear];
  const settled = smith?.settle(gear, materials) ?? { gear, materials };
  return {
    ...source, jobExpGained: 0, baseExpGained: kept(source.baseExpGained),
    zenyEarned: kept(source.zenyEarned + balance),
    lootGear: settled.gear,
    fieldRewards: {
      materials: reduce(settled.materials), affixShards: reduce(shards),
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
  readonly chestVisible = signal(false);
  readonly exitReady = signal(false);
  readonly shopping = signal(false);
  readonly smith = new RoomSmith();
  readonly smithOpen = signal(false);
  private readonly shopBranch = signal(0);
  private landingAt = 0;
  private exits: ReturnType<typeof portalTargets> = [];
  readonly items = signal<readonly (RoomItem | null)[]>(['heal', 'freeze']);
  readonly replacing = signal<RoomChoice | null>(null);
  readonly reward = signal<RoomReward>('skill');
  readonly choices = signal<readonly RoomChoice[]>([]);
  readonly history = signal<readonly RoomResult[]>([]);
  readonly route = signal<readonly number[]>([ROOM_ROUTES[0][0].id]);
  readonly doors = computed(() => routeDoors(this.area(), this.route().at(-1)!, this.treasures[this.area()], this.shopBranch()));
  readonly full = signal(false);
  // 怪物掉落已由戰鬥結算入帳，只記錄商店和寶箱支出，避免重複入帳。
  readonly balance = signal(0);
  private readonly drops = signal(0);
  readonly wallet = computed(() => this.balance() + this.drops());
  readonly picked = signal<RoomChoice | null>(null);
  // 每次進店都會重建商品。以本次報價物件記錄成交，避免連點或上次到店的選項重複扣款。
  readonly purchased = signal<ReadonlySet<RoomChoice>>(new Set());
  readonly tracks: RoomTracks;
  readonly prizes: RoomChoice[] = [];

  private pendingPursuit = false;
  private readonly treasures: readonly number[];

  /** 每區隨機一處付費寶箱門，保證兩張地圖都能遇到商人與寶箱。 */
  constructor(pool: readonly string[], loadout: { designated: readonly string[]; banished: readonly string[] },
    private readonly random: () => number = Math.random) {
    this.tracks = new RoomTracks(pool, loadout, this.shopping);
    this.treasures = [1 + Math.floor(random() * (ROUTE_LENGTH - 2)), 1 + Math.floor(random() * (ROUTE_LENGTH - 2))];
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

  /** 追兵只攔截通往付費房的道路，擊退後自動進房。 */
  doorCount(kind: RoomEncounter['kind']): number {
    return kind === 'fight' ? this.doors().length : 0;
  }

  /** 點地圖或出口僅請求移動。當房獎勵未處理完時，先引導至門廳中央。 */
  destination(index: number): { x: number; y: number } | undefined {
    if (this.screen() !== 'doors' || !this.exits[index]) return;
    return this.exitReady() ? this.exits[index] : this.chest;
  }

  chest = { x: 0, y: 0 };

  /** 清房後先拾取身旁的寶箱。商品房可直接從出口離開。 */
  private approach(state: BattleState): RoomEncounter | undefined {
    if (this.mapOpen() || this.smithOpen() || state.phase !== 'running' || !this.exits.length || state.player.dead) return;
    const { x, y } = state.player;
    const unit = state.roomCombat!.layout.tileSize;
    if (this.exitReady()) {
      const index = this.exits.findIndex(door => Math.hypot(door.x - x, door.y - y) <= unit * .59);
      const door = this.doors()[index];
      if (door) return this.chooseDoor(door.reward);
      return;
    }
    if (this.chestVisible() && state.wave.elapsedMs >= this.landingAt &&
        Math.hypot(this.chest.x - x, this.chest.y - y) <= unit * .65) this.openRoomChest();
    return;
  }

  /** 只處理本次進房的戰況。重複的清房畫面只更新玩家位置，不重發金幣。 */
  observe(state: BattleState): RoomEncounter | undefined {
    this.drops.set(state.loot.zeny);
    const room = state.roomCombat;
    if (!room?.cleared || state.summary) return;
    if (this.screen() === 'doors' && room.kind === 'fight' && room.index + 1 === this.cleared()) {
      return this.approach(state);
    }
    if (this.screen() !== 'combat') return;
    const expected = this.pendingPursuit ? 'pursuit' : this.route().length === ROUTE_LENGTH ? 'boss' : 'fight';
    if (room.kind !== expected || room.index !== this.cleared()) return;
    if (room.kind === 'pursuit') {
      this.distance.set(2);
      this.threat.update(v => Math.min(5, v + 1));
      this.pendingPursuit = false;
      return this.fight('fight');
    }
    if (room.kind === 'boss') {
      this.cleared.set(ROUTE_LENGTH);
      this.afterBoss();
      return;
    }
    this.cleared.set(room.index + 1);
    this.exits = portalTargets(room);
    if (room.shop) {
      this.shopping.set(true);
      this.exitReady.set(true);
      this.open('shop');
    } else {
      this.chest = nearbyChest(room, state.player ?? { x: room.centerX, y: room.centerY }, state.mapBounds?.isWalkable);
      this.landingAt = (state.wave?.elapsedMs ?? 0) + 360;
      this.chestVisible.set(true);
    }
    this.transition('doors');
    return this.approach(state);
  }

  /** 拾取只會開啟本房預定報酬。選單尚未離開或已領取時不可重抽。 */
  private openRoomChest(): void {
    if (this.screen() !== 'doors' || this.exitReady() || !this.chestVisible() || this.mapOpen()) return;
    this.chestVisible.set(false);
    this.open(this.reward());
  }

  /** 選門只記錄下一房的報酬，抵達並清房後才會抽選。王房不產生一般寶箱。 */
  chooseDoor(reward: RouteReward | 'shop' | 'chest' | null): RoomEncounter | undefined {
    if (this.screen() !== 'doors' || !this.exitReady() || this.mapOpen() || this.smithOpen() || this.replacing()) return;
    const door = this.doors().find(node => node.reward === reward);
    if (!door) return;
    this.shopping.set(false);
    this.purchased.set(new Set());
    this.smith.close();
    if (reward === 'shop') this.shopBranch.set(this.random());
    this.route.update(path => [...path, door.id]);
    this.exitReady.set(false);
    this.exits = [];
    this.choices.set([]);
    this.picked.set(null);
    if (door.boss) return this.fight('boss');
    this.reward.set(door.reward!);
    if (reward === 'shop' || reward === 'chest') {
      this.distance.update(gap => gap - 1);
      this.pendingPursuit = this.distance() === 0;
    }
    return this.fight(this.pendingPursuit ? 'pursuit' : 'fight');
  }

  /** 只允許本房鐵匠存取本趟戰利品。離開面板後不能用先前的報價付款。 */
  visitSmith(character: Character, state: BattleState): void {
    if (!this.shopping() || this.screen() !== 'doors' || this.replacing() || this.smithOpen() || !state.roomCombat?.shop) return;
    this.smithOpen.set(true);
    this.smith.open({
      character, gear: [...state.loot.gear, ...this.prizes.flatMap(prize => prize.equipment ? [prize.equipment] : [])],
      materials: { 985: this.prizes.filter(prize => prize.material).length * 2 },
      wallet: this.wallet, active: () => this.shopping() && this.smithOpen(),
      spend: amount => {
        if (!this.shopping() || !this.smithOpen() || amount > this.wallet()) return false;
        this.balance.update(value => value - amount);
        return true;
      },
    });
  }

  /** 離開鐵匠後繼續本房的探索和傷害測試。 */
  leaveSmith(): void {
    this.smith.close();
    this.smithOpen.set(false);
  }

  /** 建立一次性選項。付費房即使金幣不足，也能放棄獎勵離開。 */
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
      // 依區域裝備池給出三件可辨識的實物。選取後直到本關結算才入庫。
      choices = (this.area() ? [2305, 2404, 2502] : [2102, 2262, 2301]).filter(id => getEquipmentById(id)).map(id => ({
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
    this.transition(this.shopping() ? 'doors' : 'choose');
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
    const market = this.shopping() && this.screen() === 'doors' && !this.smithOpen() && !this.mapOpen();
    if (!this.choices().includes(choice) || this.purchased().has(choice)) return;
    if (!market && (this.screen() !== 'choose' || this.picked())) return;
    if (this.replacing() && this.replacing() !== choice) return;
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
    if (market) this.purchased.update(items => new Set(items).add(choice));
    this.picked.set(choice);
  }

  /** 結束本房選擇後只解鎖出口。滿格或付費房可略過，王房走獨立的結算流程。 */
  proceed(): RoomEncounter | undefined {
    if (this.screen() !== 'choose' || this.replacing()) return;
    const reward = this.reward();
    if ((reward === 'expand' || reward === 'awaken') && this.choices().length && !this.picked()) return;
    if (reward === 'expand') { this.awaken(); return; }
    if (reward === 'awaken') { this.transition('checkpoint'); return; }
    if (reward !== 'shop' && reward !== 'chest' && !this.picked() && this.choices().length && !this.full()) return;
    this.exitReady.set(true);
    this.transition('doors');
    return;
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
    this.smith.reset();
    this.shopping.set(false);
    this.purchased.set(new Set());
    this.area.set(1);
    this.transition('leaving');
    this.cleared.set(0);
    this.balance.set(0);
    this.drops.set(0);
    this.reward.set(ROOM_REWARDS[0]);
    this.chestVisible.set(false);
    this.exitReady.set(false);
    this.exits = [];
    this.choices.set([]);
    this.picked.set(null);
    this.route.set([ROOM_ROUTES[1][0].id]);
    this.prizes.length = 0;
    return true;
  }
}
