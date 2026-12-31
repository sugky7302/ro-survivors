import { atMeleeContact, meleeDeathSounds, type MeleeContact } from '../events/melee-contact';
import { getMonsterAttributes, MonsterRace } from '../monsters';
import { TriggerEvent } from '../equipment/gear-effects/trigger-event';
import { triggerAt } from './battle-gear-triggers';
import { grantExperience, jobExperienceToNext } from '../characters/character-growth.rules';
import { MONSTER_DIE_SOUNDS } from '../monsters/monsters.catalog';
import { shouldCountMonsterKill } from '../monsters/monster-behaviors.rules';
import { MonsterTier } from '../monsters/monster.constants';
import { handleTideDeath } from '../bosses/deep_tide_rift/encounter';
import { stageRegistry } from '../stages/gameplay-registry';
import { awakenFestivalRare } from '../modes/festival';
import { registerEndlessKill } from '../modes/endless-tower/endless-tower';
import { petSpeechKill } from '../pets/pet-speech';
import { JOB_EXP_RATIO } from '../combat/battle-constants';
import { levelDiffExpPenalty } from '../combat/formulas';
import { BattlePickupKind } from '../events/loot';
import { registerComboKill } from '../combat/combo-system';
import { runKillHooks } from '../talents/talent-hooks';
import { fieldTable } from '../difficulty/hunt-rewards';
import { fieldRewardStats } from '../characters/stats/expedition-stats';
import { elixirBonus } from '../run-items/expedition-items';
import { altarRewardBonus, huntWithAltarBonus } from '../altar/altar';
import { rollMonsterDeathDrops, toPublicPickupState } from '../loot/loot-system';
import { deathPickups } from '../events/loot-presentation';
import { type RuntimeMonster, enrageSiblingGroupBosses, triggerTier3Revenge } from '../spawning/wave-spawner';
import { applyHunterInstinct, frostCoffinDamage, frostCoffinRadius, hunterInstinctLootBonus } from '../equipment/gear-effects/gear-effect-runtime';
import type { BattleSimulationContext } from './battle-simulation-context';
import type { FrostCoffinBurst } from './battle-runtime-state';

/** 本模組需要的單局狀態與回呼。 */
type BattleMonsterDeath = Pick<BattleSimulationContext,
  | 'collectPickup' | 'altarCurses' | 'advanceCharacterJob' | 'bossAttacks' | 'bossKills' | 'bossLootRules'
  | 'buildTalentHookHost' | 'charBaseExpGained' | 'charJobExpGained' | 'charJobLimit' | 'charJobProgress'
  | 'charJobDecay' | 'charJobStageCap' | 'charTrackBaseLevel' | 'cheat' | 'combo' | 'config' | 'dead'
  | 'derived' | 'difficulty' | 'elapsedMs' | 'emitPetSpeech' | 'endless' | 'events' | 'expandedContent' | 'getBuffSnapshot'
  | 'healPlayer' | 'hp' | 'killMonster' | 'kills' | 'killsByMonster' | 'lastMeatAtSec' | 'lootBalls'
  | 'gearEffectRules' | 'gearEffectIds' | 'gearEffectState' | 'gearTriggers' | 'buildSkillHost' | 'skillAtomsRules' | 'frostCoffinBursts' | 'damageMonsterWithPipeline'
  | 'mapBounds' | 'monsters' | 'mvpsDefeated' | 'nextEntityId' | 'noEgg' | 'petRng' | 'petSpeech'
  | 'pickups' | 'playerX' | 'playerY' | 'rng' | 'skills' | 'stats' | 'toHitHookTarget'
  | 'waveState' | 'runItemSlots'
>;

/** 結算霜棺。版 2 在同一次擊殺中依序處理後續爆裂，避免巢狀展開。 */
function triggerFrostCoffin(this: BattleMonsterDeath, monster: RuntimeMonster, rules: 1 | 2): void {
  const damage = frostCoffinDamage(
    this.gearEffectState, this.gearEffectIds, monster.maxHp, this.stats.atk + this.stats.matk, monster.tier !== MonsterTier.Normal, rules,
  );
  if (damage <= 0) return;
  const burst = { x: monster.x, y: monster.y, damage };
  if (rules === 1) {
    applyFrostCoffinBurst.call(this, burst, frostCoffinRadius(rules), rules);
    return;
  }

  const pending = this.frostCoffinBursts;
  pending.push(burst);
  if (pending.length > 1) return;

  // 怪物在進入此佇列前已標記死亡。後續爆裂只會讓仍存活的怪物排入佇列。
  const radius = frostCoffinRadius(rules);
  try {
    for (const next of pending) applyFrostCoffinBurst.call(this, next, radius, rules);
  } finally {
    pending.length = 0;
  }
}

