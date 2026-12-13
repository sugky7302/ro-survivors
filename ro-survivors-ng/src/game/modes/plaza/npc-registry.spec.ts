import { describe, expect, it } from 'vitest';
import { NPC_INTERACTION_DISTANCE, PLAZA_NPCS, PLAZA_START, TRAINING_GROUND_NPC_ID, plazaNpc } from './npc-registry';
import { plazaRoToWorld, TownEngine } from './town-movement';

describe('npc-registry', () => {
  it('註冊 14 個 NPC（含訓練場波利）', () => {
    expect(PLAZA_NPCS).toHaveLength(14);
    // 原作 `addAvatarNpc("event", ..., -6, 470, 0, ...)`：特殊副本入口。
    expect(plazaNpc('special')).toMatchObject({
      spriteId: 'npc_counselor',
      nameKey: 'npc.names.special',
      actionKey: 'npc.interact.special',
      roX: -6,
      roZ: 470,
      direction: 0,
    });
    expect(plazaNpc('armory')).toMatchObject({
      spriteId: 'npc_weapons',
      nameKey: 'npc.names.armory',
      actionKey: 'npc.interact.armory',
      roX: 362,
      roZ: 720,
      direction: 3,
    });
    expect(plazaNpc('kafra')).toMatchObject({
      spriteId: 'npc_kafra',
      nameKey: 'npc.names.kafra',
      actionKey: 'npc.interact.kafra',
      roX: -362,
      roZ: 720,
      direction: 5,
    });
  });

  it('接近原作圖書館員位置時提供百科的 NPC 互動入口', () => {
    expect(plazaNpc('librarian')).toMatchObject({
      spriteId: 'npc_librarian',
      nameKey: 'npc.names.librarian',
      actionKey: 'npc.interact.librarian',
      roX: -211,
      roZ: 910,
      direction: 0,
    });
    const town = new TownEngine(4096, 4096, PLAZA_NPCS, () => true);
    expect(town.nearNpc(plazaRoToWorld(-211, 910))?.id).toBe('librarian');
  });

  it('從出生點前往廣場中央的訓練場波利才會取得互動', () => {
    const npc = plazaNpc(TRAINING_GROUND_NPC_ID)!;
    const town = new TownEngine(4096, 4096, PLAZA_NPCS, () => true);
    expect(npc.spriteId).toBe('poring');
    expect(town.nearNpc(plazaRoToWorld(PLAZA_START.roX, PLAZA_START.roZ))?.id).not.toBe(npc.id);
    expect(town.nearNpc(plazaRoToWorld(npc.roX, npc.roZ + 64))?.id).toBe(npc.id);
  });

  it('plazaNpc 依 id 查詢', () => {
    expect(plazaNpc('captain')?.spriteId).toBe('npc_knight');
    expect(plazaNpc('tower')?.roX).toBe(-652);
  });

  it('互動距離為 170 世界單位', () => {
    expect(NPC_INTERACTION_DISTANCE).toBe(170);
  });
});
