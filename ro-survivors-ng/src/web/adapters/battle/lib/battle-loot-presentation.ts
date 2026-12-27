import {
  BattlePhase, BattlePickupKind, deathPickups, fatalFeedback, pickupEventSource,
  type BattleEvent, type BattlePickupState, type BattleState,
} from '@game';

const LANDING_MS = 100;
const ABSORB_MS = 80;

/** 記錄一件戰利品的落地畫面與仍待交付的吸取回饋。 */
interface PresentedDrop {
  readonly pickup: BattlePickupState;
  readonly death: Extract<BattleEvent, { type: 'monster_die' }>;
  readonly events: BattleEvent[];
  deathFrame?: number;
  poseDrawn?: boolean;
  appearedAt?: number;
  absorbedAt?: number;
  collected?: boolean;
  done?: boolean;
}

/** 紀錄一幀已結算的 HUD 獎勵與顯示該筆結果前須完成的動畫。 */
interface RewardFrame {
  readonly player: Pick<BattleState['player'], 'exp' | 'expNext' | 'level' | 'bankedLevels' | 'bankedChests'>;
  readonly loot: Pick<BattleState['loot'], 'zeny' | 'chestsOpened'>;
  readonly dependsOn: readonly PresentedDrop[];
}

/** 依每隻怪物的死亡影格呈現掉落。即使獎勵已結算，仍能播放落地及吸取。 */
export class BattleLootPresentation {
  private readonly pending = new Map<number, PresentedDrop>();
  private readonly pendingRewards: RewardFrame[] = [];
  private readonly fatalContacts = new Map<Extract<BattleEvent, { type: 'monster_die' }>, {
    readonly atMs: number;
    readonly damage: BattleEvent;
  }>();
  private fatalDamage = new WeakSet<BattleEvent>();
  private lastMonsters: BattleState['monsters'] = [];
  private frameNumber = 0;
  private clock = 0;
  private rewardView?: RewardFrame;

  /** 已有待顯示的取得回饋時，先讓場景完成吸取再開啟選卡或結算。 */
  get hasPendingReward(): boolean {
    return this.pendingRewards.length > 0;
  }

  /** 只在有怪物掉落等待死亡姿勢時向渲染器查詢。 */
  get hasPendingDeathPose(): boolean {
    for (const drop of this.pending.values()) {
      if (drop.deathFrame !== undefined && !drop.poseDrawn) return true;
    }
    return false;
  }

  /** 以剛畫好的姿勢解鎖下一幀的掉落。一次查詢可處理同一擊殺的全部掉落。 */
  confirmDeathPoses(isDrawn: (monsterId: number) => boolean): void {
    const drawn = new Map<number, boolean>();
    for (const drop of this.pending.values()) {
      if (drop.deathFrame === undefined || drop.poseDrawn) continue;
      const id = drop.death.monsterId;
      const ready = drawn.get(id) ?? isDrawn(id);
      drawn.set(id, ready);
      drop.poseDrawn = ready;
    }
  }

  /** 暫停和設定等即時更新同樣使用已完成吸取的獎勵資料。 */
  hudState(state: BattleState): BattleState {
    const view = this.rewardView;
    if (!view) return state;
    const { player, loot } = state;
    if (view.player.exp === player.exp && view.player.expNext === player.expNext &&
        view.player.level === player.level && view.player.bankedLevels === player.bankedLevels &&
        view.player.bankedChests === player.bankedChests && view.loot.zeny === loot.zeny &&
        view.loot.chestsOpened === loot.chestsOpened) return state;
    return {
      ...state,
      player: { ...player, ...view.player },
      loot: { ...loot, ...view.loot },
    };
  }

  /** 全畫面掉落通知照常暫停戰鬥，直到取得畫面可以接手。 */
  get hasPendingReveal(): boolean {
    for (const drop of this.pending.values()) {
      if (drop.events.some(event => event.type === 'drop_reveal')) return true;
    }
    return false;
  }

  /** 重播跳轉後清除舊顯示狀態，獎勵畫面從新的實際狀態重新取樣。 */
  clear(): void {
    this.pending.clear();
    this.pendingRewards.length = 0;
    this.fatalContacts.clear();
    this.fatalDamage = new WeakSet();
    this.lastMonsters = [];
    this.rewardView = undefined;
  }

  /** 留下原始死亡事件身分，讓稍後的接觸、音訊和法術時間軸釋放對應掉落。 */
  observeDeaths(events: readonly BattleEvent[]): void {
    for (const event of events) {
      if (event.type !== 'monster_die') continue;
      const feedback = fatalFeedback.get(event);
      if (feedback) this.fatalDamage.add(feedback.event);
      for (const pickup of deathPickups.get(event) ?? []) {
        this.pending.set(pickup.id, { pickup, death: event, events: [] });
      }
    }
  }

  /** 單體技能的致死浮字在接觸時與死亡同幀顯示。模擬暫停時也能完成演出。 */
  readyFatalContacts(events: readonly BattleEvent[], now: number, speed: number): readonly BattleEvent[] {
    if (!this.fatalContacts.size && !events.some(event => this.fatalDamage.has(event) || fatalFeedback.has(event))) {
      return events;
    }
    const ready: BattleEvent[] = [];
    const delivered = new Set<BattleEvent>();
    for (const event of events) {
      if (this.fatalDamage.has(event)) {
        delivered.add(event);
        continue;
      }
      if (event.type === 'monster_die') {
        const feedback = fatalFeedback.get(event);
        if (feedback) {
          this.fatalContacts.set(event, { atMs: now + feedback.delayMs / speed, damage: feedback.event });
          continue;
        }
      }
      ready.push(event);
    }
    for (const [death, contact] of this.fatalContacts) {
      if (contact.atMs > now && !delivered.has(contact.damage)) continue;
      ready.push(contact.damage, death);
      this.fatalContacts.delete(death);
    }
    return ready;
  }

