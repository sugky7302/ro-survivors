import { describe, expect, it } from 'vitest';

import { normalizeAccountStash } from '../inventory/account-stash';
import { createCharacter, DEFAULT_CHARACTER_LOOK } from '../characters/character.rules';
import { initialStats } from '../characters/character-growth.rules';
import { DEFAULT_DIFFICULTY } from '../difficulty/difficulty.catalog';

import { skillCastVolume, skillHitVolume } from './battle-skill-audio';
import { DefaultBattleSimulator } from '../runtime/battle-simulator';
import { createRuntimeSkillSlot, executeActiveSkill } from './skill-executor';
import type { BattleEvent } from '../events/battle-event';

/** 使用具相同目標、血量與反擊條件的戰鬥測試資料。 */
interface SoundScenario {
  readonly id: SkillId;
  readonly kind?: 'talent' | 'deity' | 'wind';
  readonly ext?: Readonly<Record<string, number>>;
}

/** 音效鍵、音量、播放上限、首次時間及持續間隔。未指定上限時使用音訊層預設。 */
type SoundExpectation = readonly [
  sound: string | readonly string[], volume: number, limit?: number,
  firstMs?: number, intervalMs?: number, voicesPerPulse?: number,
];

/** 技能出手音量（依素材 RMS 正規化）。 */
const cast = (sound: string, relative = 0.5): number => skillCastVolume(sound, relative);
/** 技能命中音量。 */
const hit = (sound: string | readonly string[]): number => skillHitVolume(
  typeof sound === 'string' ? sound : sound[0]!,
);

const castSounds = {
  shadowstep: ['ef_hiding', cast('ef_hiding')],
  enlarge_weight: ['ef_magnumbreak', cast('ef_magnumbreak'), 2],
  cart_rush: ['ef_magnumbreak', cast('ef_magnumbreak', 0.35), 2],
  sprint: ['ef_incagility', cast('ef_incagility', 0.45)],
  charge_attack: ['ef_bash', cast('ef_bash')],
  bowling_bash: ['ef_bash', cast('ef_bash'), undefined, 17],
  spear_quicken: ['ac_concentration', cast('ac_concentration')],
  shield_charge: ['ef_shieldpress', cast('ef_shieldpress')],
  auto_guard: ['ef_endure', cast('ef_endure')],
  volcano: ['ef_firewall', cast('ef_firewall')],
  deluge: ['water_spray', cast('water_spray')],
  abracadabra: ['ef_beginspell', cast('ef_beginspell')],
  detecting: ['ef_beginspell', cast('ef_beginspell', 0.4)],
  claymore_trap: ['ef_trapon', cast('ef_trapon')],
  sandman: ['sandman', cast('sandman')],
  lullaby: ['sandman', cast('sandman', 0.4)],
  lokis_veil: ['ef_hiding', cast('ef_hiding')],
  drum_battlefield: ['ef_rageburst', cast('ef_rageburst', 0.4)],
  siegfried: ['ef_angelus', cast('ef_angelus', 0.4)],
  sanctuary: ['heal', cast('heal')],
  safety_wall: ['ef_angelus', cast('ef_angelus')],
  impositio: ['ef_blessing', cast('ef_blessing')],
  magnificat: ['ef_angelus', cast('ef_angelus')],
  fury: ['ef_rageburst', cast('ef_rageburst')],
  enchant_poison: ['ef_poisonattack', cast('ef_poisonattack')],
  venom_dust: ['ef_venomsplasher', cast('ef_venomsplasher')],
  cloaking: ['cloaking', cast('cloaking')],
  back_stab: ['attack_dagger', cast('attack_dagger', 0.6)],
  divest_weapon: ['ef_steal', cast('ef_steal')],
  graffiti: ['water_spray', cast('water_spray', 0.4)],
  weapon_perfection: ['bs_refinesuccess', cast('bs_refinesuccess')],
  demonstration: ['nj_throw', cast('nj_throw', 0.4)],
  call_homunculus: ['ef_beginspell', cast('ef_beginspell', 0.4)],
  summon_flora: ['ef_beginspell', cast('ef_beginspell', 0.4)],
  potion_pitcher: ['heal', cast('heal')],
  chemical_protection: ['ef_angelus', cast('ef_angelus', 0.4)],
  warmth_sun: ['ef_firewall', cast('ef_firewall', 0.4)],
  new_moon_kick: ['hit_fist4', cast('hit_fist4', 0.6)],
  union: ['ef_angelus', cast('ef_angelus')],
  kaizel: ['ef_angelus', cast('ef_angelus', 0.4)],
  kaahi: ['heal', cast('heal', 0.4)],
  kaupe: ['ef_hiding', cast('ef_hiding', 0.4)],
} as const satisfies Record<string, SoundExpectation>;

