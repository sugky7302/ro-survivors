import { describe, expect, it } from 'vitest';
import { NPC_INTERACTION_DISTANCE, PLAZA_NPCS, plazaNpc } from './npc-registry';

describe('npc-registry', () => {
  it('註冊 10 個 NPC（含武器商 Armero）', () => {
    expect(PLAZA_NPCS).toHaveLength(10);
    expect(plazaNpc('armory')).toMatchObject({
      spriteId: 'npc_weapons',
      name: 'Armero',
      actionLabel: 'Hablar con el armero',
      roX: 362,
      roZ: 720,
      direction: 3,
    });
  });

  it('plazaNpc 依 id 查詢', () => {
    expect(plazaNpc('captain')?.spriteId).toBe('npc_knight');
    expect(plazaNpc('tower')?.roX).toBe(-652);
  });

  it('互動距離為 170 世界單位', () => {
    expect(NPC_INTERACTION_DISTANCE).toBe(170);
  });
});
