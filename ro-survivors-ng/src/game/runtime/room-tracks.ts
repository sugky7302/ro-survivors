import type { SkillHitContext } from '../skills/skill-execution-host';
import type { SkillHitGroup } from '../skills/skill-host-values';
import type { SkillAtomImpactHost } from '../skills/skill-atom-types';
import { activeSkillTiming, createRuntimeSkillSlot, executeActiveSkill, getActiveSkillSpec, tickSkillSlot,
  type RuntimeSkillSlot, type SkillExecutionHost } from '../skills/skill-executor';

/** 保存一招已解析的軌道配置。數量含技能原生目標與連發，裝備另由原有施放流程處理。 */
export interface RoomTrackSkill {
  readonly id: string;
  readonly level: number;
  readonly extraCount: number;
  readonly extraTargets: number;
  readonly extraBurst: number;
  readonly burst: number;
  readonly area: number;
  readonly cooldownFactor: number;
  /** 本軌出手後必須保留的共用 SP 百分比。其他軌道依自己的設定判定。 */
  readonly reservePercent?: number;
  /** 本次所有適用強化的合計附加費，不按投射物或連發次數計費。 */
  readonly extraSpCost?: number;
  /** 同列正左方技能的識別碼。只有緊鄰的前一招可啟動此技能。 */
  readonly afterHit?: string;
  readonly awakening?: 'echo' | 'rapid';
}

/** 以本局普攻槽區分場次。收起的技能保留原物件，移回時沿用詠唱與冷卻。 */
interface TrackState {
  /** 保留分數以支援不同步長，只有顯示和花費時取整。 */
  sp: number;
  /** 首次遇敵時建立，空場後舊的延遲出手與命中資格同步失效。 */
  canRelease?: () => boolean;
  readonly slots: Map<string, RuntimeSkillSlot>;
  readonly loadout: Map<RuntimeSkillSlot, RoomTrackSkill>;
  readonly next: Map<RuntimeSkillSlot, RuntimeSkillSlot>;
}

const sessions = new WeakMap<RuntimeSkillSlot, TrackState>();

export const ROOM_MAX_SP = 100;
const SP_PER_SECOND = 6;
const BASE_SP_COST = 4;

/** 所有軌道共用同一池。換房、換軌和卸下卡片都保留餘額，新場次使用新的普攻槽。 */
function session(basic: RuntimeSkillSlot): TrackState {
  let state = sessions.get(basic);
  if (!state) {
    state = { sp: ROOM_MAX_SP, slots: new Map(), loadout: new Map(), next: new Map() };
    sessions.set(basic, state);
  }
  return state;
}

/** 計算一輪有效主動技能的 SP 費用。普攻由施放器獨立處理，無須付費。 */
export function roomSkillSpCost(skill?: Pick<RoomTrackSkill, 'extraSpCost'>): number {
  const extra = skill?.extraSpCost ?? 0;
  return BASE_SP_COST + (Number.isSafeInteger(extra) && extra > 0 ? extra : 0);
}

/** 只接受開放的四個軌道設定，沒有設定時可用完整 SP。 */
export function roomReservePercent(skill?: Pick<RoomTrackSkill, 'reservePercent'>): number {
  const value = skill?.reservePercent;
  return value === 25 || value === 50 || value === 75 ? value : 0;
}

/** 以可支付的整數 SP 顯示餘額，消除 60 Hz 累加時的浮點捨入誤差。 */
function availableSp(state: TrackState): number {
  return Math.floor(state.sp + 1e-8);
}

/** HUD 讀取目前場次的共享池。尚未開始施放的角色從滿額開始。 */
export function roomSp(slots: readonly RuntimeSkillSlot[]): number {
  const basic = slots.find(slot => slot.isBasic);
  const state = basic && sessions.get(basic);
  return state ? availableSp(state) : ROOM_MAX_SP;
}

