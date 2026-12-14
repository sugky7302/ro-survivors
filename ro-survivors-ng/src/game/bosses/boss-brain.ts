import { ActionTimeline } from '@engine';
import { acceptsTimelineEvent } from '../monsters/boss-timeline';
import { bossTreeDefinition } from '../monsters/boss-trees.catalog';
import { MONSTER_SUMMON_SPECS, type MonsterSummonSpec } from '../monsters/monster-behaviors.rules';
import type { BossProgram, BossTimelineStep, BossTreeDefinition, BossTreePhase } from '../monsters/boss-trees.schema';
import type { RuntimeMonster } from '../spawning/wave-spawner';
import { BossTree, BossTreeState, compileDirectSelector, type DirectTreeSelector } from './behavior-tree';
import type { TreeBinding, CompiledSelector, Brain, BossBattleState } from './boss-state';

/** 載入後可重用的樹索引、模式及技能。 */
interface RegisteredBossTree {
  readonly definition: BossTreeDefinition;
  readonly tree: BossTree;
  readonly selector?: DirectTreeSelector;
  readonly timelines: TreeBinding['timelines'];
  readonly programs: ReadonlyMap<string, BossProgram>;
  readonly summon?: MonsterSummonSpec;
}

const registeredTrees = new Map<string, RegisteredBossTree>();
export const noPhases: readonly BossTreePhase[] = [];

/** 取得首領在目前場地所用的行為樹。 */
export function registeredTree(id: string, fieldStageId?: string): RegisteredBossTree | undefined {
  const definition = bossTreeDefinition(id);
  if (!definition || (definition.fieldStageId !== undefined && definition.fieldStageId !== fieldStageId)) return;
  const cached = registeredTrees.get(id);
  if (cached) return cached;
  const timelines = new Map<string, ActionTimeline<BossTimelineStep>>();
  for (const program of definition.attacks) {
    if (program.root.type === 'Timeline') {
      timelines.set(program.id, new ActionTimeline(program.root.steps, acceptsTimelineEvent));
    }
  }
  const tree = {
    timelines: timelines.size ? timelines : undefined,
    definition, tree: new BossTree(definition.root), selector: compileDirectSelector(definition.root),
    programs: new Map(definition.attacks.map((program) => [program.id, program])),
    summon: MONSTER_SUMMON_SPECS.find(({ bossId }) => bossId === id),
  };
  registeredTrees.set(id, tree);
  return tree;
}

/** 依原有順序過濾招式並初始化冷卻。 */
export function createBrain(
  battle: Pick<BossBattleState, 'rng'>,
  monster: RuntimeMonster, now: number, allowSummons: boolean, endless: boolean, allowFieldOnlyAttacks: boolean, tier3 = false,
  fieldStageId?: string,
): Brain {
  const registered = registeredTree(monster.defId, fieldStageId);
  const attacks = registered?.definition.attacks.filter((attack) =>
    (tier3 || !attack.tier3) && (allowSummons || !attack.summon) && (allowFieldOnlyAttacks || !attack.fieldOnly)
    && (!attack.fieldStageId || attack.fieldStageId === fieldStageId)) ?? [];
  const born = Math.min(now, monster.bornAtSec * 1000);
  const tree = registered && createTreeBinding(registered, attacks, born, endless);
  if (tree && attacks.some((attack) => attack.tier3)) tree.geffenTier3 = true;
  return {
    attacks,
    readyAt: attacks.map(attack => {
      const ready = born + battle.rng() * 3000;
      // 半血中斷會重建行為樹。狂怒的獨立冷卻須跨階段保留。
      return attack.root.type === 'Frenzy' && monster.frenzyReadyMs ? monster.frenzyReadyMs : ready;
    }),
    warnings: [], zones: [],
    tree,
    globalReadyAt: born + 2500, lockedUntil: 0, animStart: -Infinity, elevation: 0,
  };
}

/** 載入首領的候選索引。被模式過濾的技能在編譯時略過。 */
function createTreeBinding(
  registered: RegisteredBossTree, attacks: readonly BossProgram[], born: number, endless: boolean,
): TreeBinding {
  const attackIndexes = new Map(attacks.map(({ id }, index) => [id, index]));
  let compiled: CompiledSelector | undefined;
  if (registered.selector) {
    const order = [];
    let maxRange = 0;
    for (const node of registered.selector.candidates) {
      const index = attackIndexes.get(node.attack)!;
      const attack = attacks[index];
      if (!attack) continue;
      order.push({ program: registered.programs.get(node.attack)!, index, attack });
      maxRange = Math.max(maxRange, attack.range, attack.huntCharge?.length ?? 0);
    }
    compiled = { order, maxRange, script: registered.selector.script };
  }
  return {
    state: new BossTreeState(registered.tree), timelines: registered.timelines, programs: registered.programs, attackIndexes,
    phases: (endless ? registered.definition.towerPhases : undefined) ?? registered.definition.phases ?? noPhases,
    summon: registered.summon, randomByHandle: new Map(),
    queue: [], phaseAt: born, running: false, compiled,
  };
}