/** 依命中順序對爆裂範圍內仍存活的怪物套用既有傷害管線。 */
function applyFrostCoffinBurst(
  this: BattleMonsterDeath, { x, y, damage }: FrostCoffinBurst, radius: number, rules: 1 | 2,
): void {
  this.events.push({ type: 'fx', x, y, radius, fx: 'fx_frost_nova', durationMs: 320 });
  for (const victim of this.monsters) {
    if (victim.dead) continue;
    const dx = victim.x - x;
    const dy = victim.y - y;
    const reach = radius + victim.radius;
    if (rules === 1 ? Math.hypot(dx, dy) > reach : dx * dx + dy * dy > reach * reach) continue;
    this.damageMonsterWithPipeline({
      monster: victim, rawDamage: damage, skillId: 'gear_frost_coffin', isBasic: false,
      element: 'water', hitFlags: { freeze: 0.2 }, fromX: x, fromY: y,
    });
  }
}

/** 處理擊殺獎勵與掉落。轉換冰箭保留裝備的擊殺效果，跳過擊殺天賦。 */
export function killMonster(
  this: BattleMonsterDeath, monster: RuntimeMonster, suppressProcs = false, convertedBolt = false,
  melee?: MeleeContact, preventAdditionalCasts = false,
): void {
  if (monster.dead) return;
  monster.dead = true;
  monster.hp = 0;
  this.bossAttacks.cancel(monster);
  if (this.config.bossPhaseRules && monster.tier !== MonsterTier.Normal) {
    // 同一輪範圍傷害仍可能命中隨從，因此立即撤銷，避免額外擊殺和掉落。
    for (const minion of this.monsters) {
      if (minion.summonerId !== monster.id || minion.dead) continue;
      minion.dead = true;
      minion.hp = 0;
      this.bossAttacks.cancel(minion);
    }
  }
  // 訓練靶保留傷害紀錄，但不觸發擊殺、經驗、掉落或關卡進度。
  if (this.config.training) return;

  if (handleTideDeath(monster, this.monsters, this.events, (pillar) => this.killMonster(pillar, true), () => {
    if (!preventAdditionalCasts && this.gearEffectRules === 2 && monster.statuses.freezeMs > 0) {
      triggerFrostCoffin.call(this, monster, 2);
    }
  })) {
    // 潮柱使用特殊擊殺入口，最後一筆移除事件仍須等這次武器接觸。
    const death = this.events.at(-1);
    if (death?.type === 'monster_die' && death.monsterId === monster.id) atMeleeContact(death, melee);
    return;
  }

  if (!suppressProcs && this.gearTriggers.length) {
    triggerAt(this, TriggerEvent.OnKill, monster.x, monster.y);
  }

  // 原作 killEnemy 的逃走台詞也用於未經低血檢查的一擊擊殺。
  if (monster.def.flee) {
    this.events.push({ type: 'announce', key: 'battle.ui.nameLine', args: {
      name: monster.def.announcementNameKey ?? monster.def.name, line: monster.def.flee.line,
    } });
    this.events.push(atMeleeContact({ type: 'fx', x: monster.x, y: monster.y, radius: 34, fx: 'fx_smoke', durationMs: 500 }, melee));
  }

  // 原作 killEnemy：`const s = e.def.flee ? void 0 : this.dieSounds.get(e.def.id); s && H.play(s, .3, 3)`。
  const dieSound = monster.def.flee ? undefined : (monster.def.deathSound ?? MONSTER_DIE_SOUNDS[monster.defId]);
  if (dieSound) {
    const volume = this.config.isStory
      ? stageRegistry.resolve(this.waveState.script.stageId)?.encounter?.storyDeathVolume?.(monster.defId)
      : undefined;
    const sound = atMeleeContact({ type: 'sfx', sound: dieSound, volume: volume ?? 0.3, limit: 3 }, melee);
    if (melee) meleeDeathSounds.add(sound);
    this.events.push(sound);
  }

  if (!convertedBolt && !suppressProcs) runKillHooks(this.buildTalentHookHost(this.getBuffSnapshot()), this.toHitHookTarget(monster));

  // 裝備效果：獵人的直覺（菁英擊殺）與霜棺（冰凍目標死亡爆裂）。
  applyHunterInstinct(this.gearEffectState, this.gearEffectIds, monster.elite === true);
  if (!preventAdditionalCasts && monster.statuses.freezeMs > 0 && (this.gearEffectRules === 2 || !suppressProcs)) {
    triggerFrostCoffin.call(this, monster, this.gearEffectRules || 1);
  }

  const table = this.config.hunt || this.waveState.fieldRoute ? fieldTable(this.config.hunt?.selection.level) : undefined;
  const { zenyMult, discovery } = table
    ? fieldRewardStats(this.stats, elixirBonus(this.runItemSlots, 'greed'), this.config.fieldDiscoveryRules) : this.stats;
  this.kills += 1;
  if (this.derived.ext['xmasCookieHeal'] && this.kills % 25 === 0) {
    this.healPlayer(this.stats.maxHp * this.derived.ext['xmasCookieHeal']);
  }
  if (this.config.character.pet) {
    const speech = petSpeechKill(this.petSpeech, this.elapsedMs, this.petRng);
    if (speech) this.emitPetSpeech(speech);
  }
  if (shouldCountMonsterKill(monster.defId, monster.isT3Unit)) {
    this.killsByMonster[monster.defId] = (this.killsByMonster[monster.defId] ?? 0) + 1;
  }

  let hasAliveGroupSibling = false;
  if (monster.tier !== MonsterTier.Normal) {
    this.bossKills += 1;
    if (this.config.stageId !== 'ant_nest' && monster.tier === MonsterTier.Mvp && !this.mvpsDefeated.includes(monster.defId)) {
      this.mvpsDefeated.push(monster.defId);
    }
    awakenFestivalRare(this, monster);
    // 同組頭目狂暴（對齊 `main-B5fPZH1M.js` `Co.killEnemy` `@636280` 與 `BossBrain.enrage` `@403887`）
    const enragedSiblings = enrageSiblingGroupBosses(monster, this.monsters);
    hasAliveGroupSibling = enragedSiblings.length > 0;
    for (const { monster: sibling, brainEnraged } of enragedSiblings) {
      if (brainEnraged) {
        this.events.push({ type: 'announce', key: 'battle.ui.fury' });
      }
      this.events.push({ type: 'boss_enrage', monsterId: sibling.id, defId: sibling.defId });
      this.events.push({
        type: 'announce',
        key: 'battle.ui.nameIsEnraged',
        args: { name: sibling.def.announcementNameKey ?? sibling.def.name },
      });
    }
  }

  // 連擊更新
  const comboRes = registerComboKill(this.combo);
  if (comboRes.tieredUp) {
    this.events.push({ type: 'combo_tier', tier: comboRes.tier, count: comboRes.count });
  }

  if (this.endless) {
    registerEndlessKill(this.endless, monster.id);
    this.events.push(atMeleeContact({
      type: 'monster_die',
      monsterId: monster.id,
      defId: monster.defId,
      tier: monster.tier,
      x: monster.x,
      y: monster.y,
    }, melee));
    return;
  }

  // 祭壇詛咒帶來的經驗與裝備加成，與誓約合算並受同一組上限。
  const altarBonus = altarRewardBonus(this.altarCurses);

  // 角色局外 Base / Job EXP 累計（對齊 Iw.kill）
  if (!this.dead) {
    const script = this.waveState.script;
    const mobExp = monster.exp * (monster.elite ? 5 : 1);
    // 房間制按怪物面板原值累計角色經驗。菁英倍率仍適用於局內經驗寶石。
    const baseGain = this.config.roomTrial ? monster.exp :
      mobExp * (1 + (this.derived.ext['killExpBonus'] ?? 0) +
        (this.derived.ext['undeadExp'] && getMonsterAttributes(monster.defId)?.race === MonsterRace.Undead
          ? this.derived.ext['undeadExp'] : 0)) *
      script.charExpMult *
      (huntWithAltarBonus(this.config.hunt, altarBonus)?.rewards.exp ?? 1 + altarBonus) *
      levelDiffExpPenalty(this.charTrackBaseLevel, Math.max(script.dynamicLevel?.mobLevel ?? 0, script.mobLevels?.[monster.defId] ?? monster.def.level));
    this.charBaseExpGained += baseGain;

    const overCap = this.charJobProgress.level - this.charJobStageCap;
    const jobPenalty = overCap < 0 ? 1 : this.charJobDecay ** (overCap + 1);
    const jobGain = this.config.roomTrial ? 0 : baseGain * JOB_EXP_RATIO * (script.jobExpMult ?? 1) * jobPenalty;
    this.charJobExpGained += jobGain;
    if (script.jobCap !== undefined) this.advanceCharacterJob(jobGain);
    // 除錯事件只在作弊局或明確開啟時輸出，避免正常遊玩多餘的事件成本。
    if (this.cheat || this.config.debugEvents) {
      this.events.push({
        type: 'char_exp',
        defId: monster.defId,
        mobLevel: script.mobLevels?.[monster.defId] ?? monster.def.level,
        charLevel: this.charTrackBaseLevel,
        baseGain,
        jobGain,
      });
    }
  }

  // Tier 3 復仇觸發
  triggerTier3Revenge(
    monster,
    this.monsters,
    this.difficulty,
    this.waveState.script.stageTier,
    this.rng,
  );

  // 計算掉落物
  const elapsedSec = this.elapsedMs / 1000;
  const firstDropIndex = this.pickups.length;
  const dropRes = rollMonsterDeathDrops({
    roomTrial: this.config.roomTrial,
    hunt: huntWithAltarBonus(this.config.hunt, altarBonus),
    // 沒有狩獵獎勵表的模式，祭壇加成直接乘在掉落倍率上。
    lootBonus: hunterInstinctLootBonus(this.gearEffectState) + (this.config.hunt ? 0 : altarBonus),
    monster,
    stageId: this.waveState.script.stageId,
    ground: {
      bounds: this.mapBounds, playerX: this.playerX, playerY: this.playerY, pickups: this.pickups,
    },
    difficulty: this.difficulty,
    stageTier: this.waveState.script.stageTier,
    isStory: Boolean(this.config.isStory),
    noChest: this.config.roomTrial || this.pickups.some(p => !p.dead && p.cursed && p.guardIds?.includes(monster.id)),
    isSeason: this.waveState.script.isSeason,
    isArena: this.waveState.script.isArena,
    hasAliveGroupSibling,
    noEgg: this.noEgg,
    elapsedSec,
    lastMeatAtSec: this.lastMeatAtSec,
    playerHp: this.hp,
    playerMaxHp: this.stats.maxHp,
    discovery,
    // 兩張卡共用一次擲骰。首領分支不抽取額外經驗寶石。
    extraGemChance: this.stats.extraGemChance + (this.derived.ext['orcArcherChance'] &&
      getMonsterAttributes(monster.defId)?.race === MonsterRace.Demihuman ? this.derived.ext['orcArcherChance'] : 0),
    potionDropMult: this.stats.potionDropMult,
    zenyMult, fieldTable: table,
    exploration: table ? elixirBonus(this.runItemSlots, 'exploration') : 0,
    expandedContent: this.expandedContent,
    bossLootRules: this.bossLootRules,
    standaloneBalanceRules: this.config.standaloneBalanceRules,
    expansionGearRules: this.config.expansionGearRules,
    rng: this.rng,
    nextPickupId: () => this.nextEntityId++,
  });
  const route = this.waveState.fieldRoute;
  if (route && route.firstElite === monster.id) route.shardEarned = true;
  // 祭壇小王、寶箱守衛與邪惡箱在此地圖只由事件生成。死亡入口已排除重複擊殺。
  if (this.waveState.fieldRoute && ['toad', 'eclipse', 'mimic'].includes(monster.defId)) {
    this.pickups.push({
      id: this.nextEntityId++, kind: 'chest', x: monster.x, y: monster.y, value: 0,
      magnetizing: false, vacuum: false, dead: false,
    });
  }
  if (dropRes.droppedMeat) this.lastMeatAtSec = elapsedSec;
  // 地上的碎片是獎勵提示。擊殺時即入本局獎勵，續玩或拾取時不重複發放。
  for (const pickup of dropRes.pickups) {
    if (pickup.kind === BattlePickupKind.Ball && pickup.ballIndex !== undefined) this.lootBalls.push(pickup.ballIndex);
  }

  const death = {
    type: 'monster_die' as const,
    monsterId: monster.id,
    defId: monster.defId,
    tier: monster.tier,
    x: monster.x,
    y: monster.y,
  };
  if (this.pickups.length > firstDropIndex) {
    deathPickups.set(death, this.pickups.slice(firstDropIndex).map(toPublicPickupState));
  }
  this.events.push(atMeleeContact(death, melee));
  if (this.config.roomTrial) {
    // 先保留掉落演出的資料，再從地面移除本次金幣。沿用拾取流程處理加成及音效，
    // 確保寵物、接近拾取和清房回收都不會再次入帳。
    for (let index = this.pickups.length - 1; index >= firstDropIndex; index--) {
      const pickup = this.pickups[index]!;
      if (pickup.kind !== BattlePickupKind.Zeny) continue;
      this.pickups.splice(index, 1);
      this.collectPickup(pickup);
    }
  }
  // 沿用本次擊殺的座標。事件留給呈現端，只有通過死亡防重檢查的這一步能推進劇情。
  if (this.config.isStory) this.config.storyController?.defeated(death.defId, death);
}

/** 原作 Iw.addJob。這一局實得的職業經驗決定下次擊殺採用的門檻。 */
export function advanceCharacterJob(this: BattleMonsterDeath, gain: number): void {
  this.charJobProgress = grantExperience(this.charJobProgress, gain, this.charJobLimit, level => jobExperienceToNext(level, this.config.character));
}