/** 只按正式戰鬥和清房移動的有效步長回復。商店訓練由獨立場次計時。 */
export function regenerateRoomSp(slots: readonly RuntimeSkillSlot[], dtMs: number): void {
  const basic = slots.find(slot => slot.isBasic);
  const state = basic && sessions.get(basic);
  if (state) state.sp = Math.min(ROOM_MAX_SP, state.sp + SP_PER_SECOND * dtMs / 1000);
}

/** 只檢查這次出手所屬的軌道。其他軌道的保留量不會鎖住共享池。 */
function canSpend(state: TrackState, skill?: RoomTrackSkill): boolean {
  return availableSp(state) - roomSkillSpCost(skill) >= ROOM_MAX_SP * roomReservePercent(skill) / 100;
}

/** 只在成功出手後扣一次，額外投射、連發、回響均屬於原出手。 */
function spend(state: TrackState, skill?: RoomTrackSkill): void {
  state.sp = Math.max(0, state.sp - roomSkillSpCost(skill));
}

/** 借出本次軌道配置供商店複製技能，保留計時與命中鏈的所有權給原本的戰鬥。 */
export function roomTrackLoadout(slots: readonly RuntimeSkillSlot[]): ReadonlyMap<RuntimeSkillSlot, RoomTrackSkill> | undefined {
  const basic = slots.find(slot => slot.isBasic);
  return basic && sessions.get(basic)?.loadout;
}

/** 以軌道順序替換房間試玩的主動技能。保留開局能力，每招最多保留一份計時狀態。 */
export function setRoomTracks(
  this: { skills: RuntimeSkillSlot[]; config: { roomTrial?: true } }, skills: readonly RoomTrackSkill[],
): void {
  const basic = this.skills.find(slot => slot.isBasic);
  if (!this.config.roomTrial || !basic) return;
  const state = session(basic);
  const initial = this.skills.filter(slot => !state.loadout.has(slot));
  const active = [...initial];
  state.loadout.clear();
  state.next.clear();
  for (const skill of skills) {
    const spec = getActiveSkillSpec(skill.id);
    if (!spec || spec.tags.includes('basic') || active.some(slot => slot.id === skill.id)) continue;
    let slot = state.slots.get(skill.id);
    if (!slot) {
      slot = createRuntimeSkillSlot(skill.id, false);
      slot.readyOnLearn = true;
      if (skill.afterHit) slot.cooldownMs = 0;
      state.slots.set(skill.id, slot);
    }
    slot.level = skill.level;
    slot.mods = {
      ...slot.mods,
      count: skill.extraCount,
      targets: skill.extraTargets,
      area: skill.area,
      effect: spec.isBolt || skill.id === 'soul_strike' ? skill.extraBurst : 0,
    };
    const previous = active.at(-1);
    // 只將已處理的前一格接到新格。重複技能已排除，無法回到較早的節點。
    const linked = previous && state.loadout.has(previous) && previous.id === skill.afterHit;
    if (linked) state.next.set(previous, slot);
    active.push(slot);
    state.loadout.set(slot, linked ? skill : { ...skill, afterHit: undefined });
  }
  this.skills.splice(0, this.skills.length, ...active);
}

const REPEAT_GAP_MS = 100;

/**
 * 預覽本輪完整的軌道冷卻。固定動作不受加速，連發與回響會延長最短間隔。
 * 二連矢沒有獨立冷卻時，倍率改用於下一次詠唱。
 */
export function roomTrackTiming(skill: RoomTrackSkill, timing: { actionMs: number; cooldownMs: number; castMs: number }) {
  const { actionMs, cooldownMs, castMs } = timing;
  const spec = getActiveSkillSpec(skill.id)!;
  const gap = skill.id === 'soul_strike' ? (spec.burstGap ?? .15) * 1000 : REPEAT_GAP_MS;
  // 原生元素箭對其他目標的起手可能延後 200 ms。
  const volley = (skill.burst - 1) * gap + (spec.isBolt ? 200 : 0);
  const echoDelay = skill.awakening === 'echo' ? volley + 300 : 0;
  return {
    echoDelay,
    intervalMs: Math.max(250, volley + echoDelay + 100, actionMs + Math.round(cooldownMs * skill.cooldownFactor)),
    castMs: skill.id === 'double_strafe' && !cooldownMs ? Math.round(castMs * skill.cooldownFactor) : castMs,
  };
}

