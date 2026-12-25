import { ALTAR_DECLINE_ID } from '../altar';
import { BossMovement, bossMovementInput } from './boss-movement';
import { MonsterTier } from '../monsters/monster.constants';
import { commonTalents } from '../progression/talent-cards';
import { observeBoss } from './boss-observer';
import { steeringInput } from './expedition-movement';
import { parseCosmeticCollection } from '../cosmetics';
import { computeCharacterGearScore } from '../equipment/stats/gear-score';
import { parsePetCollection } from '../pets';
import { battleRewards } from '../progression/run-rewards';
import { planRunSettlement, type RunSettlement } from '../progression/run-settlement';
import type { BattleInitConfig } from '../runtime/battle-init';
import { DefaultBattleSimulator } from '../runtime/battle-simulator';
import { RunMode } from '../saves/run-session/checkpoint';
import { getWorldEntryForStage } from '../stages/world-map.catalog';
import { evaluateWorldEntry } from '../stages/world-map.rules';
import { FIELD_DEADLINE_MS, FIELD_MVP_SEC } from '../stages/first-expedition';
import { ACTIVE_SKILL_SPECS } from '../skills/skill-specs.catalog';
import { TALENT_CATALOG } from '../talents/talents.catalog';
import type { BattlePickerChoice } from '../progression/picker-state';

const soulLinkerOffense = ['esma', 'tornado_kick', 'roundhouse', 'estun', 'heel_drop', 'estin', 'atk_rod', 'atk_book'];

/** 從實際手牌選擇攻擊優先的卡片。同分沿用原牌面順序，低血量時優先治療。 */
export function selectAttackFirstCard(
  cards: readonly BattlePickerChoice[], skills: readonly { readonly id: string; readonly level: number }[],
  hpRatio: number, soulLinker: boolean,
): number {
  let pick = 0;
  let best = -Infinity;
  for (const [i, card] of cards.entries()) {
    const skill = ACTIVE_SKILL_SPECS[card.targetId];
    const rank = soulLinker ? soulLinkerOffense.indexOf(card.targetId) : (skill?.dmgBase ?? 0) > 0 ? 0 : -1;
    let score = 0;
    if (card.kind === 'new_skill') score = rank >= 0 ? 110 - rank * 4 : -15;
    if (card.kind === 'upgrade_skill' && rank >= 0) {
      const level = skills.find(slot => slot.id === card.targetId)?.level ?? 1;
      score = 83 - rank * 4 + (level < 5 ? 7 : 0) +
        (card.aspect === 'cd' || card.aspect === 'targets' ? 4 : 0);
    }
    if (card.kind === 'talent') {
      const node = TALENT_CATALOG[card.targetId];
      score = !soulLinker ? 0 : node?.branch === 0 ? 44 : node?.branch === 1 ? 37 : -8;
      if (soulLinker && node?.extKeys?.some(key => ['kaahiThorn', 'kaupeCounter', 'kaFull'].includes(key))) score = 41;
    }
    if (card.kind === 'passive') {
      score = 20 + (Object.keys(card.passiveBonuses ?? {}).some(key => /damage|magic|int|power|haste|attack/i.test(key)) ? 18 : 0);
    }
    if (card.kind === 'run_item') score = 25;
    if (card.kind === 'heal') score = hpRatio < 0.25 ? 200 : -20;
    if (score > best) { best = score; pick = i; }
  }
  return pick;
}

/** 固定步進與選卡偏好。完整投影用來核對畫面宿主，不影響決策。 */
export interface SimulationOptions {
  readonly traceBoss?: boolean | { readonly skills: true };
  /** 只供技能對照。鎖定初始技能與普攻等級，抽卡仍消耗亂數但不套用獎勵。 */
  readonly fixedSkills?: { readonly ids: readonly string[]; readonly level: number };
  readonly steer?: boolean;
  readonly focusBoss?: boolean;
  readonly bossMovement?: BossMovement;
  readonly stepMs?: number;
  readonly fullView?: boolean;
  readonly priority?: readonly string[];
  /** 未命中明確優先清單時，選第一張牌或依攻擊用途排序。 */
  readonly pickStrategy?: 'mixed' | 'attack-first';
  /** 記錄指定時刻以前的最後完整步進。提前結束時記錄結算狀態。 */
  readonly checkpoint?: {
    readonly atMs: number;
    readonly record: (snapshot: ReturnType<typeof readCheckpoint>) => void;
  };
  readonly targetItem?: number;
  /** 連續樣本在正式結算成功後接收合成進度。 */
  readonly onSettled?: (result: RunSettlement) => void;
  readonly progression?: { readonly mvpsDefeated: string[]; readonly stagesCleared: string[] };
}

