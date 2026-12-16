import {
  ALTAR_DECLINE_ID, ALTAR_SPAWN_SEC, altarChoices, curseDifficulty, rollAltarOffer, sanitizeCurses,
} from '../altar/altar';
import type { DifficultyConfig } from '../difficulty/difficulty.types';
import { createMulberry32 } from '@engine';
import { BattlePickupKind } from '../events/loot';
import type { RuntimePickup } from '../loot/loot-system';
import { PICKER_SHIELD_SEC } from '../combat/battle-constants';
import type { BattlePickerChoice } from '../progression/picker-state';
import { createPickerState } from '../progression/picker-system';
import { BattlePhase } from './battle-input';
import type { BattleSimulationContext } from './battle-simulation-context';

/** 本模組需要的單局狀態與回呼。 */
type BattleAltars = Pick<BattleSimulationContext,
  | 'altarCurses' | 'altarsSpawned' | 'curseDifficultyCache' | 'difficulty' | 'config' | 'elapsedMs' | 'endless' | 'events' | 'invulnMs' | 'mapBounds'
  | 'openChestPicker' | 'openLevelPicker' | 'pendingChestBoost' | 'pendingLevelUps'
  | 'pendingPicker' | 'phase' | 'pickups' | 'playerX' | 'playerY' | 'rollCurrentChestChoices'
  | 'gainRunExp' | 'seed' | 'training' | 'waveState'
>;

/** 祭壇離玩家的距離範圍（像素）。 */
const ALTAR_MIN_DISTANCE = 320;
const ALTAR_MAX_DISTANCE = 620;
const ALTAR_PLACE_TRIES = 24;
/** 祭壇的拾取物編號從這裡起算。 */
const ALTAR_ID_BASE = 900_000_000;

/** 祭壇的位置與詛咒用獨立亂數，不動到主戰鬥的亂數序列，既有的固定種子樣本不會被改變。 */
function altarRng(state: BattleAltars, salt: number): () => number {
  return createMulberry32(((state.seed >>> 0) ^ Math.imul(salt + 1, 2654435761)) >>> 0);
}

/** 故事、無盡之塔、訓練與競技場不出現祭壇。 */
function altarsAllowed(state: BattleAltars): boolean {
  return !state.config.isStory && !state.endless && !state.training && !state.waveState.script.isArena;
}

/** 到了預定時間就在玩家附近放一座祭壇。 */
export function tickAltars(this: BattleAltars): void {
  if (this.altarsSpawned >= ALTAR_SPAWN_SEC.length || !altarsAllowed(this)) return;
  if (this.elapsedMs < ALTAR_SPAWN_SEC[this.altarsSpawned] * 1000) return;
  const spawnIndex = this.altarsSpawned;
  const rng = altarRng(this, spawnIndex);
  this.altarsSpawned += 1;
  const bounds = this.mapBounds;
  let x = this.playerX;
  let y = this.playerY;
  for (let i = 0; i < ALTAR_PLACE_TRIES; i++) {
    const angle = rng() * Math.PI * 2;
    const distance = ALTAR_MIN_DISTANCE + rng() * (ALTAR_MAX_DISTANCE - ALTAR_MIN_DISTANCE);
    const cx = Math.min(bounds.width - 40, Math.max(40, this.playerX + Math.cos(angle) * distance));
    const cy = Math.min(bounds.height - 40, Math.max(40, this.playerY + Math.sin(angle) * distance));
    x = cx;
    y = cy;
    if (!bounds.isWalkable || bounds.isWalkable(cx, cy)) break;
  }
  const altar: RuntimePickup = {
    // 用固定區段的編號，不動到共用的實體編號序列，既有的固定種子樣本不會位移。
    id: ALTAR_ID_BASE + spawnIndex, kind: BattlePickupKind.Shrine, x, y, value: 0,
    magnetizing: false, vacuum: false, dead: false,
  };
  this.pickups.push(altar);
  this.events.push({ type: 'loot_message', key: 'battle.altar.appeared' });
}

/** 玩家碰到祭壇：開啟詛咒選單。祭壇在選擇前不會消失，所以中途存檔也不會弄丟。 */
export function touchAltar(this: BattleAltars, altar: RuntimePickup): boolean {
  if (this.phase !== BattlePhase.Running || altar.kind !== BattlePickupKind.Shrine) return false;
  const offer = rollAltarOffer(this.altarCurses, altarRng(this, altar.id + 1000));
  if (!offer.length) {
    altar.dead = true;
    return true;
  }
  this.pendingPicker = createPickerState({
    source: 'altar',
    choices: altarChoices(offer),
    rerollsLeft: 0, rerollCardsLeft: 0, banishesLeft: 0, banishUpsLeft: 0, focusesLeft: 0,
    focusedIds: new Set(), banishedIds: new Set(),
  });
  this.phase = BattlePhase.Picker;
  this.events.push({ type: 'sfx', sound: 'ef_coin', volume: 0.5 });
  return true;
}

/** 套用祭壇選擇：接受詛咒就送一個免費寶箱選單，拒絕就直接回到戰鬥。 */
export function applyAltarSelection(this: BattleAltars, choice: BattlePickerChoice | undefined): void {
  this.pendingPicker = null;
  // 選單期間玩家就站在祭壇旁，取最近的一座。
  let altar: RuntimePickup | undefined;
  let nearest = Infinity;
  for (const p of this.pickups) {
    if (p.dead || p.kind !== BattlePickupKind.Shrine) continue;
    const distance = Math.hypot(p.x - this.playerX, p.y - this.playerY);
    if (distance < nearest) { nearest = distance; altar = p; }
  }
  const candidate = choice && choice.id !== ALTAR_DECLINE_ID ? sanitizeCurses([choice.targetId])[0] : undefined;
  const accepted = candidate && !this.altarCurses.includes(candidate) ? candidate : undefined;
  if (altar) this.pickups = this.pickups.filter((p) => p !== altar);
  if (accepted) {
    this.altarCurses = [...this.altarCurses, accepted];
    this.events.push(
      { type: 'loot_message', key: 'battle.altar.accepted' },
      { type: 'sfx', sound: 'levelup', volume: 0.7 },
      { type: 'shake', durationMs: 220, magnitude: 4 },
    );
    this.pendingChestBoost = 0;
    const choices = this.rollCurrentChestChoices();
    if (choices.length) {
      this.openChestPicker(choices, 0);
      return;
    }
    this.gainRunExp(30);
  }
  if (this.pendingLevelUps > 0) {
    this.openLevelPicker('level');
    return;
  }
  this.phase = BattlePhase.Running;
  this.invulnMs = Math.max(this.invulnMs, PICKER_SHIELD_SEC * 1000);
}

/** 取得套用詛咒後的難度。詛咒或基礎難度沒變就沿用上次的結果，避免每一步都配置新物件。 */
export function getSpawnDifficulty(this: BattleAltars): DifficultyConfig {
  if (!this.altarCurses.length) return this.difficulty;
  const cache = this.curseDifficultyCache;
  if (cache && cache.base === this.difficulty && cache.curses.length === this.altarCurses.length) return cache.value;
  const value = curseDifficulty(this.difficulty, this.altarCurses);
  this.curseDifficultyCache = { base: this.difficulty, curses: [...this.altarCurses], value };
  return value;
}