/** 只在第一發成功出手時套用冷卻代價，不縮減固定動作，也不讓兩輪連發重疊。 */
function applyTrackCast(
  slot: RuntimeSkillSlot, skill: RoomTrackSkill, host: SkillExecutionHost, canRelease: () => boolean, cast = slot,
): void {
  const clock = slot.phases;
  const action = clock?.actionMs ?? 0;
  const cooldown = Math.max(0, slot.maxCooldownMs - action);
  const spec = getActiveSkillSpec(skill.id)!;
  const timing = roomTrackTiming(skill, { actionMs: action, cooldownMs: cooldown, castMs: clock?.castMs ?? 0 });
  if (clock && skill.id === 'double_strafe' && !cooldown) {
    clock.castMs = slot.castingTotalMs = timing.castMs;
  }
  slot.cooldownMs = slot.maxCooldownMs = timing.intervalMs;
  if (clock) clock.cooldownMs = slot.cooldownMs - action;
  // 元素箭與聖靈由原生施放器自行排入連發。其他傷害技只補出手，不再進入冷卻或抽取回音。
  const repeats = spec.isBolt || skill.id === 'soul_strike' ? 0 : skill.extraBurst;
  if (!repeats && !timing.echoDelay) return;
  const frozen = { ...cast, mods: { ...cast.mods } };
  const hitContext = { ...host.skillHitContext, copy: true, extraEcho: true, suppressEquipmentProcs: true } as const;
  const source: SkillExecutionHost = {
    ...host, skillHitContext: hitContext, consumeSelfHp: undefined,
    dealDirectDamage: hit => host.dealDirectDamage({ ...hit, hitContext: { ...hit.hitContext, ...hitContext } }),
    spawnProjectile: shot => host.spawnProjectile({ ...shot, hitContext: { ...shot.hitContext, ...hitContext } }),
    spawnZone: zone => host.spawnZone({ ...zone, hitContext: { ...zone.hitContext, ...hitContext } }),
  };
  /** 延遲出手當下仍須有敵人，前一波沒放完的連發不能留給下一波。 */
  function repeat(repeatHost = source): void {
    if (canRelease()) executeActiveSkill(frozen, repeatHost);
  }
  for (let i = 1; i <= repeats; ++i) host.scheduleAction(i * REPEAT_GAP_MS, repeat);
  if (timing.echoDelay) {
    // 覺醒回響在連發結束後另起一對箭，不能沿用已結束的群組與時間。
    const echo: SkillExecutionHost = skill.id === 'double_strafe' ? {
      ...source,
      doubleStrafeSeries: pair => ({ ...pair, endsAtMs: pair.endsAtMs + timing.echoDelay }),
    } : source;
    host.scheduleAction(timing.echoDelay, () => repeat(echo));
  }
}

const linkToken = Symbol('roomHit');

/** 一輪只有一條向右的路徑。所有投射物、連發及區域傷害共用同一段的一次性資格。 */
interface HitLink {
  readonly state: TrackState;
  readonly from: string;
  readonly slot: RuntimeSkillSlot;
  readonly skill: RoomTrackSkill;
  readonly mods: RuntimeSkillSlot['mods'];
  readonly canRelease: () => boolean;
  readonly next?: HitLink;
  used: boolean;
}

/** 把本輪資格附加在命中上下文，不寫入普通戰鬥或持久存檔。 */
type LinkedHit = SkillHitContext & { [linkToken]: HitLink };

/** 起手時凍結後續格與強化。冷卻仍讀取當前的同一個技能槽。 */
function captureLink(state: TrackState, source: RuntimeSkillSlot): HitLink | undefined {
  const slot = state.next.get(source);
  if (!slot || !state.canRelease) return;
  return {
    state, canRelease: state.canRelease,
    from: source.id, slot, skill: state.loadout.get(slot)!, mods: slot.mods, used: false,
    next: captureLink(state, slot),
  };
}

