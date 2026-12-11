import { actionNodeSchema, validateActionTree, type ActionNode } from '@shared/lib/combat-action';
import { z } from 'zod';

const id = z.string().regex(/^[A-Za-z][A-Za-z0-9_.-]*$/);
const ms = z.number().int().nonnegative();
const amount = z.number().nonnegative();
const count = z.number().int().min(1).max(16);
const positive = z.number().positive();

const atom = z.discriminatedUnion('type', [
  z.strictObject({ id, type: z.literal('Pose') }),
  z.strictObject({ id, type: z.literal('Cone'), radius: positive, halfAngle: positive, windupMs: ms, multiplier: amount,
    style: z.enum(['water', 'slash', 'sound']).optional(), count: count.optional(), gapMs: ms.optional() }),
  z.strictObject({ id, type: z.literal('FallingCircles'), count, radius: positive, windupMs: ms, intervalMs: ms,
    spread: amount, multiplier: amount, style: z.enum(['thunder', 'holy', 'jelly', 'darkSmoke', 'waterRing', 'waterHit', 'dust', 'poisonFog', 'dark']).optional() }),
  z.strictObject({ id, type: z.literal('ConeWaves'), count, waves: count, radius: positive, windupMs: ms,
    multiplier: amount }),
  z.strictObject({ id, type: z.literal('Summon'), minionId: id.optional() }),
  z.strictObject({ id, type: z.literal('BubbleSpray'), count, gapMs: ms, durationMs: ms.positive(),
    bubbles: z.number().int().min(1).max(64), radius: positive, halfAngle: positive,
    windupMs: ms, multiplier: amount }),
  z.strictObject({ id, type: z.enum(['ThousandCuts', 'WanderingShadows', 'DrawSword', 'SpinningCross', 'WanderingSpirit']) }),
  z.strictObject({ id, type: z.literal('ShadowBlink'), count, gapMs: ms, radius: positive, windupMs: ms, multiplier: amount,
    style: z.enum(['dark', 'darkSmoke']).optional() }),
  z.strictObject({ id, type: z.literal('EmberRain'), count, radius: positive, windupMs: ms.min(520), intervalMs: ms,
    spread: amount, multiplier: amount, fireMs: ms, ballSize: positive }),
  z.strictObject({ id, type: z.literal('BlazeCone'), radius: positive, halfAngle: positive, windupMs: ms, multiplier: amount, count: count.optional(), gapMs: ms.optional() }),
  z.strictObject({ id, type: z.literal('Circle'), radius: positive, windupMs: ms, multiplier: amount,
    style: z.enum(['holy', 'dust', 'sound', 'darkSmoke', 'waterRing', 'dark']) }),
  z.strictObject({ id, type: z.literal('Jump'), radius: positive, windupMs: ms, multiplier: amount,
    style: z.enum(['holy', 'dust', 'darkSmoke', 'blaze', 'wood', 'water']), count: count.optional(), gapMs: ms.optional() }),
  z.strictObject({ id, type: z.literal('DustCharge'), length: positive, width: positive, windupMs: ms,
    multiplier: amount, count: count.optional(), gapMs: ms.optional(), streak: z.literal(true).optional() }),
  z.strictObject({ id, type: z.literal('GroundCharge'), length: positive, width: positive, windupMs: ms,
    multiplier: amount, count: count.optional(), gapMs: ms.optional(),
    trail: z.discriminatedUnion('material', [
      z.strictObject({ material: z.enum(['water', 'gold', 'dark']) }),
      z.strictObject({ material: z.literal('fire'), durationMs: ms.positive(), multiplier: amount }),
    ]),
  }),
  z.strictObject({ id, type: z.literal('RingWaves'), radii: z.array(positive).min(1).max(16),
    windupMs: ms, intervalMs: ms, multiplier: amount }),
  z.strictObject({ id, type: z.literal('FieldEncounter'), script: z.enum([
    'bite', 'spit', 'web', 'sacs', 'rain', 'dive', 'gust', 'storm', 'cluster', 'grid',
  ]) }),
  z.strictObject({ id, type: z.literal('PyramidEncounter'),
    script: z.enum(['goldShell', 'greed', 'goldMandibles', 'echo', 'wings']) }),
  z.strictObject({ id, type: z.literal('DeepTide'), attack: z.enum(['charge', 'lance', 'sweep', 'rings', 'lanes', 'doubleRing', 'pillars']) }),
  z.strictObject({ id, type: z.literal('InkEncounter'), script: z.enum([
    'venomStrokes', 'snakeCalligraphy', 'serpentineBrush', 'livingPainting', 'inkSeals', 'inkInEyes',
    'inkFrame', 'masterpiece', 'lastStroke',
  ]) }),
  z.strictObject({ id, type: z.literal('LakeEncounter'), script: z.enum([
    'jadeFan', 'paperCranes', 'lakeReflection', 'lotusFlower', 'lakeVortex', 'floodingLake',
    'tentacleRows', 'crossWaves', 'inkCloud', 'innerWave', 'abyssVortex', 'krakenSummon',
  ]) }),
  z.strictObject({ id, type: z.literal('SpringHops') }),
  z.strictObject({ id, type: z.literal('Excavate'), count, radius: positive, windupMs: ms, multiplier: amount, gold: z.literal(true).optional() }),
  z.strictObject({ id, type: z.literal('FestivalEncounter'), script: z.enum([
    'dragonDance', 'firecrackers', 'firecrackerGrid', 'starRoots', 'peachBloom', 'peachSpiral', 'peachShade',
    'peachBombardment', 'trackingRoots', 'quadrantQuake', 'rollingLog', 'thornBark', 'fallenForest',
    'mochiPounding', 'stickyMochi', 'cakeRain', 'mochiPass',
  ]) }),
  z.strictObject({ id, type: z.literal('KoboldEncounter'), script: z.enum([
    'axeTrail', 'formation', 'hammerWaves', 'maceGuard', 'leaderSlash', 'leaderSpin', 'tripleCut', 'leaderSword',
    'banner', 'rally', 'duel', 't3Combo', 't3LeaderSlash',
  ]) }),
  z.strictObject({ id, type: z.literal('ShamanChain'), count }),
  z.strictObject({ id, type: z.literal('GoblinEncounter'), script: z.enum([
    'spinSpear', 'hook', 'net', 'spears', 'lightningTrident', 'spinningTrident', 'treasure', 'siege', 'sweep',
    'lunges', 'moat', 'storm', 'fury', 't3Charge', 't3Chain', 't3Guard',
  ]) }),
  z.strictObject({ id, type: z.literal('WorkshopEncounter'), script: z.enum([
    'tombRings', 'coldBolt', 'frostDiver', 'glacialLeap', 'stormGust', 'frostNova',
    'windCutter', 'galeCharge', 'steamDrift', 'steamBoard',
  ]) }),
  z.strictObject({ id, type: z.literal('FireMoon'), radius: positive, windupMs: ms, multiplier: amount }),
]);
const program = z.strictObject({ id, legacySlot: z.number().int().min(0).max(15),
  minRules: z.number().int().positive().optional(), announcement: z.string().regex(/^battle\.(?:bossAttack|deepTide)\./), lockMs: ms, root: actionNodeSchema(atom) });
