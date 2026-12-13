import { TOWER_RULES } from '../modes/endless-tower/floors.rules';
import { TowerKillKind } from '../modes/endless-tower/tower.types';
import { clearEndlessFloor, resumeEndlessAfterPick, type MutableEndlessState } from '../modes/endless-tower/endless-tower';
import { createMulberry32 } from '@engine';
import { towerFloorCardSeed } from '../modes/endless-tower/tower-seed';
import { createPickerState } from '../progression/picker-system';
import { createRuntimeMonster, pickSpawnPoint } from '../spawning/wave-spawner';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleEndless = Pick<BattleSimulationContext,
  | 'addMonster' | 'banishedIds' | 'completeEndlessFloor' | 'dead' | 'difficulty' | 'elapsedMs'
  | 'endless' | 'events' | 'finishBattle' | 'focusedIds' | 'hp' | 'level' | 'mapBounds' | 'monsters'
  | 'monstersById' | 'nextEntityId' | 'pendingPicker' | 'perksLeft' | 'phase' | 'playerX' | 'playerY'
  | 'recomputeStats' | 'rng' | 'rollCurrentLevelChoices' | 'seed' | 'spawnEndlessMonster' | 'startEndlessFloor'
  | 'stats'
>;

/** 推進無盡之塔樓層狀態機：intro/rest -> fight -> clear/fail -> 樓層選卡 -> 下一層與主題切換（對齊 bundle Xz）。 */
export function tickEndless(this: BattleEndless, dtMs: number, dtSec: number): void {
  const endless = this.endless;
  if (!endless || endless.state === 'done' || endless.state === 'pick') return;

  if (endless.combo > 0) {
    endless.comboLeftMs -= dtMs;
    if (endless.comboLeftMs <= 0) {
      endless.combo = 0;
      endless.comboLeftMs = 0;
    }
  }

  if (endless.state === 'intro' || endless.state === 'rest') {
    endless.leftMs -= dtMs;
    if (endless.leftMs <= 0) {
      this.startEndlessFloor(endless);
    }
    return;
  }

  const spec = endless.spec;
  // 1.5 秒後依序生成樓層頭目
  if (
    endless.bossesSpawned < spec.bosses.length &&
    endless.leftMs <= (spec.seconds - spec.bossSpawnAfterSeconds) * 1000
  ) {
    const bossSpec = spec.bosses[endless.bossesSpawned]!;
    const angle = (endless.bossesSpawned / Math.max(1, spec.bosses.length)) * Math.PI * 2 + this.rng() * 0.5;
    const dist = 360;
    const x = Math.max(64, Math.min(this.mapBounds.width - 64, this.playerX + Math.cos(angle) * dist));
    const y = Math.max(64, Math.min(this.mapBounds.height - 64, this.playerY + Math.sin(angle) * dist));
    this.spawnEndlessMonster(endless, bossSpec.id, bossSpec.kind, bossSpec.hp, bossSpec.damage, bossSpec.speedMultiplier, x, y);
    endless.bossesSpawned += 1;
  }

  // 一般怪生成（依樓層主題池 Ps/hA 與 perSecond）
  endless.leftMs -= dtMs;
  if (spec.perSecond > 0 && spec.pool.length > 0) {
    endless.spawnAcc = Math.min(3, endless.spawnAcc + dtSec * spec.perSecond);
    let alive = this.monsters.reduce((n, m) => n + (m.dead ? 0 : 1), 0);
    while (endless.spawnAcc >= 1 && alive < spec.maximumAlive) {
      endless.spawnAcc -= 1;
      const defId = spec.pool[Math.min(spec.pool.length - 1, Math.floor(this.rng() * spec.pool.length))]!;
      const pt = pickSpawnPoint(this.playerX, this.playerY, this.mapBounds, 320, 560, this.rng);
      this.spawnEndlessMonster(endless, defId, 'mob', spec.targetMonsterHp, spec.targetMonsterDamage, 1, pt.x, pt.y);
      alive += 1;
    }
  }

  const bossRemaining =
    endless.bossesSpawned < spec.bosses.length ||
    endless.bossIds.some((id) => this.monsters.some((m) => m.id === id && !m.dead));

  if (spec.mvp && !bossRemaining) {
    this.completeEndlessFloor(endless);
    return;
  }

  if (endless.leftMs <= 0) {
    if (bossRemaining) {
      endless.failedReason = 'boss';
      endless.state = 'done';
      endless.announcementKey = 'battle.announcement.theBossesAreStillAliveRunOver';
      this.finishBattle(false, false);
    } else if (endless.floorScore < endless.quota) {
      endless.failedReason = 'quota';
      endless.state = 'done';
      endless.announcementKey = 'battle.announcement.youDidnTReachTheFloorPointsRunOver';
      this.finishBattle(false, false);
    } else {
      this.completeEndlessFloor(endless);
    }
  }
}

