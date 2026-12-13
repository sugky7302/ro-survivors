import { fieldCircle } from '../geometry';
import { pyramidBossImpact } from '../pyramid/attacks';
import type { BossAtomTask } from '../boss-atom-queue';
import type { BattleBossTrace, BattleBossTraceArea } from '../telegraph';
import type { RuntimeMonster } from '../../spawning/wave-spawner';
import type { Impact, Point } from '../cast';
import type { GeffenCombatHost } from '../geffen/geffen-encounter';
import type { BossAttackHost, Brain } from '../boss-state';

/** 依舊控制器的順序發出預警命中的素材事件。 */
export function emitBossImpact(host: BossAttackHost, point: Point, radius: number, impact: Impact): void {
  if (impact.sprite) {
    const { id, ...spriteOptions } = impact.sprite;
    host.emit({ type: 'fx', ...point, radius, fx: id, sprite: id, spriteOptions });
  }
  if (impact.groundSprite) {
    const { id, ...groundSprite } = impact.groundSprite;
    host.emit({ type: 'fx', ...point, radius, fx: id, groundSprite });
  }
  if (impact.fx) {
    host.emit({ type: 'fx', ...point, radius, fx: impact.fx, strKey: impact.fx, durationMs: 400, terrainOverlay: true });
  }
  if (impact.sound) {
    host.emit({ type: 'sfx', sound: impact.sound, volume: impact.volume, limit: impact.limit });
  }
  if (impact.shake) host.emit({ type: 'shake', ...impact.shake });
}

/** 用已保存的 ID 查詢戰場實體。測試場地可僅提供實體陣列。 */
export function findEncounterUnit(host: GeffenCombatHost | undefined, id: number): RuntimeMonster | undefined {
  if (host?.enemyById) return host.enemyById(id);
  return host?.enemies.find((unit) => unit.id === id);
}

/** 更新個別地面軌跡，並維持原本的繪製順序。 */
export function setTreeTrace(brain: Brain, id: number, style: BattleBossTrace['style'], areas: readonly BattleBossTraceArea[]): void {
  if (areas.length === 0) {
    brain.traces?.delete(id);
    return;
  }
  const traces = brain.traces ??= new Map();
  traces.set(id, { id, style, areas });
}

/** 在隱身或瞬移位置播放地面煙霧。 */
export function shadowSmoke(host: BossAttackHost, point: Point, radius: number): void {
  const area = { kind: 'circle', x: point.x, y: point.y, radius } as const;
  host.emit({ type: 'boss_area_fx', area, style: 'shadow_smoke', terrainOverlay: true });
}

/** 使用同一圓形效果處理金殼、鑽地和衝鋒。只有前導爆發播放音效。 */
export function emitTreeGoldBurst(host: BossAttackHost, point: Point, radius: number, audible = true): void {
  const area = fieldCircle({ x: point.x, y: point.y }, radius);
  host.emit({ type: 'boss_area_fx', area, style: 'gold', terrainOverlay: true });
  if (audible) emitBossImpact(host, point, radius, {
    sound: 'ef_coin', volume: 0.4, limit: 4, shake: { durationMs: 200, magnitude: Math.min(6, 2 + radius / 50) },
  });
}

/** 依登記順序播放附加落點。落點只負責演出，命中仍以原預警為準。 */
export function emitPointEffects(
  host: BossAttackHost, effect: NonNullable<Extract<BossAtomTask, { type: 'impact' }>['pointEffect']>,
): void {
  for (const point of effect.points) {
    if (effect.fx === 'goldBurst') emitTreeGoldBurst(host, point, effect.radius);
    else emitBossImpact(host, point, effect.radius, pyramidBossImpact(effect.radius));
  }
}
