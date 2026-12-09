import { describe, expect, it } from 'vitest';
import { NPC_INTERACTION_DISTANCE, PLAZA_NPCS, plazaNpc } from './npc-registry';
import { plazaRoToWorld, TownEngine } from './town-engine';

describe('npc-registry', () => {
  it('註冊 13 個 NPC（含武器商 Armero、卡普拉與特殊副本）', () => {
    expect(PLAZA_NPCS).toHaveLength(13);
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

  it('plazaNpc 依 id 查詢', () => {
    expect(plazaNpc('captain')?.spriteId).toBe('npc_knight');
    expect(plazaNpc('tower')?.roX).toBe(-652);
  });

  it('互動距離為 170 世界單位', () => {
    expect(NPC_INTERACTION_DISTANCE).toBe(170);
  });
});