/** 只接受可驗證的遠征。以獨立合成角色結算，絕不寫入玩家進度。 */
export function simulateExpedition(config: BattleInitConfig, options: SimulationOptions = {}) {
  const { character, stash, stageId, seed } = config;
  const entry = getWorldEntryForStage(stageId, config.expandedContent);
  const step = options.stepMs ?? 1000 / 60;
  if (!entry || !stash || seed === undefined || !(step > 0 && step <= 50) || config.rng || config.training || config.isStory) {
    throw new Error('樣本需要已知地圖、倉庫、固定種子及合法步長。');
  }
  const access = evaluateWorldEntry({
    ...character, ...options.progression, gearScore: computeCharacterGearScore(character, stash),
  }, entry);
  if (!access.canEnter) return { outcome: 'rejected' as const, seed, reasons: access.missing };
  const sim = new DefaultBattleSimulator();
  const fixed = options.fixedSkills;
  if (fixed) {
    if (options.onSettled || !Number.isInteger(fixed.level) || fixed.level < 1 || !fixed.ids.length) {
      throw Error('固定技能只支援獨立樣本與正整數等級。');
    }
    sim.init({ ...config, testInitialSkills: fixed.ids.map(id => ({ id, level: fixed.level })) });
    if (sim.skills.length !== fixed.ids.length + 1 || !sim.skills[0].isBasic ||
        fixed.ids.some((id, i) => sim.skills[i + 1].id !== id)) throw Error('固定技能與實際技能不符。');
    sim.skills[0].level = fixed.level;
    // 不讓抽卡改變技能、詞綴及道具。保留選卡後的計時與護盾流程。
    sim.applyPickerChoice = () => {};
  } else {
    sim.init(config);
  }
  if (options.traceBoss && !sim.waveState.fieldRoute) throw Error('首領對照只支援普隆德拉首圖遠征。');
  const observer = options.traceBoss
    ? observeBoss(sim, options.traceBoss === true ? undefined : options.traceBoss) : undefined;
  const basic = sim.skills[0].id;
  let nextDecision = 0;
  let distance = 0;
  let input = { moveX: 0, moveY: 0 };
  const choices: string[] = [];
  const talentOffers: Record<string, number> = {};
  const offered: Record<string, number> = {};
  const selected: Record<string, number> = {};
  const priority = options.priority ?? [];
  const counts: Record<string, number> = {};
  let split = false;
  let bossMs: number | null = null;
  let firstSkillFiveMs: number | null = null;
  let thresholdMs: number | null = null;
  let checkpointRecorded = false;
  const checkpoint = options.checkpoint;
  const soulLinker = (character.promotion ?? character.job) === 'soul_linker';
  const maxTicks = Math.ceil((sim.waveState.script.runLengthSec + 240) * 1000 / step);
  for (let tick = 0; tick < maxTicks && !sim.summary; tick++) {
    const x = sim.playerX;
    const y = sim.playerY;
    if (options.steer && tick * step >= nextDecision) {
      const boss = options.bossMovement && sim.monsters.find(m => !m.dead && m.tier === MonsterTier.Mvp &&
        Math.hypot(m.x - x, m.y - y) < 420);
      const warnings = boss && options.bossMovement === BossMovement.Dodge
        ? sim.bossAttacks.view(boss, sim.elapsedMs)?.bossTelegraphs : undefined;
      input = boss ? bossMovementInput(x, y, boss, sim.mapBounds, sim.playerBaseSpeed * sim.stats.speedMult, warnings ?? [])
        : steeringInput(x, y, sim.mapBounds, sim.monsters, sim.pickups, options.focusBoss);
      nextDecision += 200;
    }
    if (checkpoint && !checkpointRecorded && sim.elapsedMs + step >= checkpoint.atMs - 1e-6) {
      checkpoint.record(readCheckpoint(sim));
      checkpointRecorded = true;
    }
    if (options.fullView) sim.step(step, input);
    else sim.stepIntermediate(step, input);
    observer?.tick();
    if (options.steer) distance += Math.hypot(sim.playerX - x, sim.playerY - y);
    for (const event of sim.drainEvents()) {
      counts[event.type] = (counts[event.type] ?? 0) + 1;
      if (event.type === 'skill_cast') observer?.cast(event.skillId);
    }
    while (sim.pendingPicker) {
      const cards = sim.pendingPicker.choices;
      let pick = 0;
      let best = Infinity;
      // 樣本不接受詛咒，讓平衡量測只看原本的戰鬥。
      if (sim.pendingPicker.source === 'altar') {
        sim.choosePickerOption(Math.max(0, cards.findIndex(({ id }) => id === ALTAR_DECLINE_ID)));
        continue;
      }
      for (const [i, card] of cards.entries()) {
        const id = card.targetId;
        const index = priority.indexOf(id === basic ? 'basic' : id);
        if (index >= 0 && index < best) { pick = i; best = index; }
        if (card.kind === 'talent') {
          if (sim.pendingPicker.source === 'chest') throw Error('寶箱混入天賦卡。');
          talentOffers[id] = (talentOffers[id] ?? 0) + 1;
        }
        if (card.kind === 'run_item') offered[id] = (offered[id] ?? 0) + 1;
      }
      if (best === Infinity && options.pickStrategy === 'attack-first') {
        pick = selectAttackFirstCard(cards, sim.skills, sim.hp / sim.stats.maxHp, soulLinker);
      }
      const card = cards[pick];
      if (card.effect === 'battle.splitOnHit') split = true;
      choices.push(card.id);
      if (card.kind === 'run_item') selected[card.targetId] = (selected[card.targetId] ?? 0) + 1;
      sim.choosePickerOption(pick);
      if (thresholdMs === null && card.kind === 'talent' &&
          (sim.config.expeditionPlan?.pickedTalents?.[card.targetId] ||
          commonTalents.some(id => id === card.targetId && sim.config.expeditionPlan?.[id]))) thresholdMs = sim.elapsedMs;
    }
    if (firstSkillFiveMs === null && sim.skills.some(s => !s.isBasic && s.level >= 5)) firstSkillFiveMs = sim.elapsedMs;
    if (bossMs === null && sim.mvpsDefeated.length) bossMs = sim.elapsedMs;
  }
  const result = sim.summary;
  if (!result || result.aborted) throw new Error('樣本未正常結算，不能歸入死亡或逾時。');
  if (checkpoint && !checkpointRecorded) checkpoint.record(readCheckpoint(sim));
  const outcome = result.victory ? 'victory' : sim.waveState.fieldRoute && result.elapsedMs >= FIELD_DEADLINE_MS
    ? 'timeout' : 'death';
  let serial = 0;
  const settlement = planRunSettlement({
    mode: RunMode.Expedition, characterId: character.id, roster: [character], stash, rewards: battleRewards(result),
    pets: parsePetCollection({}), cosmetics: parseCosmeticCollection({}), settledIds: new Set(),
    now: 1800000000000, makeUid: () => 'simulation-' + seed + '-' + serial++,
  });
  if (!settlement) throw new Error('正式結算拒絕樣本。');
  options.onSettled?.(settlement);
  const damage = Object.fromEntries(result.damageBySkill.map(s => [s.skillId, s.totalDamage]));
  const total = Object.values(damage).reduce((a, b) => a + b, 0);
  const shares = Object.fromEntries(Object.entries(damage).map(([id, amount]) => [id, amount / (total || 1)]));
  return {
    bossTrace: observer?.finish(),
    distance: options.steer ? distance : undefined,
    outcome, seed, step, elapsedMs: result.elapsedMs, survived180: result.elapsedMs >= 180000,
    bossMs, bossFightMs: bossMs !== null && sim.waveState.fieldRoute ? bossMs - FIELD_MVP_SEC * 1000 : null,
    thresholdMs, firstSkillFiveMs, split, level: result.levelReached, kills: result.kills, counts, choices, offered, selected,
    chestPicks: Object.values(selected).reduce((a, b) => a + b, 0), talents: sim.config.expeditionPlan?.talentPool ?? {},
    talentOffers, pickedTalents: sim.config.expeditionPlan?.pickedTalents ?? {},
    damage, shares, basicShare: shares[basic] ?? 0, dps: total * 1000 / Math.max(1, result.elapsedMs),
    gold: result.zenyEarned, rewards: result.fieldRewards, itemIds: result.lootGear.map(item => item.itemId),
    targetFound: options.targetItem !== undefined && result.lootGear.some(item => item.itemId === options.targetItem),
    settledItems: settlement.stash.inventory.length - stash.inventory.length,
  } as const;
}


/** 取出重現王前與一般關卡成長所需的數值。 */
function readCheckpoint(sim: DefaultBattleSimulator) {
  return { elapsedMs: sim.elapsedMs, kills: sim.kills, level: sim.level, hp: sim.hp, survived: !sim.dead };
}
