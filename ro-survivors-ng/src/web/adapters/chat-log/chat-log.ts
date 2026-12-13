import { Injectable, computed, inject, signal } from '@angular/core';
import type { TranslationArgs } from '@web/adapters/locale';
import { LOCAL_STORAGE_PORT } from '@web/adapters/storage';

export const ChatChannel = { All: 'all', System: 'system', Battle: 'battle', General: 'general' } as const;
/** 一般與系統即時更新，戰鬥批次更新。全部是檢視而非額外儲存。 */
export type ChatChannel = (typeof ChatChannel)[keyof typeof ChatChannel];
/** 限定實際可保存訊息的頻道。 */
type RecordChannel = Exclude<ChatChannel, 'all'>;
export const CHAT_CHANNELS = Object.values(ChatChannel);
export const COMBAT_CATEGORIES = ['dealt', 'received', 'avoid', 'kill', 'heal', 'drain'] as const;
/** 可獨立篩選的戰鬥訊息。 */
export type CombatCategory = (typeof COMBAT_CATEGORIES)[number];

/** 訊息以序號排序，並在顯示時翻成目前語系。 */
export interface ChatMessage {
  readonly id: number;
  readonly channel: RecordChannel;
  readonly key?: string;
  readonly args?: TranslationArgs;
  readonly text?: string;
  readonly category?: CombatCategory;
}

/** 使用者介面偏好。null 表示依目前視窗寬度預設收合狀態。 */
interface ChatPreferences {
  readonly collapsed: boolean | null;
  readonly height: 0 | 1 | 2;
  readonly channel: ChatChannel;
  readonly hidden: readonly CombatCategory[];
  /** 拖曳調整後的檢視區高度（px）；null 表示用三段高度的預設值。 */
  readonly heightPx: number | null;
  /** 拖曳調整後的寬度（px）；null 表示用預設寬度。 */
  readonly widthPx: number | null;
}

/** 三段高度（檢視區 px，不含標題列與輸入框）：小／中／大。中段約 10 行。 */
export const CHAT_HEIGHT_STEPS = [120, 190, 280] as const;
/** 預設寬度（原作 `--chat-w: 380px`）。 */
export const CHAT_DEFAULT_WIDTH = 380;
/** 拖曳時的高度與寬度範圍。 */
export const CHAT_MIN_HEIGHT = 96;
export const CHAT_MAX_HEIGHT = 420;
export const CHAT_MIN_WIDTH = 300;
export const CHAT_MAX_WIDTH = 560;

/** 尚未送到畫面的聚合傷害。 */
interface PendingCombat {
  readonly category: CombatCategory;
  readonly key: string;
  readonly args: TranslationArgs;
  amount: number;
  count: number;
}

const KEY = 'ro-survivors:chat-log.v1';
const LIMIT = 200;
const BATCH_MS = 100;
const RECORD_CHANNELS = [ChatChannel.System, ChatChannel.Battle, ChatChannel.General] as const;
const DEFAULT_PREFS: ChatPreferences = { collapsed: null, height: 1, hidden: [], channel: ChatChannel.All, heightPx: null, widthPx: null };

/** 把存檔的像素尺寸夾回允許範圍（含小數與非數值）。 */
function clampSize(value: unknown, min: number, max: number): number | null {
  if (typeof value !== 'number' || !Number.isFinite(value)) return null;
  return Math.round(Math.min(max, Math.max(min, value)));
}