const phase = z.strictObject({
  atHpRatio: amount.max(1), haste: positive.optional(),
  effect: z.discriminatedUnion('kind', [
    z.strictObject({ kind: z.literal('program'), lockMs: ms, root: actionNodeSchema(atom) }),
    z.strictObject({ kind: z.literal('moonBell'), durationMs: ms, sealed: z.boolean() }),
  ]),
});

const invalidTreeMessage = '重複 ID、樹節點超限或招式參照無效。';

const condition = z.union([
  z.strictObject({ id, type: z.literal('Condition'), kind: z.literal('CanSelectAttack') }),
  z.strictObject({ id, type: z.literal('Condition'), kind: z.enum(['HpRatio', 'PlayerDistance', 'Phase']),
    op: z.enum(['lte', 'gte', 'eq']), value: amount }),
  z.strictObject({ id, type: z.literal('Condition'), kind: z.literal('MinionCount'), scope: z.enum(['field', 'owner']),
    op: z.enum(['lte', 'gte', 'eq']), value: ms }),
  z.strictObject({ id, type: z.literal('Condition'), kind: z.literal('PlayerStationary'), heldMs: ms }),
  z.strictObject({ id, type: z.literal('Condition'), kind: z.literal('Time'), from: z.enum(['run', 'floor', 'spawn', 'phase']),
    op: z.enum(['lte', 'gte', 'eq']), value: ms }),
]);
const join = z.enum(['scheduled', 'finished']);
const action = z.discriminatedUnion('kind', [
  z.strictObject({ id, type: z.literal('Action'), kind: z.literal('Cast'), attack: id, join: join.optional() }),
  z.strictObject({ id, type: z.literal('Action'), kind: z.literal('Atom'), atom, join: join.optional() }),
  z.strictObject({ id, type: z.literal('Action'), kind: z.literal('Wait'), durationMs: ms, holdMovement: z.boolean() }),
  z.strictObject({ id, type: z.literal('Action'), kind: z.literal('Move'), distance: z.number(), durationMs: ms }),
  z.strictObject({ id, type: z.literal('Action'), kind: z.literal('Hide'), durationMs: ms }),
  z.strictObject({ id, type: z.literal('Action'), kind: z.enum(['Summon', 'AdvancePhase']) }),
  z.strictObject({ id, type: z.literal('Action'), kind: z.literal('Script'), script: z.enum(['moonBell', 'goblinThrone', 'geffen']) }),
]);

