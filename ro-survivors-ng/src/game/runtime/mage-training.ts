import { initialStats } from '../characters/character-growth.rules';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { computeLoadoutStats } from '../characters/stats/battle-stat-projection';
import { computeSkillDamage, computeSkillPower, createEmptyMonsterStatuses, EMPTY_BUFF_SNAPSHOT } from '../combat/damage-pipeline';
import { normalizeAccountStash } from '../inventory/account-stash';
import { parseExpeditionRecord, type ExpeditionCatalog, type ExpeditionRecord } from '../saves/run-session/expedition-contract';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import { resetExpeditionClock } from '../skills/skill-executor';
import { ExpeditionEvents, type ExpeditionEvent } from './expedition-events';
import { expeditionClocks } from './expedition-timing';

const cards = ['firebolt', 'coldbolt', 'meteor_storm', 'frost_nova'];
const catalog: ExpeditionCatalog = {
  skills: new Set(cards), basics: new Set(['atk_rod']), stages: new Set(['training']),
  cardSkills: new Set(['coldbolt']), slots: new Map([[1601, new Set(['weapon'])]]),
  talents: new Map(), upgrades: new Set(), materials: new Set(), cards: new Set(),
  runes: new Set(), affixes: new Set(), items: new Set(),
};

/** 建立唯讀訓練樣本。固定四張測試卡，不讀取玩家的天賦、裝備及戰利品。 */
function newMage(): ExpeditionRecord {
  return {
    v: 2, settlements: [],
    inventory: { gear: [{ uid: 'rod', itemId: 1601, tier: 1, quality: 1, fp: 0, refine: 0, cards: [], runes: [], affixes: [] }],
      materials: {} },
    character: {
      id: 'training', job: 'mage', level: 1, jobLevel: 1, stats: { ...initialStats(), dex: 100 },
      talents: {}, equipped: { weapon: 'rod' }, selection: { core: null, banished: [] },
    },
    battle: {
      rules: 2, id: 'mage-drill', stage: 'training', rng: 7, hp: 100, elapsedMs: 0, kills: 0, level: 1,
      weights: Object.fromEntries(cards.map(id => [id, 100])), events: [], items: [], skills: [],
      basic: { id: 'atk_rod', castMs: 0, actionMs: 0, cooldownMs: 0 },
    },
  };
}

/** 法師木樁訓練。只持有驗證過的獨立副本，續玩保留事件順序與亂數。 */
export class MageTraining {
  private readonly record: ExpeditionRecord;
  private readonly battle;
  private readonly events;
  private readonly projection;
  private readonly timing;
  private slots;

  /** 不接受其他規則或場次的快照，失敗時不改動呼叫端的原資料。 */
  constructor(saved?: unknown) {
    const record = saved === undefined ? newMage() : parseExpeditionRecord(saved, catalog);
    if (!record?.battle || record.character.job !== 'mage' || record.battle.id !== 'mage-drill' ||
        record.battle.skills.some((slot, i) => slot.id !== cards[i])) throw new Error('法師訓練快照無效。');
    this.record = record;
    this.battle = record.battle;
    const profile = record.character;
    const base = createCharacter({ name: 'Mage', job: 'mage', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: profile.id, createdAt: 1, characters: [] });
    this.projection = computeLoadoutStats({
      character: { ...base, stats: profile.stats, equipped: profile.equipped },
      stash: normalizeAccountStash({ inventory: record.inventory.gear }),
    });
    const { agi, int, dex } = this.projection.stats;
    this.timing = { weapon: { agi }, active: { int, dex } };
    this.events = new ExpeditionEvents(this.battle);
    this.slots = expeditionClocks(this.battle, this.timing, saved === undefined ? 'new' : 'resume');
  }

  /** 回傳可序列化的深複本，訓練頁只保存在記憶體內。 */
  snapshot(): ExpeditionRecord {
    const saved = parseExpeditionRecord(this.record, catalog);
    if (!saved) throw new Error('無法保存訓練狀態。');
    return saved;
  }

  /** 依測試卡順序學習，已存在的計時器維持原剩餘時間。 */
  learnNext(): boolean {
    const id = cards[this.battle.skills.length];
    if (!id) return false;
    this.battle.skills.push({ id, level: 1, upgrades: {}, castMs: 0, actionMs: 0, cooldownMs: 0 });
    this.battle.level++;
    this.slots = expeditionClocks(this.battle, this.timing, 'resume');
    const next = this.slots[this.slots.length - 1];
    resetExpeditionClock(next.clock, next.timing);
    return true;
  }

  /** 依學習順序提供五格剩餘時間。畫面不能透過此資料修改訓練狀態。 */
  view() {
    return {
      next: ACTIVE_SKILL_SPECS[cards[this.battle.skills.length]]?.name,
      elapsed: this.battle.elapsedMs, queued: this.battle.events.length,
      slots: this.slots.map(({ clock }) => ({
        id: clock.id, name: ACTIVE_SKILL_SPECS[clock.id].name,
        ms: Math.ceil(clock.castMs + clock.actionMs + clock.cooldownMs),
      })),
    };
  }

  /** 木樁命中使用正式傷害計算。固定火箭術多重詠唱 200%，複製可觸發冰箭術卡片。 */
  advance(ms: number) {
    if (!Number.isSafeInteger(ms) || ms < 0 || ms > 60000) throw new RangeError('單次訓練最多推進一分鐘。');
    const hits: Array<ExpeditionEvent & {
      damage: number; factors: ReturnType<typeof computeSkillDamage>['factors']; linked: boolean;
    }> = [];
    const { stats, derived } = this.projection;
    const statuses = createEmptyMonsterStatuses();
    const rng = this.events.roll.bind(this.events);
    /** 投射物抵達時才結算傷害，故延遲命中與聯動都必須保留在同一佇列。 */
    const release = (event: ExpeditionEvent) => {
      if (event.kind === 'cast') {
        this.events.delayHit(event, 1, 20);
        return true;
      }
      const spec = ACTIVE_SKILL_SPECS[event.skill];
      const damage = computeSkillDamage({
        stats, derived, skillId: event.skill, isBasic: event.skill === this.battle.basic.id,
        rawDamage: spec.dmgBase * computeSkillPower(spec, derived), element: spec.element,
        buffs: EMPTY_BUFF_SNAPSHOT, playerJobId: 'mage', lowHp: false, playerStill: true, comboDmgMult: 1,
        easyMode: false, monsterDefId: 'poring', monsterIsBoss: false, monsterIsElite: false,
        monsterStatuses: statuses, modifiers: { details: true }, rng,
      });
      const linked = event.source === 'copy' && this.events.trigger(event,
        { id: 'ice', source: 'card', skill: 'coldbolt', cardCooldownMs: 250 });
      hits.push({ ...event, damage: damage.amount, factors: damage.factors, linked });
      return true;
    };
    this.events.step(this.slots, ms, { release, chance: id => id === 'firebolt' ? 2 : 0 });
    return hits;
  }
}
