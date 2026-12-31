import { createMulberry32 } from '@engine';
import type { BattleSimulationContext } from './battle-simulation-context';
import type { RoomCombatState, RoomPlateState } from './room-combat-state';
import { sidePassages } from './room-layout';

/** 每層第二、三房之間隨機選定一房與一條側徑，商店取代該房時不補發。 */
export function roomPlate(room: RoomCombatState, seed: number, floor = 1): RoomPlateState | undefined {
  const { index, layout, centerX, centerY } = room;
  if (room.kind !== 'fight' || room.shop || index < 1 || index > 2) return undefined;
  const random = createMulberry32(seed ^ (layout.theme === 'cave' ? 0xdc34743b : 0x29cf1a5b) ^ Math.imul(floor, 0x9e3779b1));
  if (index !== 1 + Math.floor(random() * 2)) return undefined;
  const alcove = sidePassages(seed, layout.theme, index, layout.rows[0]!.length)[Math.floor(random() * 2)]!;
  return {
    x: centerX + alcove.x * layout.tileSize, y: centerY + alcove.y * layout.tileSize,
    radius: layout.tileSize * .55, holdMs: 0, requiredMs: 700, used: false, available: false,
  };
}

/** 只有受傷且站定的玩家能啟動補給。跨出石板或生命回滿會中斷進度，舊畫格保留原值。 */
export function advanceRoomPlate(
  host: Pick<BattleSimulationContext, 'playerX' | 'playerY' | 'moving' | 'hp' | 'stats' | 'healPlayer'>,
  room: RoomCombatState, dtMs: number,
): void {
  const plate = room.plate;
  if (!plate || plate.used) return;
  if (host.hp <= 0 || host.hp >= host.stats.maxHp || host.moving ||
      Math.hypot(host.playerX - plate.x, host.playerY - plate.y) > plate.radius) {
    if (plate.holdMs > 0) room.plate = { ...plate, holdMs: 0 };
    return;
  }
  const held = plate.holdMs + dtMs;
  if (held < plate.requiredMs - 1e-6) {
    room.plate = { ...plate, holdMs: held };
    return;
  }
  room.plate = { ...plate, holdMs: plate.requiredMs, used: true };
  host.healPlayer(host.stats.maxHp * .1);
}
