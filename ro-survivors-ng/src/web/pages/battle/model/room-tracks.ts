import { signal } from '@angular/core';
import type { RoomTrackSkill } from '@game';
import { ACTIVE_SKILL_SPECS, getSkill, skillBurstCount, skillPrimaryCount, SkillType } from '@game/skills';

const boosts = ['spread', 'burst', 'giant', 'quick', 'onHit'] as const;

/** 只列入戰鬥施放器能處理的強化。 */
export type RoomBoost = typeof boosts[number];

/** 讓選牌、商店及軌道共用同一張強化圖。只接受已定義的強化識別碼。 */
export function roomBoostIcon(id: string): string | null {
  const boost = boosts.find(candidate => candidate === id);
  return boost ? `icons/room-boost/${boost}.svg` : null;
}

/** 在整趟遠征中以唯一序號追蹤卡片。技能升級和強化升階共用等級欄。 */
export type RoomCard = { uid: number; level: number; name: string; icon?: string } & (
  { kind: 'skill'; id: string; awakening?: 'rapid' | 'echo' } | { kind: 'boost'; id: RoomBoost }
);

/** 卡片依左右順序計算連接與強化。中間可留空格，最後一列永遠是備用欄。 */
export interface RoomTrack {
  capacity: number;
  cards: RoomCard[];
  /** 逐張記錄零基欄位。靠左連續排列時可省略。 */
  columns?: readonly number[];
  /** 本軌技能每次出手後須剩下的共享 SP 百分比。移動卡片不轉移保留設定。 */
  reservePercent?: number;
}

/** 依照實際格位展開卡片，空格只影響擺放，不改變強化的尋找順序。 */
export function trackCells(row: RoomTrack): (RoomCard | undefined)[] {
  const cells = Array<RoomCard | undefined>(row.capacity).fill(undefined);
  row.cards.forEach((card, i) => { cells[row.columns?.[i] ?? i] = card; });
  return cells;
}

/** 同步可見格位與施放順序，不修改原軌道或卡片。 */
function withCells(row: RoomTrack, cells: readonly (RoomCard | undefined)[]): RoomTrack {
  const cards: RoomCard[] = [];
  const columns: number[] = [];
  cells.forEach((card, index) => {
    if (!card) return;
    cards.push(card);
    columns.push(index);
  });
  return { ...row, cards, columns };
}

/** 優先填補空位。自動裝配強化時插在目標前，盡量保留玩家排定的技能位置。 */
function addCard(row: RoomTrack, card: RoomCard, before?: RoomCard): void {
  const cells = trackCells(row);
  if (before) {
    const index = cells.indexOf(before);
    cells.splice(index, 0, card);
    const left = cells.lastIndexOf(undefined, index);
    cells.splice(left >= 0 ? left : cells.indexOf(undefined), 1);
  } else {
    cells[cells.indexOf(undefined)] = card;
  }
  Object.assign(row, withCells(row, cells));
}

/** 每次領獎只提交一項。名稱與說明均使用語系鍵，參數不含待翻譯文字。 */
export interface RoomTrackOffer {
  kind: 'skill' | 'boost' | 'expand' | 'awaken';
  id: string;
  name: string;
  description: string;
  params: Record<string, number>;
  level?: number;
  icon?: string;
  awakening?: 'rapid' | 'echo';
}

const prefix = 'skill.roomTracks.';
const spread = [1, 2, 4, 7, 10];
const burst = [1, 2, 3, 5, 8];
const giant = [30, 50, 80, 120, 160];
const quick = [20, 30, 40, 50, 60];

/** 供施放與提示共用單張強化的原始加成。範圍與冷卻單位是百分點，尚未合併或套用上限。 */
export function roomBoostEffect(card: RoomCard & { kind: 'boost' }) {
  const tier = card.level - 1;
  switch (card.id) {
    case 'spread': return { sp: 1, bonus: spread[tier], cooldown: 10 };
    case 'burst': return { sp: 1, bonus: burst[tier], cooldown: 15 };
    case 'giant': return { sp: 1, bonus: giant[tier], cooldown: 10 };
    case 'quick': return { sp: 0, bonus: 0, cooldown: -quick[tier] };
    case 'onHit': return { sp: 0, bonus: 0, cooldown: -tier * 10 };
  }
}

const appliesTo = prefix + 'appliesTo.';
const boostTags: Readonly<Record<RoomBoost, readonly string[]>> = {
  spread: [appliesTo + 'spread'],
  burst: [appliesTo + 'burst', appliesTo + 'exceptCounter'],
  giant: [appliesTo + 'giant'],
  quick: [appliesTo + 'quick'],
  onHit: [appliesTo + 'onHit', appliesTo + 'exceptCounter'],
};