/** 只還原介面設定。文字與輸入歷史都留在目前程序。 */
function parsePreferences(value: string | null): ChatPreferences {
  try {
    const saved = JSON.parse(value ?? '{}');
    return {
      collapsed: typeof saved?.collapsed === 'boolean' ? saved.collapsed : null,
      height: saved?.height === 0 || saved?.height === 1 || saved?.height === 2 ? saved.height : DEFAULT_PREFS.height,
      channel: CHAT_CHANNELS.find(channel => channel === saved?.channel) ?? ChatChannel.All,
      hidden: COMBAT_CATEGORIES.filter(kind => Array.isArray(saved?.hidden) && saved.hidden.includes(kind)),
      heightPx: clampSize(saved?.heightPx, CHAT_MIN_HEIGHT, CHAT_MAX_HEIGHT),
      widthPx: clampSize(saved?.widthPx, CHAT_MIN_WIDTH, CHAT_MAX_WIDTH),
    };
  } catch { return DEFAULT_PREFS; }
}

/** 廣場與戰鬥共用的本機訊息緩衝。戰鬥每 100 ms 最多發布一次。 */
@Injectable({ providedIn: 'root' })
export class ChatLog {
  private readonly storage = inject(LOCAL_STORAGE_PORT);
  private readonly lines = signal<Record<RecordChannel, readonly ChatMessage[]>>({ system: [], battle: [], general: [] });
  private readonly sequence = signal(0);
  private readonly unreadSince = signal<Record<RecordChannel, number>>({ system: 0, battle: 0, general: 0 });
  private readonly announced = new Set<string>();
  private readonly pending = new Map<string, PendingCombat>();
  private readonly setting = signal(parsePreferences(this.storage.read(KEY)));
  private lastFlush = -Infinity;
  private mobileCollapsed = false;
  readonly selected = signal<ChatChannel>(this.setting().channel);
  readonly preferences = this.setting.asReadonly();
  readonly linesForTab = computed(() => {
    const channel = this.selected();
    const lines = this.lines();
    const hidden = this.setting().hidden;
    const visible = channel === ChatChannel.All
      ? RECORD_CHANNELS.flatMap(id => lines[id]).sort((a, b) => a.id - b.id)
      : lines[channel];
    return visible.filter(line => !line.category || !hidden.includes(line.category)).slice(-LIMIT);
  });
  readonly unread = computed(() => {
    const since = this.unreadSince();
    const visible = (id: RecordChannel) => this.lines()[id].filter(line =>
      line.id > since[id] && (!line.category || !this.setting().hidden.includes(line.category))).length;
    const system = visible(ChatChannel.System);
    const battle = visible(ChatChannel.Battle);
    const general = visible(ChatChannel.General);
    return { system, battle, general, all: system + battle + general };
  });

  /** 記下可翻譯的系統訊息。 */
  system(key: string, args?: TranslationArgs): void { this.append(ChatChannel.System, [{ key, args }]); }
  /** 讓跨頁面重建的公告只出現一次。 */
  systemOnce(id: string, key: string, args?: TranslationArgs): void {
    if (this.announced.has(id)) return;
    this.announced.add(id);
    this.system(key, args);
  }
  /** 記下玩家輸入的純文字。 */
  general(text: string): void { this.append(ChatChannel.General, [{ text }]); }

  /** 將同類、同技能和同目標的命中合併至一則訊息。 */
  combat(category: CombatCategory, key: string, group: string, args: TranslationArgs, amount = 0): void {
    const id = `${category}/${group}`;
    const current = this.pending.get(id);
    if (current) {
      current.amount += amount;
      current.count++;
    } else {
      if (this.pending.size >= LIMIT) this.pending.delete(this.pending.keys().next().value!);
      this.pending.set(id, { category, key, args, amount, count: 1 });
    }
  }

  /** 由畫面更新呼叫。空批次不觸發 Angular 更新。 */
  flush(now: number, force = false): void {
    if (!this.pending.size || (!force && now - this.lastFlush < BATCH_MS)) return;
    this.lastFlush = now;
    this.append(ChatChannel.Battle, Array.from(this.pending.values(), ({ category, key, args, count, amount }) => ({
      category, key, args: { ...args, count, amount: Math.round(amount) },
    })));
    this.pending.clear();
  }

