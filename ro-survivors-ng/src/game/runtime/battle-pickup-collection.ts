import { fieldTable } from '../difficulty/hunt-rewards';
import { createMulberry32 } from '@engine';
import type { GearInstance } from '../inventory/account-stash';
import { RarityIndex } from '../items/item-identifiers';
import { PetSignatureKind } from '../pets/pet-signature.constants';
import { GEM_PICKUP_SFX, ZENY_PICKUP_SFX } from '../events/battle-sound-cues';
import type { RuntimeBattlePet } from '../pets/battle-pet';
import { PET_SPEECH, type PetSpeechEvent } from '../pets/pet-speech';
import { battleChestCost, expRequiredForLevel } from '../combat/battle-constants';
import { BattlePhase } from './battle-input';
import { BattlePickupKind } from '../events/loot';
import { pickupEventSource } from '../events/loot-presentation';
import type { BattleEvent } from '../events/battle-event';
import type { BattlePickerChoice } from '../progression/picker-state';
import { type RuntimePickup, rollDroppedGearInstance } from '../loot/loot-system';
import { CURSED_CHEST_GUARDS, CURSED_CHEST_QUALITY_BONUS } from '../combat/battle-constants';
import { createRuntimeMonster } from '../spawning/wave-spawner';
import { getMonster } from '../monsters/monsters.rules';
import { createPickerState } from '../progression/picker-system';
import { coinMagnetExtraZeny, hoardGemMultiplier } from '../equipment/gear-effects/gear-effect-runtime';
import { fieldDropDiscovery } from '../characters/stats/expedition-stats';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattlePickupCollection = Pick<BattleSimulationContext,
  | 'firstRun'
  | 'addMonster' | 'difficulty' | 'getSpawnDifficulty' | 'monsters' | 'pendingChestBoost' | 'addOrRefreshBuff' | 'affixPoolRules' | 'affixTierRules' | 'applyMonsterSlow' | 'banishedIds'
  | 'bankedChestCosts' | 'bankedLevels' | 'buildSkillHost' | 'canCollectMeat' | 'chestsOpened'
  | 'config' | 'dead' | 'elapsedMs' | 'events' | 'exp' | 'expNext' | 'focusedIds' | 'gainRunExp'
  | 'getBuffSnapshot' | 'getChestCost' | 'healPlayer' | 'hp' | 'isBankMode' | 'level' | 'lootCards'
  | 'lootEggs' | 'lootGear' | 'lootJewels' | 'nextChestMessageAtMs' | 'nextEntityId' | 'openChestPicker'
  | 'openLevelPicker' | 'pendingChestCost' | 'pendingLevelUps' | 'pendingPicker' | 'perksLeft'
  | 'phase' | 'pickups' | 'playerX' | 'playerY' | 'recomputeStats' | 'rng' | 'rollCurrentChestChoices'
  | 'rollGear' | 'shield' | 'skillLevelAffixRules' | 'gearEffectRules' | 'gearEffectIds' | 'gearEffectState' | 'stats' | 'waveState' | 'zeny'
>;

/** 使用本局階級與詞綴版本產生裝備。測試指令可指定固定品質。 */
export function rollGear(this: BattlePickupCollection, uid: string, itemId: number, quality: number, fixedQuality = false): GearInstance {
  const table = this.config.hunt || this.waveState.fieldRoute ? fieldTable(this.config.hunt?.selection.level) : undefined;
  const fieldBase = table === 4 ? 3 : table;
  return rollDroppedGearInstance({
    uid, itemId, quality, fixedQuality, fieldBase,
    discovery: fieldDropDiscovery(this.stats, table ? this.config.fieldDiscoveryRules : undefined).total,
    tier: this.waveState.script.stageTier,
    itemLevel: Math.max(1, this.level),
    affixPoolRules: this.affixPoolRules,
    skillLevelAffixRules: this.skillLevelAffixRules ? 1 : undefined,
    ...(this.affixTierRules && { affixTierRules: 1 as const }),
    ...(this.gearEffectRules && { gearEffectRules: this.gearEffectRules }),
    // 裝備品質會影響詞綴數量。獨立抽取以免尋寶率影響下一次卡片判定。
    rng: fieldBase ? createMulberry32(((this.config.seed ?? 0) ^ Math.imul(this.nextEntityId, 2654435761)) >>> 0) : this.rng,
  });
}

/** 將有效的寵物發言排入場景事件。 */
export function emitPetSpeech(this: BattlePickupCollection, speech: PetSpeechEvent): void {
  this.events.push({
    type: 'speech',
    x: this.playerX - 30,
    y: this.playerY + 10,
    textKey: speech.textKey,
    emote: speech.emote,
    ...(speech.sound ? { sound: speech.sound } : {}),
    durationMs: PET_SPEECH.bubbleDurationMs,
    fadeMs: PET_SPEECH.bubbleFadeMs,
  });
}