  /** 排程尚未交付的死亡保留上一個可見姿勢，讓死亡動畫從同一隻怪物開始。 */
  scene(state: BattleState): BattleState {
    const waiting = new Set<number>();
    for (const drop of this.pending.values()) {
      if (drop.deathFrame === undefined) waiting.add(drop.death.monsterId);
    }
    for (const death of this.fatalContacts.keys()) waiting.add(death.monsterId);
    if (!waiting.size) {
      this.lastMonsters = state.monsters;
      return state;
    }
    const current = new Set(state.monsters.map(monster => monster.id));
    const monsters = [...state.monsters, ...this.lastMonsters.filter(monster => waiting.has(monster.id) && !current.has(monster.id))];
    this.lastMonsters = monsters;
    return { ...state, monsters };
  }

  /** 保留已入袋的聲音和通知，其他事件依原有時序送出。 */
  deferRewards(events: readonly BattleEvent[]): { immediate: readonly BattleEvent[]; dependencies: PresentedDrop[] } {
    if (!this.pending.size) return { immediate: events, dependencies: [] };
    const immediate: BattleEvent[] = [];
    const dependencies = new Set<PresentedDrop>();
    for (const event of events) {
      const source = pickupEventSource.get(event);
      const pending = source === undefined ? undefined : this.pending.get(source);
      if (!pending) {
        immediate.push(event);
        continue;
      }
      pending.events.push(event);
      if (event.type === 'pickup' || event.type === 'chest_open') {
        pending.collected = true;
        dependencies.add(pending);
      }
    }
    return { immediate: immediate.length === events.length ? events : immediate, dependencies: [...dependencies] };
  }

  /** 每個可見畫面只推進一次。丟幀或切回分頁時仍留時間看見落地與吸取。 */
  frame(
    state: BattleState, events: readonly BattleEvent[], dependencies: readonly PresentedDrop[], dtMs: number,
    waitForPose = false,
  ): {
    pickups: BattleState['pickups'];
    landed: ReadonlyMap<number, PresentedDrop['death']>;
    released: BattleEvent[];
    hud: BattleState;
  } {
    const frame = ++this.frameNumber;
    if (state.phase !== BattlePhase.Paused) this.clock += Math.min(34, Math.max(0, dtMs));
    for (const event of events) {
      if (event.type !== 'monster_die') continue;
      for (const pickup of deathPickups.get(event) ?? []) {
        const drop = this.pending.get(pickup.id);
        if (drop) drop.deathFrame = frame;
      }
    }

    const live = this.pending.size ? new Map(state.pickups.map(pickup => [pickup.id, pickup])) : undefined;
    const landed = new Map<number, PresentedDrop['death']>();
    const released: BattleEvent[] = [];
    for (const [id, drop] of this.pending) {
      const raw = live!.get(id);
      live!.delete(id);
      // 場上上限可能把結晶合併或替換。未入袋且已移除的地上物不應再出現。
      if (!raw && !drop.collected) {
        drop.done = true;
        this.pending.delete(id);
        continue;
      }
      if (drop.deathFrame === undefined || drop.deathFrame === frame || waitForPose && !drop.poseDrawn) continue;

      if (drop.appearedAt === undefined) {
        drop.appearedAt = this.clock;
        landed.set(id, drop.death);
      }
      if (this.clock - drop.appearedAt < LANDING_MS) {
        live!.set(id, drop.pickup);
        continue;
      }
      if (drop.collected && drop.pickup.kind !== BattlePickupKind.Chest) {
        drop.absorbedAt ??= this.clock;
        const progress = (this.clock - drop.absorbedAt) / ABSORB_MS;
        if (progress < 1) {
          live!.set(id, {
            ...drop.pickup,
            x: drop.pickup.x + (state.player.x - drop.pickup.x) * progress,
            y: drop.pickup.y + (state.player.y - drop.pickup.y) * progress,
            magnetizing: true,
          });
          continue;
        }
      }
      if (raw) live!.set(id, raw);
      drop.done = true;
      released.push(...drop.events);
      this.pending.delete(id);
    }

    const { exp, expNext, level, bankedLevels, bankedChests } = state.player;
    const { zeny, chestsOpened } = state.loot;
    const reward = { player: { exp, expNext, level, bankedLevels, bankedChests }, loot: { zeny, chestsOpened }, dependsOn: dependencies };
    if (dependencies.length || this.pendingRewards.length) {
      const last = this.pendingRewards.at(-1);
      // 暫停時仍會更新畫面，同一等待區間只保留最新的一般 HUD 樣本。
      if (dependencies.length || !last || last.dependsOn.length) this.pendingRewards.push(reward);
      else this.pendingRewards[this.pendingRewards.length - 1] = reward;
      let ready = 0;
      while (this.pendingRewards[ready]?.dependsOn.every(drop => drop.done)) ready++;
      if (ready) {
        this.rewardView = this.pendingRewards[ready - 1];
        this.pendingRewards.splice(0, ready);
      }
    } else {
      this.rewardView = reward;
    }
    return { pickups: live ? [...live.values()] : state.pickups, landed, released, hud: this.hudState(state) };
  }
}