/** 選卡、商品與軌道共用適用類型。階級只影響效果，命中連接須同時標明左右技能的條件。 */
export function roomBoostTags(id: string): readonly string[] | undefined {
  const boost = boosts.find(candidate => candidate === id);
  return boost && boostTags[boost];
}

/** 只允許有對應數值或可安全重播的技能接受強化。 */
export function acceptsBoost(id: string, boost: RoomBoost): boolean {
  const spec = ACTIVE_SKILL_SPECS[id];
  if (!spec) return false;
  switch (boost) {
    case 'spread': return [SkillType.Single, SkillType.Multi, SkillType.Projectile].some(type => type === spec.type)
      && (spec.aspects.includes('count') || spec.aspects.includes('targets'));
    case 'giant': return spec.aspects.includes('area');
    case 'burst': return spec.dmgBase > 0 && id !== 'counter_kick';
    case 'quick': return true;
    case 'onHit': return id !== 'counter_kick';
  }
}

/** 僅以能直接扣血的技能當作串聯起點，避免治療與增益鎖住後續技能。 */
function canLead(id: string): boolean {
  return ACTIVE_SKILL_SPECS[id]?.dmgBase > 0 && id !== 'counter_kick';
}

/** 找出連接卡左側最近的攻擊技能。不能跳過中間的非攻擊技能。 */
export function linkSource(row: RoomTrack, index: number): string | undefined {
  const left = row.cards.slice(0, index).reverse().find(card => card.kind === 'skill');
  return left && canLead(left.id) ? left.id : undefined;
}

/** 計算卡片作用目標。遇到第一張技能就停止，不跳過不相容的技能。 */
export function targetCard(row: RoomTrack, index: number): RoomCard | undefined {
  return row.cards.slice(index).find(card => card.kind === 'skill');
}

/** 將同組強化合併成一次出手的設定。多重投射依原技能增加方向或可鎖定的敵人。 */
export function resolveTrackSkill(
  skill: RoomCard & { kind: 'skill' }, cards: readonly RoomCard[],
  { source, reservePercent = 0 }: { source?: string; reservePercent?: number } = {},
): RoomTrackSkill {
  const spec = ACTIVE_SKILL_SPECS[skill.id];
  const baseCount = skillPrimaryCount(spec);
  const baseBurst = skillBurstCount(spec, spec.isBolt ? Math.floor((skill.level - 1) / 2) : 0);
  let directions = baseCount;
  // 原生元素箭每兩級多一發。房間制每級加一發，只補足差額以免重複計算。
  let shots = spec.isBolt ? skillBurstCount(spec, skill.level - 1) : baseBurst;
  let area = 0;
  let cost = 0;
  let extraSpCost = 0;
  let afterHit: string | undefined;
  for (const card of cards) {
    if (card.kind !== 'boost' || !acceptsBoost(skill.id, card.id)) continue;
    if (card.id === 'onHit' && !source) continue;
    const { bonus, cooldown, sp } = roomBoostEffect(card);
    extraSpCost += sp;
    cost += cooldown;
    switch (card.id) {
      case 'spread': directions += bonus; break;
      case 'burst': shots += bonus; break;
      case 'giant': area += bonus; break;
      case 'onHit': afterHit = source; break;
    }
  }
  const extra = Math.max(0, Math.min(30, directions) - baseCount);
  const targets = !spec.aspects.includes('count');
  const rapid = skill.awakening === 'rapid';
  return {
    id: skill.id, level: skill.level, awakening: skill.awakening, afterHit, extraSpCost, reservePercent,
    extraCount: targets ? 0 : extra, extraTargets: targets ? extra : 0,
    extraBurst: Math.max(0, Math.min(20, shots) - baseBurst), burst: Math.min(20, shots),
    area: Math.min(200, area) / 100, cooldownFactor: Math.max(.2, 1 + cost / 100) * (rapid ? .55 : 1),
  };
}

/** 將卡片與指定格交換。空格也保留位置，其他卡片與原設定不受預覽影響。 */
export function previewMove(
  rows: readonly RoomTrack[], uid: number, row: number, index: number,
): RoomTrack[] | undefined {
  const source = rows.findIndex(track => track.cards.some(card => card.uid === uid));
  if (source < 0 || !rows[row] || !Number.isInteger(index) || index < 0 || index >= rows[row].capacity) return;
  const next = [...rows];
  const from = trackCells(rows[source]);
  const to = source === row ? from : trackCells(rows[row]);
  const origin = from.findIndex(card => card?.uid === uid);
  [from[origin], to[index]] = [to[index], from[origin]];
  next[source] = withCells(rows[source], from);
  if (row !== source) next[row] = withCells(rows[row], to);
  return next;
}