  /** 切換分頁。收合時保留原未讀位置。 */
  select(channel: ChatChannel): void {
    if (channel !== this.selected()) {
      this.selected.set(channel);
      this.save({ ...this.setting(), channel });
    }
    this.markVisibleRead();
  }

  /** 依裝置決定尚未自訂前的收合狀態。 */
  setMobile(mobile: boolean): void {
    this.mobileCollapsed = mobile;
    this.markVisibleRead();
  }

  /** 展開或收合並保存設定。 */
  collapse(collapsed: boolean): void {
    this.save({ ...this.setting(), collapsed });
    this.markVisibleRead();
    if (!collapsed) this.markAllRead();
  }

  /** 循環切換三段高度；切回三段模式時清掉拖曳的自訂高度。 */
  resize(): void {
    const height = ((this.setting().height + 1) % 3) as ChatPreferences['height'];
    this.save({ ...this.setting(), height, heightPx: null });
  }

  /** 拖曳調整大小；值會被夾在允許範圍並寫入本機設定。 */
  resizeTo(widthPx: number | null, heightPx: number | null): void {
    const width = clampSize(widthPx, CHAT_MIN_WIDTH, CHAT_MAX_WIDTH);
    const height = clampSize(heightPx, CHAT_MIN_HEIGHT, CHAT_MAX_HEIGHT);
    const current = this.setting();
    if (current.widthPx === width && current.heightPx === height) return;
    this.save({ ...current, widthPx: width, heightPx: height });
  }

  /** 目前檢視區高度（px）：拖曳值優先，否則用三段高度。 */
  readonly viewHeight = computed(() => this.setting().heightPx ?? CHAT_HEIGHT_STEPS[this.setting().height]);

  /** 目前寬度（px）。 */
  readonly viewWidth = computed(() => this.setting().widthPx ?? CHAT_DEFAULT_WIDTH);

  /** 未讀徽章上限：超過就顯示 99+，避免一直掛著 200。 */
  readonly unreadBadge = computed(() => {
    const unread = this.unread();
    const cap = (count: number) => (count > 99 ? '99+' : String(count));
    return {
      system: cap(unread.system), battle: cap(unread.battle), general: cap(unread.general),
      all: cap(unread.all), any: unread.all > 0,
    };
  });

  /** 全部標記為已讀（展開或切到「全部」時用）。 */
  markAllRead(): void {
    const last = this.sequence();
    this.unreadSince.set({ system: last, battle: last, general: last });
  }

  /** 保留訊息，切換指定類別的可見性。 */
  filter(category: CombatCategory): void {
    const { hidden } = this.setting();
    this.save({ ...this.setting(), hidden: hidden.includes(category)
      ? hidden.filter(kind => kind !== category) : [...hidden, category] });
  }

  /** 一次附加一批並裁掉超出上限的舊訊息。 */
  private append(channel: RecordChannel, entries: readonly Omit<ChatMessage, 'channel' | 'id'>[]): void {
    const start = this.sequence();
    this.lines.update(lines => ({
      ...lines, [channel]: [...lines[channel], ...entries.map((entry, index) => ({ ...entry, channel, id: start + index + 1 }))].slice(-LIMIT),
    }));
    this.sequence.set(start + entries.length);
    const active = this.selected();
    if (active === ChatChannel.All || active === channel) this.markVisibleRead();
  }

  /** 只將目前可見的頻道標記為已讀。 */
  private markVisibleRead(): void {
    if (this.setting().collapsed ?? this.mobileCollapsed) return;
    const channel = this.selected();
    const last = this.sequence();
    this.unreadSince.update(current => channel === ChatChannel.All
      ? { system: last, battle: last, general: last } : { ...current, [channel]: last });
  }

  /** 本機儲存不可用時仍保持目前的介面。 */
  private save(value: ChatPreferences): void {
    this.setting.set(value);
    try { this.storage.write(KEY, JSON.stringify(value)); } catch { /* 目前程序仍可使用。 */ }
  }
}