const followupSounds: Partial<Record<keyof typeof castSounds, readonly SoundExpectation[]>> = {
  enlarge_weight: [['ef_beginspell', cast('ef_beginspell', 0.4)]],
  cart_rush: [['ef_hit2', cast('ef_hit2', 0.4), 3, 17]],
  charge_attack: [['ef_hit2', hit('ef_hit2'), 3, 217]],
  bowling_bash: [
    ['ef_hit2', hit('ef_hit2'), 3, 17],
    ['ef_bash', cast('ef_bash'), undefined, 117],
    ['ef_hit2', hit('ef_hit2'), 3, 117],
  ],
  auto_guard: [['ef_shieldpress', cast('ef_shieldpress', 0.35), 2, 167]],
  volcano: [['ef_firehit', hit('ef_firehit'), 3, 517, 500, 3]],
  claymore_trap: [['ef_firehit', cast('ef_firehit', 0.5), 3, 217, undefined, 2]],
  back_stab: [['ef_hit2', hit('ef_hit2'), 3]],
  demonstration: [['ef_firewall', cast('ef_firewall'), undefined, 450], ['ef_firehit', hit('ef_firehit'), 3, 967, 500, 3]],
  call_homunculus: [[['hit_fist1', 'hit_fist2'], hit(['hit_fist1', 'hit_fist2']), 4, 550, 1000]],
  summon_flora: [['hit_fist3', hit('hit_fist3'), 4, 633, 900]],
  warmth_sun: [['ef_firehit', hit('ef_firehit'), 3, 517, 500, 3]],
  new_moon_kick: [[['hit_fist1', 'hit_fist2', 'hit_fist3', 'hit_fist4'], hit(['hit_fist1', 'hit_fist2']), 4]],
  kaizel: [['ef_angelus', cast('ef_angelus', 0.6), undefined, 167]],
};

type SkillId = keyof typeof castSounds;

const scenarios: readonly (SoundScenario & { readonly after?: readonly SoundExpectation[] })[] = [
  ...(Object.keys(castSounds) as SkillId[]).map((id) => ({ id, after: followupSounds[id] })),
  { id: 'abracadabra', kind: 'wind', after: [[['hit_fist1', 'hit_fist2', 'hit_fist3'], hit(['hit_fist1', 'hit_fist2', 'hit_fist3']), 4, 0, undefined, 3]] },
  { id: 'shadowstep', kind: 'deity' },
  { id: 'cart_rush', kind: 'deity', after: [
    ['ef_hit2', cast('ef_hit2', 0.4), 3, 17], ['ef_magnumbreak', cast('ef_magnumbreak', 0.45), 2, 267],
  ] },
  { id: 'claymore_trap', kind: 'talent', ext: { trapRearm: 1 }, after: [
    ['ef_firehit', cast('ef_firehit', 0.5), 3, 217, undefined, 2], ['ef_firehit', cast('ef_firehit', 0.5), 3, 1200, undefined, 2],
  ] },
  { id: 'auto_guard', kind: 'talent', ext: { guardBurst: 1, guardCap: 1 }, after: followupSounds.auto_guard },
  { id: 'kaupe', kind: 'talent', ext: { kaupeCounter: 1 }, after: [['ef_hit2', hit('ef_hit2'), 3, 167]] },
];