/** 可由首領樹直接執行，或由技能程式組合及登記的原子。 */
export type BossAtom = z.infer<typeof atom>;
/** 經驗證的首領技能程式。 */
export type BossProgram = z.infer<typeof program>;
/** 按血量及模式進入的首領階段。 */
export type BossTreePhase = z.infer<typeof phase>;
/** 由場地提供的純查詢。 */
export type BossTreeCondition = z.infer<typeof condition>;
/** 由戰鬥頁提供的首領動作。 */
export type BossTreeAction = z.infer<typeof action>;
/** 裝飾節點的狀態保存規則。 */
export type BossTreeDecorator =
  | { id: string; type: 'Decorator'; kind: 'Cooldown'; durationMs: number; startsOn: 'start' | 'success'; child: BossTreeNode }
  | { id: string; type: 'Decorator'; kind: 'Repeat'; count: number; intervalMs: number; child: BossTreeNode }
  | { id: string; type: 'Decorator'; kind: 'Chance'; probability: number; child: BossTreeNode }
  | { id: string; type: 'Decorator'; kind: 'Inverter'; child: BossTreeNode }
  | { id: string; type: 'Decorator'; kind: 'TimeLimit'; durationMs: number; child: BossTreeNode }
  | { id: string; type: 'Decorator'; kind: 'Once'; scope: 'spawn' | 'phase'; child: BossTreeNode };
/** 有固定子節點順序的首領樹節點。 */
export type BossTreeNode = BossTreeCondition | BossTreeAction | BossTreeDecorator
  | { id: string; type: 'Selector'; policy: 'priority' | 'uniformReady'; children: BossTreeNode[] }
  | { id: string; type: 'Sequence' | 'Parallel'; children: BossTreeNode[] };