/** 每輪二連矢的連發共用浮字群組。各目標仍由呈現端依命中編號分開累計。 */
function trackCastHost(host: SkillExecutionHost, skill: RoomTrackSkill, link?: HitLink): SkillExecutionHost {
  const source = linkedHost(host, link);
  if (skill.id !== 'double_strafe' || !skill.extraBurst) return source;
  // 延遲出手沿用起手時的模擬時鐘，群組須涵蓋最後一次出手的飛行時間。
  const duration = skill.extraBurst * REPEAT_GAP_MS;
  let volley: SkillHitGroup | undefined;
  return {
    ...source,
    doubleStrafeSeries: pair => volley ??= { ...pair, endsAtMs: pair.endsAtMs + duration },
  };
}

/** 原生技能可能直接命中、產生延遲原子或建立場上物件，三條路徑都須帶回起手紀錄。 */
function linkedHost(host: SkillExecutionHost, link?: HitLink): SkillExecutionHost {
  if (!link) return host;
  /** 保留裝備與天賦原有的觸發限制。 */
  function mark(hitContext?: SkillHitContext): LinkedHit {
    return { ...hitContext, [linkToken]: link! };
  }
  const atoms = host.skillAtoms;
  const wrapped: SkillAtomImpactHost | undefined = atoms && {
    ...atoms,
    dealDirectDamage: hit => host.dealDirectDamage({ ...hit, hitContext: mark() }),
    spawnProjectile: shot => atoms.spawnProjectile({ ...shot, hitContext: mark(shot.hitContext) }),
    damageArea: (source, x, y, radius, options) =>
      atoms.damageArea({ ...source, hitContext: mark(source.hitContext) }, x, y, radius, options),
    schedule: (delay, task) => {
      if ('source' in task) {
        const source = { ...task.source, hitContext: mark(task.source.hitContext) };
        atoms.schedule(delay, { ...task, source });
      } else if (task.kind === 'projectile') {
        const shot = task.projectile;
        atoms.schedule(delay, { ...task, projectile: { ...shot, hitContext: mark(shot.hitContext) } });
      } else atoms.schedule(delay, task);
    },
  };
  return {
    ...host, skillAtoms: wrapped,
    dealDirectDamage: hit => host.dealDirectDamage({ ...hit, hitContext: mark(hit.hitContext) }),
    spawnProjectile: shot => host.spawnProjectile({ ...shot, hitContext: mark(shot.hitContext) }),
    spawnZone: zone => host.spawnZone({ ...zone, hitContext: mark(zone.hitContext) }),
  };
}

/** 僅在實際扣血後認領下一招。冷卻中不補放，先消耗資格再排入下一步，避免重入傷害結算。 */
export function triggerRoomTrackHit(
  id: string, context: SkillHitContext, readHost: () => SkillExecutionHost | undefined,
): void {
  const link = (context as Partial<LinkedHit>)[linkToken];
  if (!link || link.used || link.from !== id || context.triggerOrigin || link.slot.cooldownMs > 0 || !link.canRelease()) return;
  const host = readHost();
  if (!host || !canSpend(link.state, link.skill)) return;
  link.used = true;
  host.scheduleAction(0, () => {
    if (!link.canRelease()) return;
    const { slot, skill } = link;
    const current = readHost();
    // 前導技能與同一步的其他技能可能已花掉 SP，延遲出手前再檢查一次。
    if (!current || slot.cooldownMs > 0 || !canSpend(link.state, skill)) return;
    const source = trackCastHost(current, skill, link.next);
    const frozen = { ...slot, level: skill.level, mods: link.mods };
    if (!executeActiveSkill(frozen, source)) return;
    spend(link.state, skill);
    const timing = activeSkillTiming(frozen, current)!;
    slot.casts++;
    slot.readyOnLearn = false;
    slot.retrying = false;
    slot.castingMs = 0;
    slot.groundCast = undefined;
    slot.phases = current.expeditionAgi === undefined ? undefined : { id: slot.id, ...timing };
    slot.castingTotalMs = timing.castMs;
    slot.maxCooldownMs = timing.actionMs + timing.cooldownMs;
    applyTrackCast(slot, skill, source, link.canRelease, frozen);
  });
}