/** 依本局的經驗曲線結算升級與選卡，允許同一次拾取跨越多個等級。 */
export function gainRunExp(this: BattlePickupCollection, rawExp: number): void {
  if (rawExp <= 0 || this.dead) return;
  this.exp += rawExp * this.stats.expMult;

  let levelsGained = 0;
  while (this.exp >= this.expNext) {
    this.exp -= this.expNext;
    this.level += 1;
    this.expNext = expRequiredForLevel(this.level, this.config.earlyExpRules);
    this.pendingLevelUps += 1;
    levelsGained += 1;
    this.events.push({ type: 'level_up', level: this.level });
    // 原作 leveledUp：H.play("levelup", .6)
    this.events.push({ type: 'sfx', sound: 'levelup', volume: 0.6 });
  }

  if (levelsGained > 0) {
    this.recomputeStats(false);
    this.healPlayer(this.stats.maxHp * this.stats.levelUpHeal * levelsGained);
    if (this.isBankMode()) {
      this.bankedLevels += levelsGained;
    } else if (this.phase === BattlePhase.Running) {
      this.openLevelPicker('level');
    }
  }
}

/** 讀取依關卡、已開箱數與目前折扣計算的價格。 */
export function getChestCost(this: BattlePickupCollection): number {
  return battleChestCost(this.waveState.script.stageId, this.chestsOpened, this.stats.chestDiscount);
}

/** 守衛要能追擊玩家並造成近戰傷害。 */
function canGuardChest(def: { readonly speed: number; readonly damage: number; readonly ranged?: unknown }): boolean {
  return def.speed > 0 && def.damage > 0;
}

/** 詛咒寶箱第一次被碰到時，在寶箱周圍召喚守衛精英，並記下他們的 ID。 */
function summonCursedGuards(this: BattlePickupCollection, chest: RuntimePickup): void {
  const script = this.waveState.script;
  // 優先沿用場上會移動且有傷害的怪物種類，沒有時用關卡的精英種類。
  // 蛹、蛋、圖騰、植物等不會動或傷害為零，守衛不能用它們。
  const source = this.monsters.find(m => !m.dead && !m.elite && m.tier === 'normal' && canGuardChest(m.def));
  const eliteDef = script.eliteMonsterId ? getMonster(script.eliteMonsterId) : undefined;
  const defId = source?.defId ?? (eliteDef && canGuardChest(eliteDef) ? eliteDef.id : 'poring');
  chest.guardIds = [];
  for (let i = 0; i < CURSED_CHEST_GUARDS; i++) {
    const angle = (Math.PI * 2 * i) / CURSED_CHEST_GUARDS;
    const guard = createRuntimeMonster({
      id: this.nextEntityId++, defId, x: chest.x + Math.cos(angle) * 90, y: chest.y + Math.sin(angle) * 90,
      elapsedSec: this.elapsedMs / 1000, difficulty: this.getSpawnDifficulty(), stageTier: script.stageTier,
      gemExpMult: script.gemExpMult, script, elite: true,
    });
    if (!guard) continue;
    this.addMonster(guard);
    chest.guardIds.push(guard.id);
    this.events.push({
      type: 'monster_spawn', monsterId: guard.id, defId: guard.defId, tier: guard.tier, elite: guard.elite, x: guard.x, y: guard.y,
    });
  }
  this.events.push({ type: 'loot_message', key: 'battle.cursedChest.summoned' });
}

/** 接觸寶箱時重新確認資格。只有開啟或存入成功才移除地面寶箱。詛咒寶箱要先打倒守衛。 */
export function tryOpenChest(this: BattlePickupCollection, chest?: RuntimePickup): boolean {
  const previous = this.events.length;
  const opened = resolveChestPickup.call(this, chest);
  if (chest) linkPickupEvents(this.events, previous, chest);
  return opened;
}