/** 以巢狀 schema 驗證各節點的專用欄位。 */
const node: z.ZodType<BossTreeNode> = z.lazy(() => z.union([
  condition,
  action,
  z.strictObject({ id, type: z.literal('Selector'), policy: z.enum(['priority', 'uniformReady']),
    children: z.array(node).min(1).max(16) }),
  z.strictObject({ id, type: z.enum(['Sequence', 'Parallel']), children: z.array(node).min(1).max(16) }),
  z.strictObject({ id, type: z.literal('Decorator'), kind: z.literal('Cooldown'), child: node,
    durationMs: ms, startsOn: z.enum(['start', 'success']) }),
  z.strictObject({ id, type: z.literal('Decorator'), kind: z.literal('Repeat'), child: node,
    count: z.number().int().min(1).max(128), intervalMs: ms }),
  z.strictObject({ id, type: z.literal('Decorator'), kind: z.literal('Chance'), child: node, probability: amount.max(1) }),
  z.strictObject({ id, type: z.literal('Decorator'), kind: z.literal('Inverter'), child: node }),
  z.strictObject({ id, type: z.literal('Decorator'), kind: z.literal('TimeLimit'), child: node, durationMs: ms }),
  z.strictObject({ id, type: z.literal('Decorator'), kind: z.literal('Once'), scope: z.enum(['spawn', 'phase']), child: node }),
]));

/** 驗證資料檔的形狀及首領、技能與樹節點的參照。 */
const bossTreesSchema = z.strictObject({
  $schema: z.string(), $source: z.string(),
  schemaVersion: z.literal(1),
  trees: z.array(z.strictObject({
    monsterId: id, fieldStageId: id.optional(), revision: z.literal(1), minRules: z.number().int().positive(), scheduler: z.literal('legacy-boss-v1'),
    attacks: z.array(program).max(16), phases: z.array(phase).max(16).optional(), root: node,
  })).max(128),
}).superRefine(({ trees }, context) => {
  const monsters = new Set<string>();
  for (const [index, tree] of trees.entries()) {
    const attacks = new Set(tree.attacks.map((entry) => entry.id));
    const slots = new Set(tree.attacks.map((entry) => entry.legacySlot));
    const nodes = new Set<string>();
    const additions = new Map(tree.attacks.flatMap(({ id, minRules }) => minRules === undefined ? [] : [[id, minRules]] as const));

    /** 限制巢狀深度與候選型別。新版葉只可加入有舊版候選的選招表。 */
    function validate(current: BossTreeNode, depth: number, versionedChoice = false): boolean {
      if (depth > 16 || nodes.size >= 128 || nodes.has(current.id)) return false;
      nodes.add(current.id);
      if (current.type === 'Action' && current.kind === 'Cast') {
        return attacks.has(current.attack) && (!additions.has(current.attack) || versionedChoice);
      }
      if ('child' in current) return validate(current.child, depth + 1);
      if (!('children' in current)) return true;
      if (current.type === 'Selector' && current.policy === 'uniformReady') {
        if (current.children.some((child) => child.type !== 'Action' || child.kind !== 'Cast')) return false;
        const hasBaseCandidate = current.children.some((child) =>
          child.type === 'Action' && child.kind === 'Cast' && !additions.has(child.attack));
        return current.children.every((child) => validate(child, depth + 1, hasBaseCandidate));
      }
      return current.children.every((child) => validate(child, depth + 1));
    }

    try {
      for (const attack of tree.attacks) validateActionTree(attack.root);
      for (const [slot, entry] of tree.phases?.entries() ?? []) {
        if (slot > 0 && entry.atHpRatio >= tree.phases![slot - 1]!.atHpRatio) throw new Error(invalidTreeMessage);
        if (entry.effect.kind === 'program') validateActionTree(entry.effect.root);
      }
    } catch (error) {
      const message = error instanceof Error ? error.message : invalidTreeMessage;
      context.addIssue({ code: 'custom', path: ['trees', index, 'attacks'], message });
    }

    if ([...additions.values()].some((minRules) => minRules <= tree.minRules) ||
        monsters.has(tree.monsterId) || attacks.size !== tree.attacks.length ||
        slots.size !== tree.attacks.length || !validate(tree.root, 1)) {
      context.addIssue({ code: 'custom', path: ['trees', index], message: invalidTreeMessage });
    }
    monsters.add(tree.monsterId);
  }
});

/** 一隻首領的資料與行為樹。 */
export type BossTreeDefinition = z.infer<typeof bossTreesSchema>['trees'][number];
/** 可交給共用動作執行器的首領技能程式根節點。 */
export type BossProgramNode = ActionNode<BossAtom>;

export default bossTreesSchema;
