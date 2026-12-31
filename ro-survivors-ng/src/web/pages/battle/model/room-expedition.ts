import { computed, signal } from '@angular/core';
import { rollFieldGear, type BattleState, type BattleSummary } from '@game/stages';
import type { GearInstance } from '@game/inventory';
import { getEquipmentById } from '@game/equipment';
import { ROOM_ROUTES, ROUTE_LENGTH, floorNodes, routeDoors, type RouteNode, type RouteReward } from './room-route';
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
/** 只供房間制逐層結算顯示，不保存戰場實例。 */
export interface RoomResult {
  readonly floor: number;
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

/** 記錄同一趟遠征的選路與軌道。換地圖時只重置本區計數，離開戰鬥頁後釋放。 */
export class RoomExpedition {
  readonly screen = signal<RoomScreen>('combat');
  readonly mapOpen = signal(false);
  readonly threat = signal(1);
  readonly distance = signal(2);
  readonly area = signal<0 | 1>(0);
  readonly floor = signal(1);
  readonly cleared = signal(0);
  readonly chestVisible = signal(false);
  readonly exitReady = signal(false);
  readonly shopping = signal(false);
  readonly smith = new RoomSmith();
  readonly smithOpen = signal(false);
  private readonly branch = signal(false);
  private readonly seed = signal(0);
  readonly routeSeed = this.seed.asReadonly();
  readonly nodes = computed(() => floorNodes(this.area(), this.routeSeed()));
  private readonly historyIds = signal<readonly number[]>([1]);
  readonly pathHistory = this.historyIds.asReadonly();
  private pickupAfterMs = 0;
  private exits: ReturnType<typeof portalTargets> = [];
  readonly items = signal<readonly (RoomItem | null)[]>(['heal', 'freeze']);
  readonly replacing = signal<RoomChoice | null>(null);
  readonly reward = signal<RoomReward>('skill');
  readonly choices = signal<readonly RoomChoice[]>([]);
  readonly history = signal<readonly RoomResult[]>([]);
  readonly route = signal<readonly number[]>([ROOM_ROUTES[0][0].id]);
  readonly doors = computed(() => this.knownDoors(this.route().at(-1)!));

  /** 還原已走訪節點的出口。支路只能接回進入前的兩個免費選項。 */
  knownDoors(id: number): readonly RouteNode[] {
    const path = this.pathHistory();
    const index = path.indexOf(id);
    if (index < 0) return [];
    const side = this.nodes().find(node => node.id === id)?.lane === 2;
    const doors = routeDoors(this.nodes(), side ? path[index - 1] : id, this.routeSeed());
    return side ? doors.slice(0, 2) : doors;
  }

  readonly full = signal(false);
  // 怪物掉落已由戰鬥結算入帳，只記錄商店和寶箱支出，避免重複入帳。
  readonly balance = signal(0);
  readonly rareEntryCost = 10;
  readonly canEnterRare = computed(() => this.wallet() >= this.rareEntryCost);
  private readonly drops = signal(0);
  readonly wallet = computed(() => this.balance() + this.drops());
  readonly picked = signal<RoomChoice | null>(null);
  // 每次進店都會重建商品。以本次報價物件記錄成交，避免連點或上次到店的選項重複扣款。
  readonly purchased = signal<ReadonlySet<RoomChoice>>(new Set());
  readonly tracks: RoomTracks;
  readonly prizes: RoomChoice[] = [];

  private pendingPursuit = false;
  /** 只在開始新樓層時重抽路線，保留跨層的追兵距離與威脅。 */
  private rollFloor(): void {
    this.seed.set(this.random());
    this.historyIds.set([1]);
    this.branch.set(false);
  }