/** 同一遠征跨關共用一份軌道。新遠征須另建實例，切換畫面不清空卡片。 */
export class RoomTracks {
  readonly rows = signal<RoomTrack[]>([
    { capacity: 3, cards: [] }, { capacity: 3, cards: [] }, { capacity: 4, cards: [] },
  ]);
  private readonly pool: string[];
  private readonly designated: string[];
  private serial = 0;

  /** 依職業套用放逐與指定。合成權限在操作當下重新讀取，未提供時禁止合成。 */
  constructor(pool: readonly string[], loadout: { designated: readonly string[]; banished: readonly string[] },
    readonly canFuse: () => boolean = () => false) {
    this.pool = [...new Set(pool)].filter(id => !!getSkill(id) && !!ACTIVE_SKILL_SPECS[id]
      && !ACTIVE_SKILL_SPECS[id].tags.includes('basic') && !loadout.banished.includes(id));
    this.designated = loadout.designated.filter(id => this.pool.includes(id));
  }

  /** 讀取從零起算的軌道設定。備用欄和不存在的軌道不保留 SP。 */
  reserve(row: number): number {
    const rows = this.rows();
    return row < rows.length - 1 ? rows[row]?.reservePercent ?? 0 : 0;
  }

  /** 只允許已開啟的主動軌道變更保留量。回傳 true 時，宿主須同步目前戰鬥設定。 */
  setReserve(row: number, percent: number): boolean {
    const rows = this.rows();
    if (!Number.isInteger(row) || row < 0 || row >= rows.length - 1 ||
        ![0, 25, 50, 75].includes(percent) || this.reserve(row) === percent) return false;
    this.rows.set(rows.map((track, index) => index === row ? { ...track, reservePercent: percent } : track));
    return true;
  }

  /** 依軌道與格子順序輸出戰鬥設定。備用欄與列尾的強化不生效。 */
  active(): RoomTrackSkill[] {
    const skills: RoomTrackSkill[] = [];
    for (const row of this.rows().slice(0, -1)) {
      let start = 0;
      row.cards.forEach((card, i) => {
        if (card.kind !== 'skill') return;
        skills.push(resolveTrackSkill(card, row.cards.slice(start, i), {
          source: linkSource(row, i), reservePercent: row.reservePercent,
        }));
        start = i + 1;
      });
    }
    return skills;
  }

  /** 每個房間只抽一次。即使略過獎勵，該房已展示的指定技能仍視為用過。 */
  offers(kind: RoomTrackOffer['kind'], options: { market?: boolean } = {}): RoomTrackOffer[] {
    const cards = this.rows().flatMap(row => row.cards);
    const learned = cards.filter(card => card.kind === 'skill');
    if (kind === 'awaken') {
      return learned.filter(card => card.level === 5 && !card.awakening).flatMap(card =>
        (['echo', 'rapid'] as const).map(awakening => ({
          kind, id: card.id, name: card.name, icon: card.icon, description: prefix + awakening, params: {}, awakening,
        })));
    }
    if (kind === 'expand') {
      const lanes = this.rows().slice(0, -1);
      const options: RoomTrackOffer[] = [];
      lanes.forEach(({ capacity }, i) => {
        if (capacity < 6) options.push({ kind, id: String(i), name: prefix + 'expand',
          icon: `icons/room-tracks/extend-${i + 1}.svg`, description: prefix + 'extendHint',
          params: { row: i + 1, before: capacity, slots: capacity + 1 } });
      });
      if (lanes.length < 3) options.push({ kind, id: 'new', name: prefix + 'new',
        icon: 'icons/room-tracks/new.svg', description: prefix + 'newHint',
        params: { row: 3, before: 0, slots: 2 } });
      return options;
    }
    if (kind === 'boost') {
      const candidates = draw(boosts.filter(boost => boost !== 'onHit' &&
        this.pool.some(id => acceptsBoost(id, boost))));
      if (learned.length >= 2 && learned.some(card => canLead(card.id))) candidates.unshift('onHit');
      return candidates.slice(0, 3).map(id => ({
        kind, id, name: prefix + id, description: prefix + id + 'Info', params: {},
      }));
    }
    const available = this.pool.filter(id => !learned.some(card => card.id === id && card.level === 5));
    while (!options.market && this.designated.length && !available.includes(this.designated[0])) this.designated.shift();
    const pinned = options.market ? undefined : this.designated.shift();
    const priority = pinned ? [pinned] : [];
    const upgrades = learned.filter(card => card.level < 5).map(card => card.id);
    if (!options.market && upgrades.length && !upgrades.includes(pinned ?? '')) priority.push(draw(upgrades)[0]);
    // 前兩間保留一招新的攻擊技，避免只抽到增益與重複技能而無法試用連接卡。
    if (!options.market && learned.length < 2) {
      const attacks = available.filter(id => canLead(id) && !priority.includes(id) && !learned.some(card => card.id === id));
      if (attacks.length) priority.push(draw(attacks)[0]);
    }
    return [...priority, ...draw(available.filter(id => !priority.includes(id)))].slice(0, 3).map(id => {
      const def = getSkill(id)!;
      const level = (learned.find(card => card.id === id)?.level ?? 0) + 1;
      return { kind, id, name: def.name, icon: def.icon, description: prefix + (level > 1 ? 'upgrade' : 'learn'),
        params: { level } };
    });
  }

