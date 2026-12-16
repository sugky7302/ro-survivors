import { getCardById } from '../cards/card.rules';
import { getEquipmentById } from '../equipment/equipment.rules';
import { RarityIndex } from '../items/item-identifiers';
import { getSkill } from '../skills/skills.rules';
import type { BattleDebugCommand as CheatCommand } from './debug-command';
import { getMonster } from '../monsters/monsters.rules';
import { MonsterTier } from '../monsters/monster.constants';
import { expRequiredForLevel } from '../combat/battle-constants';
import type { BattleTestMonsterSpec } from './battle-init';
import { createRuntimeSkillSlot } from '../skills/skill-executor';
import { createRuntimeMonster, pickSpawnPoint } from '../spawning/wave-spawner';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleTestActions = Pick<BattleSimulationContext,
  | 'addMonster' | 'cheat' | 'chestsOpened' | 'config' | 'dead' | 'difficulty' | 'elapsedMs'
  | 'endless' | 'events' | 'exp' | 'expNext' | 'gainRunExp' | 'healPlayer' | 'isRunSkillAllowed'
  | 'killMonster' | 'level' | 'lootCards' | 'lootGear' | 'mapBounds' | 'monsters' | 'nextEntityId'
  | 'openChestPicker' | 'openLevelPicker' | 'overflowRules' | 'pendingLevelUps' | 'playerX' | 'playerY'
  | 'recomputeStats' | 'rng' | 'rollCurrentChestChoices' | 'rollGear' | 'skillSlots' | 'skills'
  | 'spawnCheatMonster' | 'spawnTestMonster' | 'stats' | 'summary' | 'waveState' | 'zeny'
>;

/** 僅供整合測試於指定位置建立怪物並覆寫 elite / tier / isT3Unit / statuses（不影響正式遊戲）。 */
export function spawnTestMonster(this: BattleTestActions, spec: BattleTestMonsterSpec): number | null {
  const boss = this.waveState.script.bosses.find(({ id }) => id === spec.defId);
  const monster = createRuntimeMonster({
    id: this.nextEntityId++,
    defId: spec.defId,
    // 首領沿用續玩的關卡等級，一般測試怪保留指定的目錄傷害，避免套用波次倍率。
    ...(boss && { stats: boss.stats, script: this.waveState.script }),
    x: spec.x,
    y: spec.y,
    elapsedSec: this.elapsedMs / 1000,
    difficulty: this.difficulty,
    stageTier: this.waveState.script.stageTier,
    gemExpMult: this.waveState.script.gemExpMult,
    elite: Boolean(spec.elite),
    isT3Unit: Boolean(spec.isT3Unit),
  });
  if (!monster) return null;
  if (spec.tier) {
    (monster as { tier: typeof spec.tier }).tier = spec.tier;
  }
  if (typeof spec.hp === 'number' && spec.hp > 0) {
    monster.hp = spec.hp;
    monster.maxHp = spec.hp;
  }
  if (typeof spec.bornAtSec === 'number') {
    monster.bornAtSec = spec.bornAtSec;
  }
  if (spec.statuses) {
    Object.assign(monster.statuses, spec.statuses);
  }
  this.addMonster(monster);
  this.events.push({
    type: 'monster_spawn',
    monsterId: monster.id,
    defId: monster.defId,
    tier: monster.tier,
    elite: monster.elite,
    x: monster.x,
    y: monster.y,
  });
  return monster.id;
}