/** 初始化新樓層的無盡之塔戰況。 */
export function startEndlessFloor(this: BattleEndless, endless: MutableEndlessState): void {
  const spec = endless.spec;
  endless.state = 'fight';
  endless.leftMs = spec.seconds * 1000;
  endless.spawnAcc = 0;
  endless.bossesSpawned = 0;
  endless.bossIds = [];
  endless.counted.clear();
  endless.floorScore = 0;
  endless.quota = spec.minimumScore;
  if (spec.mvp && spec.bosses[0]) {
    endless.announcementKey = 'battle.announcement.floorNMvpNameHasAppeared';
    endless.announcementArgs = { n: spec.floor, name: spec.bosses[0].id };
  } else if (spec.bosses.length > 0) {
    endless.announcementKey = 'battle.announcement.floorNBossesIncoming';
    endless.announcementArgs = { n: spec.floor };
  } else {
    endless.announcementKey = 'battle.announcement.floorN';
    endless.announcementArgs = { n: spec.floor };
  }
}

/** 建立當前樓層需要的怪物。 */
export function spawnEndlessMonster(
  this: BattleEndless,
  endless: MutableEndlessState,
    defId: string,
    kind: TowerKillKind,
    targetHp: number,
    targetDamage: number,
    speedMult: number,
    x: number,
    y: number,
  ): void {
  const monster = createRuntimeMonster({
    id: this.nextEntityId++,
    defId,
    x,
    y,
    elapsedSec: this.elapsedMs / 1000,
    difficulty: this.difficulty,
    stageTier: 1,
    gemExpMult: 0,
    elite: false,
    speedMult,
  });
  if (!monster) return;
  const hp = Math.max(1, Math.round(targetHp));
  const dmg = Math.max(1, targetDamage);
  monster.hp = hp;
  monster.maxHp = hp;
  monster.baseDamage = dmg;
  monster.damage = dmg;
  this.addMonster(monster);
  endless.counted.set(monster.id, kind);
  if (kind !== TowerKillKind.Mob) {
    endless.bossIds.push(monster.id);
    this.events.push({ type: 'boss_announce', defId: monster.defId, tier: kind, x, y });
  }
  this.events.push({
    type: 'monster_spawn',
    monsterId: monster.id,
    defId: monster.defId,
    tier: monster.tier,
    elite: false,
    x,
    y,
  });
}

/** 完成樓層，並準備獎勵或後續樓層。 */
export function completeEndlessFloor(this: BattleEndless, endless: MutableEndlessState): void {
  const res = clearEndlessFloor(endless);
  // 過層清怪並回復 25% 最大生命（對齊 bundle Uz = 0.25）
  this.monsters.length = 0;
  this.monstersById.clear();
  const heal = Math.round(this.stats.maxHp * TOWER_RULES.healAfterFloor);
  if (heal > 0 && !this.dead) {
    this.hp = Math.min(this.stats.maxHp, this.hp + heal);
    this.events.push({ type: 'heal', x: this.playerX, y: this.playerY, amount: heal });
  }
  this.events.push({ type: 'tower_floor_clear', floor: res.clearedFloor, points: res.points });

  if (res.completedAll) {
    this.finishBattle(true, false);
    return;
  }

  // 過層發放 1 次樓層選卡，選完後切入 5 秒休息期並觸發新區塊主題事件
  this.level += 1;
  this.recomputeStats(false);
  // 原作 offerCard：樓層模式（preset/floors）以固定種子抽卡（seed ^ Math.imul(floor, 2654435761)）。
  const choices = endless.floors
    ? this.rollCurrentLevelChoices(createMulberry32(towerFloorCardSeed(this.seed, res.nextFloor ?? res.clearedFloor + 1)))
    : this.rollCurrentLevelChoices();
  if (choices.length > 0) {
    this.pendingPicker = createPickerState({
      source: 'deity',
      level: res.nextFloor,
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
  } else {
    const themeEvent = resumeEndlessAfterPick(endless);
    if (themeEvent) {
      this.events.push({ type: 'tower_theme', block: themeEvent.block, themeId: themeEvent.themeId });
    }
  }
}