/** 依目前的花費、守衛和選卡規則處理開箱。 */
function resolveChestPickup(this: BattlePickupCollection, chest?: RuntimePickup): boolean {
  if (this.phase !== BattlePhase.Running) return false;
  if (chest?.cursed) {
    if (!chest.guardIds) {
      summonCursedGuards.call(this, chest);
      return false;
    }
    if (this.monsters.some(m => !m.dead && chest.guardIds!.includes(m.id))) {
      if (this.elapsedMs >= this.nextChestMessageAtMs) {
        this.events.push({ type: 'loot_message', key: 'battle.cursedChest.guarded' });
        this.nextChestMessageAtMs = this.elapsedMs + 2500;
      }
      return false;
    }
  }
  if (chest && this.firstRun?.prize === chest.id) {
    const choices = this.rollCurrentChestChoices();
    this.firstRun.prize = undefined;
    this.events.push({ type: 'chest_open' });
    if (choices.length) this.openChestPicker(choices, 0);
    else this.gainRunExp(30);
    return true;
  }
  const cost = this.getChestCost();
  if (this.zeny < cost) {
    if (this.elapsedMs >= this.nextChestMessageAtMs) {
      this.events.push({ type: 'chest_insufficient_zeny', have: this.zeny, cost });
      this.nextChestMessageAtMs = this.elapsedMs + 2500;
    }
    return false;
  }

  const banking = this.isBankMode();
  // 原作在一般模式先擲出內容。所有選項用盡時只給經驗，不收費或提高下次價格。
  this.pendingChestBoost = chest?.cursed ? CURSED_CHEST_QUALITY_BONUS : 0;
  const choices = banking ? [] : this.rollCurrentChestChoices();
  if (!banking && choices.length === 0) {
    this.events.push({ type: 'chest_open' });
    this.gainRunExp(30);
    return true;
  }

  const free = this.rng() < this.stats.freeChest;
  const paid = free ? 0 : cost;
  this.zeny -= paid;
  this.chestsOpened += 1;
  this.events.push({ type: 'chest_open' });
  if (banking) {
    this.bankedChestCosts.push(paid);
    this.events.push(
      { type: 'sfx', sound: 'ef_coin', volume: 0.5 },
      { type: 'loot_message', key: free ? 'battle.ui.freeChestBanked' : 'battle.ui.chestBanked' },
    );
  } else {
    if (free) this.events.push({ type: 'loot_message', key: 'battle.ui.freeChest' });
    this.openChestPicker(choices, paid);
  }
  return true;
}

/** 顯示已結算費用的寶箱選項。保留費用供選單與續玩快照使用。 */
export function openChestPicker(this: BattlePickupCollection, choices: BattlePickerChoice[], paid: number): void {
  this.pendingChestCost = paid;
  this.events.push({ type: 'sfx', sound: 'ef_coin', volume: 0.5 });
  this.pendingPicker = createPickerState({
    source: 'chest',
    chestCost: paid,
    choices,
    rerollsLeft: this.perksLeft.reroll,
    rerollCardsLeft: this.perksLeft.reroll_card,
    banishesLeft: this.perksLeft.banish,
    banishUpsLeft: this.perksLeft.banish_up,
    focusesLeft: this.perksLeft.focus,
    focusedIds: this.focusedIds,
    banishedIds: this.banishedIds,
  });
  this.phase = 'picker';
}

/** 以小幅定期效果支援角色。無有效目標時保留專屬技能冷卻。 */
export function castPetSignature(this: BattlePickupCollection, pet: RuntimeBattlePet): boolean {
  const { kind, value, duration, element } = pet.signature;
  const host = this.buildSkillHost(this.getBuffSnapshot());
  let x = this.playerX;
  let y = this.playerY;
  if (kind === PetSignatureKind.Heal) {
    if (this.hp >= this.stats.maxHp) return false;
    this.healPlayer(Math.max(1, Math.round(this.stats.maxHp * value)));
  } else if (kind === PetSignatureKind.Shield) {
    const shield = Math.max(1, Math.round(this.stats.maxHp * value));
    if (this.shield >= shield) return false;
    host.grantShield(shield);
  } else if (kind === PetSignatureKind.Speed) {
    this.addOrRefreshBuff('speed', value, (duration ?? 3) * 1000);
  } else {
    const target = host.findNearestEnemy(240);
    if (!target) return false;
    x = target.x;
    y = target.y;
    if (kind === PetSignatureKind.Slow) {
      this.applyMonsterSlow(target.id, value, duration ?? 3);
    } else {
      host.dealDirectDamage({
        targetId: target.id, skillId: 'pet.training.damage', rawDamage: value,
        isBasic: false, element: element ?? 'neutral', fromX: pet.x, fromY: pet.y,
      });
    }
  }
  const fx = kind === PetSignatureKind.Damage ? 'str_firehit1' : kind === PetSignatureKind.Slow ? 'str_freeze' : 'str_holyhit';
  this.events.push({ type: 'fx', x, y, radius: 24, fx, strKey: fx, durationMs: 400 });
  return true;
}

/** 依局內規則及即時 HP 判斷是否需要地上的肉。 */
export function canCollectMeat(this: BattlePickupCollection): boolean {
  return this.config.meatPickupRules === false || this.hp < this.stats.maxHp;
}

