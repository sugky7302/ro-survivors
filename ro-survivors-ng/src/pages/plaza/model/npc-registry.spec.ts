import { describe, expect, it } from 'vitest';
import { NPC_INTERACTION_DISTANCE, PLAZA_NPCS, plazaNpc } from './npc-registry';

describe('npc-registry', () => {
  it('註冊 9 個 NPC', () => {
    expect(PLAZA_NPCS).toHaveLength(9);
  });

  it('plazaNpc 依 id 查詢', () => {
    expect(plazaNpc('captain')?.spriteId).toBe('npc_knight');
    expect(plazaNpc('tower')?.roX).toBe(-652);
  });

  it('互動距離為 170 世界單位', () => {
    expect(NPC_INTERACTION_DISTANCE).toBe(170);
  });
});
