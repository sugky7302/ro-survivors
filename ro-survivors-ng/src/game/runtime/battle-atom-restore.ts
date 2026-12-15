import { skillAtomSnapshotSchema } from '../skills/skill-atom-snapshot';
import { restorePyramidMonster } from '../saves/run-session/pyramid-snapshot';
import type { DamageNumberSeries } from '../events/combat';
import { isTideElite } from '../bosses/deep_tide_rift/encounter';
import { isShamanCaster, createRuntimeMonster } from '../spawning/wave-spawner';
import type { ProjectileCarry } from './battle-runtime-state';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleAtomRestore = Pick<BattleSimulationContext,
  | 'addMonster' | 'aimX' | 'aimY' | 'atomHost' | 'bossAttacks' | 'config' | 'difficulty' | 'elapsedMs'
  | 'endless' | 'facingX' | 'facingY' | 'monsters' | 'monstersById' | 'projectiles' | 'skillAtomsRules'
  | 'waveState' | 'zones'
>;

/** 先恢復穩定 ID，再恢復既有優先序、傷害預留及一次施放共用的浮字身分。 */
export function restoreSkillAtoms(this: BattleAtomRestore, saved: import('zod').infer<typeof skillAtomSnapshotSchema>): void {
  this.facingX = saved.facingX;
  this.facingY = saved.facingY;
  this.aimX = saved.aimX;
  this.aimY = saved.aimY;
  this.waveState.spawnAcc = saved.spawnAcc;
  this.waveState.mvpClearUntilSec = saved.mvpClearUntilSec;
  if (saved.nextHordeAtSec !== undefined) this.waveState.nextHordeAtSec = saved.nextHordeAtSec;
  for (const { combat, bossTree, ...unit } of saved.monsters) {
    const existing = this.monstersById.get(unit.id);
    if (existing && existing.defId !== unit.defId) continue;
    const monster = existing ?? createRuntimeMonster({
      ...unit, script: this.waveState.script, elapsedSec: unit.bornAtSec, difficulty: this.difficulty,
      stageTier: this.waveState.script.stageTier, gemExpMult: this.waveState.script.gemExpMult,
    });
    if (!monster) continue;
    Object.assign(monster, unit);
    restorePyramidMonster(monster, combat);
    if (!existing) this.addMonster(monster);
    if (bossTree && (isTideElite(monster) || isShamanCaster(monster))) {
      this.bossAttacks.restoreTree(monster, bossTree, this.elapsedMs,
        this.config.isStory || this.endless ? undefined : this.waveState.script.stageId, Boolean(this.endless));
    }
  }
  this.monsters.sort((a, b) => a.id - b.id);
  this.zones.push(...saved.zones);
  if (this.skillAtomsRules && this.skillAtomsRules >= 2) {
    for (const { hitIds, carry, ...fields } of saved.projectiles ?? []) {
      const targets: ProjectileCarry['targets'] = new Map();
      for (const { id, x, y } of carry?.targets ?? []) {
        const monster = this.monstersById.get(id);
        if (monster) targets.set(monster, { x, y });
      }
      this.projectiles.push({ ...fields, owner: 'player', skillAtom: true, hitIds: new Set(hitIds),
        carry: carry && { kind: carry.kind, multiplier: carry.multiplier, targets } });
    }
  }
  const groups = new Map<number, DamageNumberSeries>();
  for (const { delayMs, atom, seriesGroup } of saved.tasks) {
    if (atom.kind === 'projectile') {
      if (this.skillAtomsRules && this.skillAtomsRules >= 2) this.atomHost.schedule(delayMs, atom);
      continue;
    }
    if (!('source' in atom)) {
      if (this.skillAtomsRules === 4) {
        const series = atom.kind === 'hitFeedback' ? atom.event.numberSeries : undefined;
        const shared = seriesGroup === undefined ? series : groups.get(seriesGroup) ?? series;
        if (seriesGroup !== undefined && shared) groups.set(seriesGroup, shared);
        this.atomHost.schedule(delayMs, atom.kind === 'hitFeedback' && shared
          ? { ...atom, event: { ...atom.event, numberSeries: shared } } : atom);
      }
      continue;
    }
    const source = atom.source;
    if (seriesGroup !== undefined && source.series) {
      const previous = groups.get(seriesGroup) ?? source.series;
      groups.set(seriesGroup, previous);
      source.series = previous;
    }
    if (atom.kind === 'impact' && atom.reservation !== undefined) this.atomHost.reserve(atom.aim.id, atom.reservation);
    this.atomHost.schedule(delayMs, atom);
  }
}
