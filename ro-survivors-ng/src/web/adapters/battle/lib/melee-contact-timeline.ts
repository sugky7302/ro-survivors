import { legacyMeleeFeedback, meleeContacts, meleeDeathSounds, type BattleEvent, type BattleState, type MeleeContact } from '@game';
import type { MeleeContactPose } from '@renderer';

const MAX_ACTION_MS = 350;
const CONTACT_RATIO = 0.5;
// 預留一個 60 Hz 繪製間隔，音訊可先排程但不可搶在接觸影格出現前。
const AUDIO_FRAME_OFFSET_MS = 20;
const FLASH_MS = 120;

/** 同一次出手負責動作和已結算的回饋。所有時間均為瀏覽器呈現時鐘。 */
interface PendingContact {
  readonly cast: Extract<BattleEvent, { type: 'skill_cast' }>;
  readonly contact: MeleeContact;
  readonly startMs: number;
  readonly contactMs: number;
  readonly endMs: number;
  readonly defeated: readonly BattleState['monsters'][number][];
  played: boolean;
}

/** 使用接觸的預定時點排音，讓音訊輸出緩衝不延遲可聽起音。 */
interface ScheduledContactAudio {
  readonly events: readonly BattleEvent[];
  readonly audibleAtMs: number;
  readonly impactAtMs: number;
  readonly maxDurationMs?: number;
  readonly signal: AbortSignal;
}

/** 同一幀應交付 Renderer 及音效播放器的近戰資料。 */
interface MeleeFrame {
  readonly events: readonly BattleEvent[];
  readonly pose?: MeleeContactPose;
  readonly audio: readonly ScheduledContactAudio[];
}

/** 管理當局近戰時間軸。模擬器可以先扣血、擊退及掉落，畫面只延後對應的回饋。 */
export class MeleeContactTimeline {
  private pending: PendingContact[] = [];
  private lastMonsters: BattleState['monsters'] = [];
  private lifetime = new AbortController();
  private readonly flashes = new Map<number, number>();

  /** 重播跳轉或卸載時捨棄尚未呈現的回饋和預排音源。 */
  clear(): void {
    this.pending = [];
    this.lastMonsters = [];
    this.flashes.clear();
    this.lifetime.abort();
    this.lifetime = new AbortController();
  }

