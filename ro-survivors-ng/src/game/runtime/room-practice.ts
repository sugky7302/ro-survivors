import { createRuntimeMonster } from '../spawning/wave-spawner';
import type { BattleSimulationContext } from './battle-simulation-context';
import type { RoomCombat, RoomCombatState, RoomShopState } from './room-combat-state';
import { roomTrackLoadout, type RoomTrackSkill } from './room-tracks';

/** 商店練習只讀取遠征角色與技能配置，回傳命中畫面，不接管遠征的時鐘或戰利品。 */
type PracticeHost = Pick<BattleSimulationContext,
  'config' | 'playerX' | 'playerY' | 'skills' | 'mapBounds' | 'stats' | 'derived' | 'events' | 'elapsedMs'>;

/**
 * 每間商店持有一個獨立練習。近靶時才建立戰鬥副本，使用原有施放、命中、狀態與傷害結算。
 * 離開靶區丟棄整個副本與未完成的投射物，保留數字至重設或離店。
 */
export class RoomPractice {
  view: RoomShopState;
  preview?: BattleSimulationContext;
  private tracks: readonly RoomTrackSkill[] = [];
  private total = 0;

  /** 以房間格心定位三位互動對象。工廠必須建立新場次，不得傳回進行中的遠征。 */
  constructor(room: RoomCombatState, private readonly create: () => BattleSimulationContext) {
    const { centerX, centerY, layout: { tileSize } } = room;
    /** 將格距轉成與碰撞及投影共用的世界座標。 */
    const point = (x: number, z: number) => ({ x: centerX + x * tileSize, y: centerY + z * tileSize });
    this.view = {
      merchant: point(-3.8, 0), smith: point(3.8, 1.5), dummy: point(4, -1.75),
      radius: 80, active: false, damage: 0, elapsedMs: 0, dps: 0,
    };
  }

  /** 捨棄尚未命中的攻擊。角色仍在靶區時，下個有效戰鬥步會重新開始。 */
  reset(): void {
    this.preview = undefined;
    this.total = 0;
    this.view = { ...this.view, active: false, damage: 0, elapsedMs: 0, dps: 0 };
  }

  /** 複製本局裝備與職業規則，刻意不共用遠征亂數、技能槽、寵物及戰鬥回呼。 */
  private start(host: PracticeHost): BattleSimulationContext {
    const sim = this.create();
    sim.init({ ...host.config, rng: undefined, mapBounds: host.mapBounds, storyController: undefined });
    sim.monsters.length = 0;
    sim.monstersById.clear();
    sim.events.length = 0;
    sim.battlePet = undefined;
    sim.mapBounds = host.mapBounds;
    sim.stats = { ...host.stats };
    sim.derived = { ...host.derived };
    sim.elapsedMs = host.elapsedMs;
    // 不沿用開場怪物與遠征的實體編號，避免呈現層將測試彈道插值到下一房。
    sim.nextEntityId = 1_000_000_000;
    const target = createRuntimeMonster({
      id: sim.nextEntityId++, defId: 'poring', ...this.view.dummy, elapsedSec: 0,
      difficulty: sim.difficulty, stageTier: sim.waveState.script.stageTier, gemExpMult: 1, elite: false,
    })!;
    target.hp = target.maxHp = 1_000_000;
    sim.roomCombat!.practiceTarget = target;
    sim.roomCombat!.packsLeft = 0;
    sim.addMonster(target);
    this.tracks = [];
    return sim;
  }

  /** 由遠征固定步呼叫，暫停時不推進。只轉交演出事件，不轉交拾取、升級或死亡。 */
  advance(host: PracticeHost, dtMs: number): void {
    const { dummy, radius } = this.view;
    if (Math.hypot(host.playerX - dummy.x, host.playerY - dummy.y) > radius) {
      if (this.preview) {
        this.preview = undefined;
        this.view = { ...this.view, active: false };
      }
      return;
    }
    const sim = this.preview ??= this.start(host);
    const loadout = roomTrackLoadout(host.skills);
    if (loadout && (loadout.size !== this.tracks.length ||
        this.tracks.some((track, index) => loadout.get(host.skills[index + 1]!) !== track))) {
      this.tracks = [...loadout.values()];
      sim.setRoomTracks!(this.tracks);
    }
    sim.playerX = host.playerX;
    sim.playerY = host.playerY;
    sim.skillDash = null;
    const target = sim.roomCombat!.practiceTarget!;
    sim.damageLogMap.clear();
    sim.stepIntermediate!(dtMs, { moveX: 0, moveY: 0 });
    for (const hit of sim.damageLogMap.values()) this.total += hit.totalDamage;
    target.hp = target.maxHp;
    target.x = dummy.x;
    target.y = dummy.y;
    for (const event of sim.drainEvents()) {
      if (event.type === 'skill_cast' || event.type === 'fx' || event.type === 'sfx' ||
          (event.type === 'damage' && !event.isPlayerTarget)) host.events.push(event);
    }
    const elapsedMs = this.view.elapsedMs + dtMs;
    this.view = {
      ...this.view, active: true, damage: Math.round(this.total), elapsedMs,
      dps: Math.round(this.total * 1000 / elapsedMs),
    };
  }
}

// 只由實際商店綁定演練副本。離店後房間不再被主場持有，延遲命中與練習技能槽一同失效。
export const roomPractices = new WeakMap<RoomCombat, RoomPractice>();