/** 空場時丟棄尚未施放的進度，保留上次成功出手的固定動作與獨立冷卻。 */
function interruptCast(slot: RuntimeSkillSlot): void {
  if (slot.phases) {
    slot.phases.castMs = slot.castingTotalMs;
    slot.phases.retryMs = 0;
  }
  if (slot.retrying) slot.cooldownMs = 0;
  slot.retrying = false;
  slot.castingMs = 0;
  slot.groundCast = undefined;
  slot.echoes = undefined;
  slot.echoGroundCast = undefined;
  slot.echoDelayMs = 0;
}

/** 撤銷本波次尚未出手的詠唱與連接。備用欄保留的技能也不能帶著詠唱進下一波。 */
export function interruptRoomCasts(slots: readonly RuntimeSkillSlot[]): void {
  const basic = slots.find(slot => slot.isBasic);
  const state = basic && sessions.get(basic);
  if (state) {
    state.canRelease = undefined;
    for (const slot of state.slots.values()) {
      if (!state.loadout.has(slot)) interruptCast(slot);
    }
  }
  for (const slot of slots) interruptCast(slot);
}

/** 空場等待不啟動普攻，也不把新學技能的暫存初值當作已出手的冷卻。 */
function waitForEnemy(slot: RuntimeSkillSlot, dtMs: number, host: SkillExecutionHost): void {
  if (slot.isBasic) {
    slot.cooldownMs = Math.max(0, slot.cooldownMs - dtMs);
    if (slot.phases) slot.phases.actionMs = slot.cooldownMs;
  } else if (slot.phases || host.expeditionAgi === undefined) {
    tickSkillSlot(slot, dtMs, host, 'silenced');
  } else if (slot.readyOnLearn) {
    slot.cooldownMs = 0;
  } else {
    slot.cooldownMs = Math.max(0, slot.cooldownMs - dtMs);
  }
}

/** 逐槽重新檢查敵人，避免前一招擊殺最後一隻後，後續增益或瞬發技仍空放。 */
export function tickRoomTracks(
  slots: readonly RuntimeSkillSlot[], dtMs: number, host: SkillExecutionHost, mode: 'normal' | 'silenced',
  hasEnemy: () => boolean,
): void {
  const basic = slots.find(slot => slot.isBasic);
  const state = basic && session(basic);
  if (state && !state.canRelease && hasEnemy()) {
    /** 以閉包身分排除已結束的波次，避免舊的延遲攻擊誤認下一波為原目標。 */
    const allowed = (): boolean => state.canRelease === allowed && hasEnemy();
    state.canRelease = allowed;
  }
  for (const slot of slots) {
    if (!hasEnemy()) {
      waitForEnemy(slot, dtMs, host);
      continue;
    }
    const config = state?.loadout.get(slot);
    if (config?.afterHit) {
      // 借用沉默時的計時規則，讓後續技能只走冷卻，永遠不自行詠唱出手。
      tickSkillSlot(slot, dtMs, host, 'silenced');
      continue;
    }
    if (!slot.isBasic && state && !canSpend(state, config)) {
      // 詠唱中另一軌可能先出手。餘額不足時撤銷未完成的詠唱，不預扣或借用 SP。
      if (slot.castingMs > 0) interruptCast(slot);
      waitForEnemy(slot, dtMs, host);
      continue;
    }
    const before = slot.casts;
    // 即學即放的第一步會略過建槽的暫存冷卻。此時也必須記住命中連接與後續費用。
    const source = state && config && (slot.readyOnLearn || slot.cooldownMs <= dtMs) && slot.castingMs <= dtMs
      ? trackCastHost(host, config, captureLink(state, slot)) : host;
    tickSkillSlot(slot, dtMs, source, mode);
    if (!slot.isBasic && state && slot.casts !== before) {
      spend(state, config);
      if (config && state.canRelease) applyTrackCast(slot, config, source, state.canRelease);
    }
  }
}