  /** 重新驗證容量與等級再領取。失敗時保留原配置，允許先整理再領。 */
  take(offer: RoomTrackOffer): boolean {
    const rows = this.rows().map(row => ({ ...row, cards: [...row.cards] }));
    const { id, kind } = offer;
    if (kind === 'expand') {
      if (id === 'new' && rows.length < 4) rows.splice(-1, 0, { capacity: 2, cards: [] });
      else if (rows[+id]?.capacity < 6 && +id < rows.length - 1) rows[+id].capacity++;
      else return false;
    } else if (kind === 'boost' && boosts.some(boost => boost === id)) {
      const boost = id as RoomBoost;
      const level = Number.isInteger(offer.level) ? Math.max(1, Math.min(5, offer.level!)) : 1;
      const free = rows.filter(row => row.cards.length < row.capacity);
      if (!free.length) return false;
      // 一般強化自動放在第一張相容技能之前。連接卡必須在同一列兩招之間。
      let row = free[0];
      let target = row.cards.length;
      for (const track of free) {
        const index = track.cards.findIndex((card, i) => card.kind === 'skill' && acceptsBoost(card.id, boost)
          && (boost !== 'onHit' || !!linkSource(track, i)));
        if (index < 0) continue;
        row = track;
        target = index;
        break;
      }
      addCard(row, { uid: ++this.serial, kind, id: boost, name: prefix + id, level }, row.cards[target]);
    } else if (this.pool.includes(id) && (kind === 'skill' || kind === 'awaken')) {
      const owner = rows.find(row => row.cards.some(card => card.kind === 'skill' && card.id === id));
      const row = owner ?? rows.find(track => track.cards.length < track.capacity);
      if (!row) return false;
      const index = row.cards.findIndex(card => card.kind === 'skill' && card.id === id);
      const card = row.cards[index];
      if (kind === 'awaken') {
        if (card?.kind !== 'skill' || card.level !== 5 || card.awakening || !offer.awakening) return false;
        row.cards[index] = { ...card, awakening: offer.awakening };
      } else if (!card) {
        const def = getSkill(id)!;
        addCard(row, { uid: ++this.serial, kind, id, level: 1, name: def.name, icon: def.icon });
      } else if (card.level < 5) row.cards[index] = { ...card, level: card.level + 1 };
      else return false;
    } else return false;
    this.rows.set(rows);
    return true;
  }

  /** 放手或點選目的格後才套用預覽，保留玩家選定的空格位置。 */
  move(uid: number, row: number, index: number): boolean {
    const next = previewMove(this.rows(), uid, row, index);
    if (!next) return false;
    this.rows.set(next);
    return true;
  }

  /** 只有在商品房才能合成三張不同且同名同階的強化卡，成品沿用第一張的位置。 */
  fuse(ids: readonly number[]): boolean {
    if (!this.canFuse()) return false;
    const all = this.rows().flatMap(row => row.cards);
    const cards = ids.map(id => all.find(card => card.uid === id));
    const first = cards[0];
    if (ids.length !== 3 || new Set(ids).size !== 3 || !first || first.level >= 5 ||
      !cards.every(card => card?.kind === 'boost' && card.id === first.id && card.level === first.level)) return false;
    this.rows.update(rows => rows.map(row => withCells(row, trackCells(row).map(card => {
      if (card === first) return { ...first, level: first.level + 1 };
      return card && ids.includes(card.uid) ? undefined : card;
    }))));
    return true;
  }

  /** 確認丟棄後只移除選中的一張。 */
  discard(uid: number): void {
    this.rows.update(rows => rows.map(row => withCells(row, trackCells(row).map(card => card?.uid === uid ? undefined : card))));
  }
}

/** 不放回抽出至多三項，保留候選目錄順序供下一房使用。 */
function draw<T>(options: readonly T[]): T[] {
  const pool = [...options];
  const result: T[] = [];
  while (pool.length && result.length < 3) result.push(...pool.splice(Math.floor(Math.random() * pool.length), 1));
  return result;
}