  /** 從指定樓層建立路線，未指定時從原野起步。 */
  constructor(pool: readonly string[], loadout: { designated: readonly string[]; banished: readonly string[] },
    private readonly random: () => number = Math.random, start?: { area: 0 | 1; floor: number }) {
    if (start) {
      this.area.set(start.area);
      this.floor.set(start.area && Number.isInteger(start.floor) && start.floor >= 1 && start.floor <= 5 ? start.floor : 1);
    }
    this.tracks = new RoomTracks(pool, loadout, this.shopping);
    this.rollFloor();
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

  /** 點地圖或出口僅請求移動。未領獎時先走向寶箱，領獎後不提供無力支付的路線。 */
  destination(index: number): { x: number; y: number } | undefined {
    if (this.screen() !== 'doors' || !this.exits[index]) return;
    if (!this.exitReady()) return this.chest;
    if (this.doors()[index]?.reward === 'chest' && !this.canEnterRare()) return;
    return this.exits[index];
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
    if (this.chestVisible() && state.wave.elapsedMs >= this.pickupAfterMs &&
        Math.hypot(this.chest.x - x, this.chest.y - y) <= unit * .65) this.openRoomChest();
    return;
  }

  /** 只處理本次進房的戰況。重複的清房畫面只更新玩家位置，不重發金幣。 */
  observe(state: BattleState): RoomEncounter | undefined {
    this.drops.set(state.loot.zeny);
    const room = state.roomCombat;
    if (!room?.cleared || state.summary) return;
    if (this.screen() === 'doors' && room.kind === 'fight' && room.index + (this.branch() ? 0 : 1) === this.cleared()) {
      return this.approach(state);
    }
    if (this.screen() !== 'combat') return;
    const expected = this.pendingPursuit ? 'pursuit' : this.route().length === ROUTE_LENGTH ? 'boss' : 'fight';
    if (room.kind !== expected || room.index !== this.cleared()) return;
    if (room.kind === 'pursuit') {
      if (state.phase !== 'running' || state.player.dead || this.mapOpen()) return;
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
    if (!!room.shop !== (this.reward() === 'shop')) return;
    if (!this.branch()) this.cleared.set(room.index + 1);
    this.exits = portalTargets(room);
    if (room.shop) {
      this.shopping.set(true);
      this.exitReady.set(true);
      this.open('shop');
    } else {
      this.chest = nearbyChest(room, state.player ?? { x: room.centerX, y: room.centerY }, state.mapBounds?.isWalkable);
      // 只有受困而落在腳下時才等待動畫，避免清房瞬間彈窗。走進寶箱可立即拾取。
      const atFeet = this.chest.x === state.player?.x && this.chest.y === state.player?.y;
      this.pickupAfterMs = atFeet ? (state.wave?.elapsedMs ?? 0) + 360 : 0;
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

  /** 抵達門檻才確定下一房。稀有房先檢查餘額，追兵攔截時延後扣款。 */
  chooseDoor(reward: RouteReward | 'shop' | 'chest' | null): RoomEncounter | undefined {
    if (this.screen() !== 'doors' || !this.exitReady() || this.mapOpen() || this.smithOpen() || this.replacing()) return;
    const door = this.doors().find(node => node.reward === reward);
    if (!door || (reward === 'chest' && !this.canEnterRare())) return;
    this.shopping.set(false);
    this.purchased.set(new Set());
    this.smith.close();
    // 支線暫佔同一深度。合流時替換暫存的節點，主線進度只計算一次。
    this.route.update(path => [...(this.branch() ? path.slice(0, -1) : path), door.id]);
    this.historyIds.update(path => [...path, door.id]);
    this.branch.set(reward === 'shop' || reward === 'chest');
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

  /** 建立本房選項。稀有房已收入場費，只有商品房的選項另計售價。 */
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
        equipment: rollFieldGear(`room-${this.area()}-${this.floor()}-${this.cleared()}-${id}`, id, this.area() ? 2 : 1, 1, 1, 0, this.random), cost: 0,
      }));
    } else if (reward === 'material') {
      choices = (['str', 'dex', 'int'] as const).map(material => ({ material, cost: 0 }));
    } else if (reward === 'chest') {
      choices = this.tracks.offers('boost').map(offer => ({ offer: { ...offer, level: 2 }, cost: 0 }));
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

  /** 結束本房選擇後只解鎖出口。滿格或無候選時可略過，王房走獨立的結算流程。 */
  proceed(): RoomEncounter | undefined {
    if (this.screen() !== 'choose' || this.replacing()) return;
    const reward = this.reward();
    if ((reward === 'expand' || reward === 'awaken') && this.choices().length && !this.picked()) return;
    if (reward === 'expand') { this.awaken(); return; }
    if (reward === 'awaken') { this.transition('checkpoint'); return; }
    if (reward !== 'shop' && !this.picked() && this.choices().length && !this.full()) return;
    this.exitReady.set(true);
    this.transition('doors');
    return;
  }

  /** 進入稀有房戰鬥時扣一次入場費。追兵戰與恢復既有戰鬥都不收費。 */
  private fight(kind: RoomEncounter['kind']): RoomEncounter {
    if (kind === 'fight' && this.reward() === 'chest') this.balance.update(gold => gold - this.rareEntryCost);
    this.transition('combat');
    return { kind, index: this.cleared(), threat: this.threat() };
  }

  /** 模擬器確認使用成功後才消耗物品。 */
  use(slot: number, apply: (id: RoomItem) => boolean): void {
    const item = this.items()[slot];
    if (!item || this.screen() !== 'combat' || this.mapOpen()) return;
    if (apply(item)) this.items.update(items => items.map((it, i) => i === slot ? null : it));
  }

  /** 正式結算成功後追加紀錄。同一樓層不能重複入帳。 */
  settle(summary: BattleSummary): void {
    if (this.screen() === 'leaving' || (summary.victory && this.screen() !== 'checkpoint')) return;
    if (this.history().some(r => r.stage === summary.stageId && r.floor === this.floor())) return;
    this.history.update(rows => [...rows, {
      stage: summary.stageId, floor: this.floor(), victory: summary.victory, exp: summary.baseExpGained, gold: summary.zenyEarned,
      shards: Object.values(summary.fieldRewards?.affixShards ?? {}).reduce((a, b) => a + b, 0),
      gear: summary.lootGear.length, cards: summary.lootCards.length, kills: summary.kills,
    }]);
    this.mapOpen.set(false);
    this.transition('summary');
  }

  /** 擊敗本層頭目並成功寫入獎勵後，才可前往下一個已開放樓層。 */
  canCross(): boolean {
    return this.screen() === 'summary' && !!this.history().at(-1)?.victory && (!this.area() || this.floor() < 5);
  }

  /** 原野接斐揚一樓，洞穴依序下樓。軌道、道具及追兵狀態沿用，當層獎勵重新累計。 */
  cross(): boolean {
    if (!this.canCross()) return false;
    this.floor.set(this.area() ? this.floor()+1 : 1);
    this.smith.reset();
    this.shopping.set(false);
    this.purchased.set(new Set());
    this.area.set(1);
    this.rollFloor();
    this.transition('leaving');
    this.cleared.set(0);
    this.pendingPursuit = false;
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