/** 執行局內命令。確認目標存在後才將本局標記為作弊局。 */
export function applyCheat(this: BattleTestActions, command: CheatCommand): string | null {
  if (this.summary || this.dead) return 'chat.command.unavailable';
  const boss = this.endless?.spec.bosses.at(-1)?.id ?? this.waveState.script.bosses.at(-1)?.id;
  if ((command.kind === 'spawn' && !getMonster(command.id)) ||
    (command.kind === 'boss' && (!boss || !getMonster(boss))) ||
    (command.kind === 'skill' && (!this.isRunSkillAllowed(command.id) || !getSkill(command.id))) ||
    (command.kind === 'item' && !command.knownMaterial && !getEquipmentById(command.id)) ||
    (command.kind === 'card' && !getCardById(command.amount))) return 'chat.command.unknownTarget';
  const previous = this.cheat;
  this.cheat = { ...previous, commands: [...new Set([...(previous?.commands ?? []), command.kind])] };
  switch (command.kind) {
    case 'lv':
      this.level = command.amount;
      this.expNext = expRequiredForLevel(this.level, this.config.earlyExpRules);
      this.exp = 0;
      this.recomputeStats(false);
      this.events.push({ type: 'level_up', level: this.level });
      break;
    case 'exp': this.gainRunExp(command.amount); break;
    case 'zeny': this.zeny = command.amount; break;
    case 'hp': this.healPlayer(this.stats.maxHp); break;
    case 'god': this.cheat = { ...this.cheat, god: !previous?.god }; break;
    case 'kill':
      for (const monster of [...this.monsters]) if (!monster.dead) this.killMonster(monster, true);
      break;
    case 'boss': this.spawnCheatMonster(boss!, 1, 'boss'); break;
    case 'spawn': this.spawnCheatMonster(command.id, command.count, command.variant); break;
    case 'skill': {
      const slot = this.skills.find(skill => skill.id === command.id) ?? createRuntimeSkillSlot(command.id, false);
      if (!this.skills.includes(slot)) {
        this.skills.push(slot);
        this.skillSlots.push(command.id);
      }
      slot.level = command.level;
      break;
    }
    case 'item':
      if (!getEquipmentById(command.id)) {
        const materials = this.cheat.materials ?? {};
        this.cheat = { ...this.cheat, materials: { ...materials, [command.id]: (materials[command.id] ?? 0) + command.count } };
        break;
      }
      for (let index = 0; index < command.count; index++) {
        this.lootGear.push(this.rollGear(`cheat-${this.nextEntityId++}`, command.id, command.quality ?? RarityIndex.Common, true));
      }
      break;
    case 'card': this.lootCards.push(command.amount); break;
    case 'stat':
      this.cheat = { ...this.cheat, attributes: { ...previous?.attributes, [command.stat]: command.amount } };
      this.recomputeStats(false);
      break;
    case 'time': this.elapsedMs = command.amount * 1000; break;
    case 'speed': this.cheat = { ...this.cheat, speed: command.amount }; break;
    case 'levelup':
      this.level += 1;
      this.exp = 0;
      this.expNext = expRequiredForLevel(this.level, this.config.earlyExpRules);
      this.pendingLevelUps += 1;
      this.recomputeStats(false);
      this.events.push({ type: 'level_up', level: this.level });
      this.openLevelPicker('level');
      break;
    case 'chest': {
      const choices = this.rollCurrentChestChoices();
      if (choices.length) {
        this.chestsOpened += 1;
        this.events.push({ type: 'chest_open' });
        this.openChestPicker(choices, 0);
      } else this.gainRunExp(30);
      break;
    }
    case 'crit': case 'double':
      this.cheat = { ...this.cheat, [command.kind]: command.amount / 100 };
      this.overflowRules = true;
      this.recomputeStats(false);
      break;
  }
  return null;
}

/** 在玩家附近的可行走位置生成指定怪物。 */
export function spawnCheatMonster(this: BattleTestActions, id: string, count: number, variant?: 'elite' | 'boss'): void {
  for (let index = 0; index < count; index++) {
    const point = pickSpawnPoint(this.playerX, this.playerY, this.mapBounds, 135, 310, this.rng);
    this.spawnTestMonster({ defId: id, ...point, elite: variant === 'elite',
      ...(variant === 'boss' && { tier: MonsterTier.Mvp }) });
  }
}
