import type { RunSnapshotV1 } from '../saves/run-session/run-snapshot';
import { skillAtomSnapshotSchema } from '../skills/skill-atom-snapshot';

/** 在測試快照調整首領血量，同步更新原子快照內對應的精確數值。 */
export function withBossHp(snapshot: RunSnapshotV1, hp: number, defId?: string): RunSnapshotV1 {
  const atoms = skillAtomSnapshotSchema.safeParse(snapshot.skillAtomState);
  const bossIds = new Set<number>();
  const bosses = snapshot.bosses.map((boss, index) => {
    if (defId !== undefined && boss['id'] !== defId) return boss;
    const id = atoms.success ? atoms.data.bossIds[index] : undefined;
    if (id !== undefined) bossIds.add(id);
    return { ...boss, hp };
  });
  return {
    ...snapshot,
    bosses,
    ...(atoms.success && {
      skillAtomState: {
        ...atoms.data,
        monsters: atoms.data.monsters.map((monster) => bossIds.has(monster.id) ? { ...monster, hp } : monster),
      },
    }),
  };
}