/** 發放尚未結算的地面獎勵。節慶球在擊殺時已列入本局獎勵。 */
export function collectPickup(this: BattlePickupCollection, p: RuntimePickup, silent = false): void {
  if (p.kind === BattlePickupKind.Meat && !this.canCollectMeat()) return;
  const previous = this.events.length;
  this.events.push({
    type: 'pickup',
    kind: p.kind,
    x: p.x,
    y: p.y,
    value: p.value,
    itemId: p.itemId,
  });

  switch (p.kind) {
    case BattlePickupKind.Gem: {
      if (this.firstRun) {
        this.firstRun.gems++;
        if (this.firstRun.manual) this.firstRun.charge = Math.min(this.firstRun.waves ? this.firstRun.capacity : 2, this.firstRun.charge + 1);
      }
      // 先套用本局的囤積倍率，再交由結晶經驗流程結算。
      const gemMult = hoardGemMultiplier(this.gearEffectState, this.gearEffectIds, this.gearEffectRules || 1);
      this.gainRunExp(p.value * gemMult);
      if (!silent) this.events.push({ type: 'sfx', ...GEM_PICKUP_SFX });
      break;
    }
    case BattlePickupKind.Magnet:
      for (const pickup of this.pickups) {
        if (pickup.dead || pickup.kind === BattlePickupKind.Magnet || pickup.kind === BattlePickupKind.Meat) continue;
        pickup.magnetizing = pickup.vacuum = true;
      }
      this.events.push({ type: 'sfx', sound: 'ef_blessing', volume: 0.5 });
      break;
    case BattlePickupKind.Meat:
      this.healPlayer(p.value * this.stats.potionMult);
      // 原作 collect meat：H.play("heal", .4)
      this.events.push({ type: 'sfx', sound: 'heal', volume: 0.4 });
      break;
    case BattlePickupKind.Zeny: {
      // 金幣磁石：20% 機率額外 +1。沒有這個效果時不消耗亂數，維持舊紀錄序列。
      const extra = this.gearEffectIds.includes('coin_magnet')
        ? coinMagnetExtraZeny(this.gearEffectState, this.gearEffectIds, this.rng()) : 0;
      this.zeny += p.value + extra;
      this.events.push({ type: 'sfx', ...ZENY_PICKUP_SFX });
      break;
    }
    case BattlePickupKind.Gear:
      this.events.push({ type: 'sfx', sound: 'ef_angelus', volume: 0.35, limit: 2 });
      if (p.itemId !== undefined) {
        const gear = this.rollGear(`drop_${this.waveState.script.stageId}_${this.nextEntityId++}`, p.itemId, p.quality ?? RarityIndex.Common);
        this.lootGear.push(gear);
        if (!silent) {
          this.events.push({
            type: 'drop_reveal',
            id: gear.uid,
            kind: 'gear',
            itemId: gear.itemId,
            quality: gear.quality ?? 0,
            tier: gear.tier,
            affixes: gear.affixes,
            ...(gear.affixPoolRules && { affixPoolRules: gear.affixPoolRules }),
          });
        }
      }
      break;
    case BattlePickupKind.Card:
      this.events.push({ type: 'sfx', sound: 'ef_angelus', volume: 0.35, limit: 2 });
      if (p.itemId !== undefined) {
        this.lootCards.push(p.itemId);
        if (!silent) {
          this.events.push({
            type: 'drop_reveal',
            id: `card_${p.id}`,
            kind: 'card',
            itemId: p.itemId,
            quality: Math.max(0, p.quality ?? 0),
          });
        }
      }
      break;
    case BattlePickupKind.Egg:
      this.events.push({ type: 'sfx', sound: 'ef_angelus', volume: 0.35, limit: 2 });
      if (p.itemId !== undefined) {
        this.lootEggs.push(p.itemId);
        if (!silent) {
          this.events.push({
            type: 'drop_reveal',
            id: `egg_${p.id}`,
            kind: 'egg',
            itemId: p.itemId,
            quality: Math.max(0, p.quality ?? 0),
          });
        }
      }
      break;
    case BattlePickupKind.Ball:
      if (!silent) this.events.push({ type: 'sfx', sound: 'bs_refinesuccess', volume: 0.5 });
      break;
    default:
      break;
  }
  linkPickupEvents(this.events, previous, p);
}

/** 保留原始事件順序，讓呈現層辨識同一件地上物衍生的所有回饋。 */
function linkPickupEvents(events: BattleEvent[], start: number, pickup: RuntimePickup): void {
  for (let index = start; index < events.length; index++) {
    pickupEventSource.set(events[index]!, pickup.id);
  }
}