/** 透過正式技能執行器及模擬步進收集出手、命中和持續音效。 */
function auditSkill(spec: SoundScenario, removeTargetsAfterCast = false) {
  const sim = new DefaultBattleSimulator();
  sim.init({
    character: createCharacter(
      { name: 'SkillSound', job: 'swordsman', slot: 0, look: DEFAULT_CHARACTER_LOOK, stats: initialStats() },
      { id: 'skill-sound', createdAt: 1, characters: [] },
    ),
    stash: normalizeAccountStash({}),
    stageId: 'prontera',
    difficulty: DEFAULT_DIFFICULTY,
    isStory: true,
    mapBounds: { width: 2400, height: 2400, spawnX: 1200, spawnY: 1200, isWalkable: () => true },
    rng: () => spec.kind === 'wind' ? 0.4 : spec.id === 'claymore_trap' ? 0.5 : 0.05,
  });
  sim['skills'].length = 0;
  // 關閉關卡增援，讓召喚物與陷阱只接觸指定的測試目標。
  sim['waveState'].mvpEnrageAtSec = Infinity;
  sim['hp'] = Math.floor(sim.getState().player.maxHp * (spec.id === 'enlarge_weight' ? 0.15 : 0.45));
  sim['facingX'] = sim['aimX'] = 1;
  sim['facingY'] = sim['aimY'] = 0;
  Object.assign(sim['derived'].ext, spec.ext);
  if (spec.kind === 'deity') sim['deityRankFor'] = (id) => Number(id === spec.id);
  const targets = [35, 49, 63].map((distance, index) => sim.spawnTestMonster({
    defId: 'poring', x: 1200 + distance, y: 1200 + (index % 2) * 6,
    hp: 10_000_000, statuses: { stunMs: 120_000 },
  }));
  const monsters = sim['monsters'].filter(({ id }) => targets.includes(id));
  const spawnPositions = monsters.map(({ x, y }) => ({ x, y }));
  const slot = createRuntimeSkillSlot(spec.id, false);
  const cast = executeActiveSkill(slot, sim['buildSkillHost'](sim['getBuffSnapshot']()));
  if (removeTargetsAfterCast) monsters.forEach((monster) => { monster.dead = true; });
  const events: (Extract<BattleEvent, { type: 'sfx' }> & { readonly ms: number })[] = [];
  const damage: { readonly source?: string; readonly part?: string; readonly ms: number }[] = [];
  /** 記錄本步已交付音訊播放的事件及作用時點。 */
  const drain = (ms: number): void => {
    for (const event of sim.drainEvents()) {
      if (event.type === 'sfx') events.push({ ...event, ms });
      if (event.type === 'damage' && !event.isPlayerTarget) {
        damage.push({ source: event.skillId, part: event.part, ms });
      }
    }
  };
  drain(0);
  for (let tick = 0; tick < 360; tick++) {
    if (tick === 10 && ['auto_guard', 'kaizel', 'kaahi', 'kaupe'].includes(spec.id)) {
      sim['invulnMs'] = 0;
      const attacker = sim['monsters'].find(({ id }) => id === targets[0]);
      sim['hurtPlayer'](spec.id === 'kaizel' ? sim['hp'] + 500 : 10, attacker, spec.id === 'kaizel');
      drain(Math.round(tick * 1000 / 60));
    }
    sim.step(1000 / 60, { moveX: 0, moveY: 0 });
    drain(Math.round((tick + 1) * 1000 / 60));
    monsters.forEach((monster, index) => Object.assign(monster, spawnPositions[index], { kx: 0, ky: 0 }));
  }
  return { ...spec, cast, events, damage };
}

describe('主動技能閉包的音效', () => {
  for (const spec of scenarios) {
    it(`${spec.id} ${spec.kind ?? '基礎'}`, () => {
      const { cast, events, damage } = auditSkill(spec);
      expect(cast).toBe(true);
      let offset = 0;
      for (const [sounds, volume, limit, firstMs = 0, intervalMs, voices = 1] of [
        castSounds[spec.id], ...(spec.after ?? []),
      ] as readonly SoundExpectation[]) {
        const variants = typeof sounds === 'string' ? [sounds] : sounds;
        const count = intervalMs === undefined ? voices : events.length - offset;
        if (intervalMs !== undefined) {
          expect(count % voices).toBe(0);
          expect(count).toBeGreaterThanOrEqual(voices * 5);
        }
        const observed = events.slice(offset, offset + count);
        expect(observed).toHaveLength(count);
        observed.forEach((event, index) => {
          expect(variants).toContain(event.sound);
          expect(event.volume).toBe(volume);
          expect(event.limit).toBe(limit);
          // 原作逐幀排程。新版允許最多兩個 60 Hz 步進的差值。
          const expectedMs = firstMs + Math.floor(index / voices) * (intervalMs ?? 0);
          expect(Math.abs(event.ms - expectedMs)).toBeLessThanOrEqual(firstMs === 0 ? 0 : 34);
        });
        offset += count;
      }
      expect(events).toHaveLength(offset);
      if (spec.kind === 'talent' && ['auto_guard', 'kaupe'].includes(spec.id)) {
        expect(damage.some((hit) => hit.source === spec.id && hit.ms === 167)).toBe(true);
      }
    });
  }

  it.each<SkillId>(['charge_attack', 'claymore_trap', 'call_homunculus'])(
    '%s 的目標提前離場時只播放出手聲',
    (id) => {
      const { cast, events } = auditSkill({ id }, true);
      expect(cast).toBe(true);
      expect(events.map((event) => event.sound)).toEqual([castSounds[id][0]]);
    },
  );
});