  /** 新施放先登記動作與音訊。到達指定畫面時，同幀發出接觸姿勢及成功命中的事件。 */
  frame(events: readonly BattleEvent[], now: number, intervalMs: number, speed: number): MeleeFrame {
    if (!this.pending.length && !events.some(event => legacyMeleeFeedback.has(event) || meleeContacts.has(event))) {
      return { events, audio: [] };
    }
    const visible: BattleEvent[] = [];
    const audio: ScheduledContactAudio[] = [];
    for (const event of events) {
      if (legacyMeleeFeedback.has(event)) continue;
      const contact = event.type === 'skill_cast' ? meleeContacts.get(event) : undefined;
      if (!contact || event.type !== 'skill_cast') {
        visible.push(event);
        continue;
      }
      const duration = Math.min(MAX_ACTION_MS, intervalMs) / speed;
      // Renderer 使用可見戰鬥時間。公開預備長度，不改動原始事件或重播資料。
      const hit = event.skillId === 'pierce' ? contact.events.find(candidate =>
        candidate.type === 'damage' && !candidate.isPlayerTarget && !candidate.status &&
        candidate.skillId === event.skillId && candidate.amount > 0) : undefined;
      visible.push({ ...event, contactDelayMs: duration * CONTACT_RATIO * speed,
        ...(hit?.type === 'damage' && { contactPoint: { x: hit.x, y: hit.y } }) });
      const powder = contact.events.find(candidate => candidate.type === 'fx' && candidate.fx === 'fx_gunpowder_bash');
      if (powder?.type === 'fx') visible.push({
        type: 'fx', fx: 'fx_gunpowder_bash_ready', x: event.x, y: event.y, radius: powder.radius,
        targetX: powder.x, targetY: powder.y, durationMs: duration * CONTACT_RATIO * speed,
      });
      const trident = contact.events.find(candidate => candidate.type === 'fx' &&
        candidate.fx === 'fx_trident_lance' && candidate.angle === 0);
      if (trident?.type === 'fx') visible.push({
        ...trident, fx: 'fx_trident_ready', durationMs: duration * CONTACT_RATIO * speed,
      });
      const pending: PendingContact = {
        cast: event, contact, startMs: now, contactMs: now + duration * CONTACT_RATIO, endMs: now + duration,
        defeated: this.lastMonsters.filter(monster => contact.contacts.get(monster.id)?.defeated),
        played: false,
      };
      this.pending.push(pending);
      for (const fx of contact.events) {
        if (fx.type === 'fx' && fx.beforeMeleeContact) {
          visible.push({ ...fx, durationMs: duration * CONTACT_RATIO * speed });
        }
      }
      if (contact.events.length) {
        audio.push({ events: contact.events.filter(event => !meleeDeathSounds.has(event) &&
          (event.type !== 'sfx' || (event.sound !== 'talentTridentImpact' && event.sound !== 'talentIronwallImpact'))),
          audibleAtMs: pending.contactMs + AUDIO_FRAME_OFFSET_MS, impactAtMs: pending.contactMs, signal: this.lifetime.signal,
          ...(duration < 240 && { maxDurationMs: duration * 0.7 }) });
      }
    }

    let touching: PendingContact | undefined;
    for (const pending of this.pending) {
      if (pending.played || now < pending.contactMs) continue;
      pending.played = true;
      touching = pending;
      for (const id of pending.contact.contacts.keys()) this.flashes.set(id, now + FLASH_MS);
      for (const event of pending.contact.events) {
        if (event.type === 'fx' && event.beforeMeleeContact) continue;
        if (event.type !== 'sfx' || meleeDeathSounds.has(event) ||
            event.sound === 'talentTridentImpact' || event.sound === 'talentIronwallImpact') visible.push(event);
      }
    }
    this.pending = this.pending.filter(pending => !pending.played || now < pending.endMs);
    const current = touching ?? this.pending.at(-1);
    const pose = current && {
      dirX: current.cast.dirX, dirY: current.cast.dirY,
      contact: touching === current,
      windup: current.played ? 1 : (now - current.startMs) / (current.contactMs - current.startMs),
      recovery: current.played && !touching ? (now - current.contactMs) / (current.endMs - current.contactMs) : 0,
    };
    return { events: visible, pose, audio };
  }

  /** 只修改 Renderer 所見的狀態。致死目標保留上一個可見姿勢直到其死亡事件交付。 */
  scene(state: BattleState, now: number): BattleState {
    const pending = this.pending.filter(contact => !contact.played && contact.contact.contacts.size > 0);
    for (const [id, until] of this.flashes) {
      if (until <= now) this.flashes.delete(id);
    }
    if (!pending.length && !this.flashes.size) {
      this.lastMonsters = state.monsters;
      return state;
    }

    const hiddenHits = new Set<number>();
    const defeated: BattleState['monsters'][number][] = [];
    for (const hit of pending) {
      for (const id of hit.contact.contacts.keys()) hiddenHits.add(id);
      defeated.push(...hit.defeated);
    }
    const monsters = state.monsters.map(monster => {
      const flash = Math.max(0, (this.flashes.get(monster.id) ?? 0) - now);
      if (hiddenHits.has(monster.id)) return { ...monster, hitFlashMs: flash, hurtAnimMs: undefined };
      if (flash > monster.hitFlashMs) return { ...monster, hitFlashMs: flash };
      return monster;
    });
    for (const monster of defeated) {
      if (!monsters.some(value => value.id === monster.id)) monsters.push(monster);
    }
    this.lastMonsters = monsters;
    return { ...state, monsters };
  }
}
