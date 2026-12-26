import { activeCastMs } from '../../skills/skill-slots';
import { createEmptyMonsterStatuses, type MutableMonsterStatuses } from '../../combat/damage-pipeline';
import type { RuntimeSkillSlot, SkillGroundCast } from '../../skills/skill-execution-host';
import type { RuntimeMonster } from '../../spawning/wave-spawner';

/** 玩家已算入套用效果的限時增益。 */
export interface RuntimeBuff {
  readonly id: string;
  value: number;
  remainingMs: number;
  durationMs: number;
  stacks: number;
}

/** 供續玩事件還原計時器，遇到無效或舊欄位時使用預設值。 */
export function nonNegativeNumber(value: unknown, fallback = 0): number {
  return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : fallback;
}

/** 限定續玩物件為可讀取具名欄位的 JSON 記錄。 */
export function snapshotRecord(value: unknown): Readonly<Record<string, unknown>> | undefined {
  return value !== null && typeof value === 'object' && !Array.isArray(value)
    ? value as Readonly<Record<string, unknown>> : undefined;
}

/** 以原作秒數及同名技能序號記錄 Buff 與冷卻。 */
export function capturePyramidPlayer(
  buffs: readonly RuntimeBuff[], slots: readonly RuntimeSkillSlot[], shieldMs: number,
) {
  const occurrences = new Map<string, number>();
  const hidden = buffs.find((buff) => buff.id === 'hidden' && buff.remainingMs > 0);
  return {
    v: 1,
    buffs: buffs.filter((buff) => buff.remainingMs > 0 && buff.stacks > 0).map((buff) => ({
      key: buff.id, value: buff.value, remaining: Number.isFinite(buff.remainingMs) ? buff.remainingMs / 1000 : 0,
      ...(Number.isFinite(buff.durationMs) ? { total: buff.durationMs / 1000 } : {}),
      permanent: buff.remainingMs === Infinity, stacks: buff.stacks,
    })),
    weapons: slots.map((slot) => {
      const ordinal = occurrences.get(slot.id) ?? 0;
      occurrences.set(slot.id, ordinal + 1);
      return {
        id: slot.id, ordinal, timer: Math.max(0, slot.cooldownMs) / 1000, cdTotal: slot.maxCooldownMs / 1000,
        casts: slot.casts, ...(slot.retrying && { retrying: true }), castingMs: slot.castingMs, castingTotalMs: slot.castingTotalMs,
        ...(slot.castingMs > 0 && slot.groundCast !== undefined && { groundCast: slot.groundCast }),
        ...(slot.echoDelayMs > 0 && slot.echoGroundCast && { echoGroundCast: slot.echoGroundCast }),
        echoDelayMs: slot.echoDelayMs, echoAimX: slot.echoAimX, echoAimY: slot.echoAimY,
      };
    }),
    ...(hidden && { hidden: hidden.remainingMs / 1000, hideTotal: hidden.durationMs / 1000 }),
    shield: shieldMs / 1000,
  };
}

/** 讀取有效的地面座標。舊存檔沒有落點時由詠唱流程重建。 */
function restoreGroundCast(raw: unknown): SkillGroundCast | undefined {
  const saved = snapshotRecord(raw);
  const origin = snapshotRecord(saved?.['origin']);
  const area = snapshotRecord(saved?.['area']);
  const originX = nonNegativeNumber(origin?.['x'], NaN);
  const originY = nonNegativeNumber(origin?.['y'], NaN);
  const x = nonNegativeNumber(area?.['x'], NaN);
  const y = nonNegativeNumber(area?.['y'], NaN);
  const radius = nonNegativeNumber(area?.['radius']);
  if (radius <= 0 || ![originX, originY, x, y].every(Number.isFinite)) return undefined;
  return { origin: { x: originX, y: originY }, area: { x, y, radius } };
}

/** 還原新版技能的冷卻與各筆待執行回音。 */
export function restoreOverflowWeapon(raw: unknown, slot: RuntimeSkillSlot): void {
  const saved = snapshotRecord(raw);
  if (!saved) return;
  slot.cooldownMs = nonNegativeNumber(saved['cooldownMs'], slot.cooldownMs);
  slot.maxCooldownMs = nonNegativeNumber(saved['maxCooldownMs'], slot.maxCooldownMs);
  slot.retrying = saved['retrying'] === true;
  const phases = snapshotRecord(saved['phases']);
  if (phases && phases['id'] === slot.id) {
    slot.phases = { id: slot.id, castMs: nonNegativeNumber(phases['castMs']),
      actionMs: nonNegativeNumber(phases['actionMs']), cooldownMs: nonNegativeNumber(phases['cooldownMs']),
      retryMs: nonNegativeNumber(phases['retryMs']) };
    slot.castingMs = activeCastMs(slot.phases);
    slot.castingTotalMs = nonNegativeNumber(saved['castingTotalMs']);
    slot.groundCast = saved['groundCast'] === null ? null : restoreGroundCast(saved['groundCast']);
  }
  slot.casts = Math.trunc(nonNegativeNumber(saved['casts'], slot.casts));
  if (!Array.isArray(saved['echoes'])) return;
  slot.echoes = [];
  for (const rawEcho of saved['echoes'].slice(0, 24)) {
    const echo = snapshotRecord(rawEcho);
    if (!echo) continue;
    const copyIndex = echo['copyIndex'];
    const remainingMs = nonNegativeNumber(echo['remainingMs'], Infinity);
    const aimX = echo['aimX'];
    const aimY = echo['aimY'];
    if ((copyIndex !== 1 && copyIndex !== 2 && copyIndex !== 3) || remainingMs > 750
      || typeof aimX !== 'number' || typeof aimY !== 'number' || !Number.isFinite(aimX) || !Number.isFinite(aimY)) continue;
    slot.echoes.push({ copyIndex, remainingMs, aimX, aimY, groundCast: restoreGroundCast(echo['groundCast']) });
  }
  slot.echoes.sort((a, b) => a.remainingMs - b.remainingMs);
}

/** 以已儲存的實際增益與冷卻重建角色，避免重新施放技能。 */
export function restorePyramidPlayer(raw: unknown, slots: RuntimeSkillSlot[]) {
  const saved = snapshotRecord(raw);
  const buffs: RuntimeBuff[] = [];
  if (saved?.['v'] !== 1) return { buffs, shieldMs: 0 };
  for (const input of Array.isArray(saved['buffs']) ? saved['buffs'] : []) {
    const entry = snapshotRecord(input);
    const id = entry?.['key'];
    const value = entry?.['value'];
    if (typeof id !== 'string' || !id || Object.hasOwn(Object.prototype, id)
      || typeof value !== 'number' || !Number.isFinite(value)) continue;
    const remainingMs = entry?.['permanent'] === true ? Infinity : nonNegativeNumber(entry?.['remaining']) * 1000;
    if (remainingMs === 0) continue;
    buffs.push({
      id, value, remainingMs, durationMs: nonNegativeNumber(entry?.['total'], remainingMs / 1000) * 1000,
      stacks: nonNegativeNumber(entry?.['stacks'], 1),
    });
  }
  const hidden = nonNegativeNumber(saved['hidden']);
  if (hidden > 0 && !buffs.some((buff) => buff.id === 'hidden')) {
    buffs.push({ id: 'hidden', value: 1, remainingMs: hidden * 1000,
      durationMs: nonNegativeNumber(saved['hideTotal'], hidden) * 1000, stacks: 1 });
  }
  const fire = nonNegativeNumber(saved['fire']) * 1000;
  if (fire > 0 && !buffs.some((buff) => buff.id === 'igniteWeapon')) {
    buffs.push({ id: 'igniteWeapon', value: 1, remainingMs: fire, durationMs: fire, stacks: 1 });
  }
  const charge = nonNegativeNumber(saved['charge']) * 1000;
  const chargeLevel = nonNegativeNumber(saved['chargeLevel']);
  if (charge > 0 && chargeLevel > 0 && !buffs.some((buff) => buff.id === 'swordDanceCharge')) {
    buffs.push({ id: 'swordDanceCharge', value: chargeLevel, remainingMs: charge, durationMs: charge, stacks: 1 });
  }
  const entries = (Array.isArray(saved['weapons']) ? saved['weapons'] : []).map(snapshotRecord);
  const occurrences = new Map<string, number>();
  for (const slot of slots) {
    const ordinal = occurrences.get(slot.id) ?? 0;
    occurrences.set(slot.id, ordinal + 1);
    const entry = entries.find((weapon) => weapon?.['id'] === slot.id && weapon['ordinal'] === ordinal);
    if (!entry) continue;
    slot.cooldownMs = nonNegativeNumber(entry['timer'], slot.cooldownMs / 1000) * 1000;
    slot.maxCooldownMs = nonNegativeNumber(entry['cdTotal'], slot.maxCooldownMs / 1000) * 1000;
    slot.retrying = entry['retrying'] === true;
    slot.casts = Math.trunc(nonNegativeNumber(entry['casts'], slot.casts));
    slot.castingMs = nonNegativeNumber(entry['castingMs']);
    slot.castingTotalMs = nonNegativeNumber(entry['castingTotalMs']);
    const groundCast = entry['groundCast'];
    slot.groundCast = groundCast === null ? null : restoreGroundCast(groundCast);
    slot.echoDelayMs = nonNegativeNumber(entry['echoDelayMs']);
    slot.echoGroundCast = restoreGroundCast(entry['echoGroundCast']);
    const aimX = entry['echoAimX'];
    const aimY = entry['echoAimY'];
    if (typeof aimX === 'number' && Number.isFinite(aimX)) slot.echoAimX = aimX;
    if (typeof aimY === 'number' && Number.isFinite(aimY)) slot.echoAimY = aimY;
  }
  return { buffs, shieldMs: nonNegativeNumber(saved['shield']) * 1000 };
}

/** 記錄怪物已生效的控制、持續傷害來源與攻擊狀態。 */
export function capturePyramidMonster(monster: RuntimeMonster) {
  return {
    angularStatuses: {
      ...monster.statuses, poisonBySource: { ...monster.statuses.poisonBySource },
      ...(monster.statuses.poisonLayers && { poisonLayers: monster.statuses.poisonLayers.map(layer => ({ ...layer })) }),
      ...(monster.statuses.bleedLayers && { bleedLayers: monster.statuses.bleedLayers.map(layer => ({ ...layer })) }),
    },
    melee: monster.attackCooldownMs / 1000,
  };
}

/** 續玩時只還原已算好的狀態，保留持續傷害目前的週期。 */
export function restorePyramidMonster(monster: RuntimeMonster, raw: unknown): void {
  const combat = snapshotRecord(raw);
  if (combat?.['v'] !== 1) return;
  monster.attackCooldownMs = nonNegativeNumber(combat['melee']) * 1000;
  const saved = snapshotRecord(combat['angularStatuses']);
  if (saved) {
    /** 保留每個狀態欄位原本的數字或字串型別。 */
    const readStatus = <K extends keyof MutableMonsterStatuses>(key: K): void => {
      const original = monster.statuses[key];
      const value = saved[key];
      if ((typeof original === 'number' && typeof value === 'number' && Number.isFinite(value))
        || (typeof original === 'string' && typeof value === 'string')) {
        monster.statuses[key] = value as MutableMonsterStatuses[K];
      }
    };
    for (const key of Object.keys(createEmptyMonsterStatuses()) as Array<keyof MutableMonsterStatuses>) readStatus(key);
    const icePrisonUntilMs = saved['icePrisonUntilMs'];
    if (typeof icePrisonUntilMs === 'number' && Number.isFinite(icePrisonUntilMs) && icePrisonUntilMs >= 0) {
      monster.statuses.icePrisonUntilMs = icePrisonUntilMs;
    }
    const stacks = saved['shadowStacks'];
    if (typeof stacks === 'number' && Number.isInteger(stacks) && stacks >= 0 && stacks <= 10) {
      monster.statuses.shadowStacks = stacks;
    }
    for (const key of ['poisonLayers', 'bleedLayers'] as const) {
      const layers = saved[key];
      if (!Array.isArray(layers)) continue;
      monster.statuses[key] = layers.flatMap(rawLayer => {
        const layer = snapshotRecord(rawLayer);
        const source = layer?.['source'];
        const remainingMs = nonNegativeNumber(layer?.['remainingMs']);
        const tickMs = nonNegativeNumber(layer?.['tickMs']);
        const dps = nonNegativeNumber(layer?.['dps']);
        return typeof source === 'string' && remainingMs > 0 && dps > 0 && tickMs < 500
          ? [{ source, remainingMs, tickMs, dps, ...(key === 'poisonLayers' && layer?.['prepaidTick'] === true && { prepaidTick: true as const }) }] : [];
      });
    }
    const sources = snapshotRecord(saved['poisonBySource']);
    if (sources) {
      monster.statuses.poisonBySource = Object.fromEntries(Object.entries(sources).filter(
        ([key, value]) => !Object.hasOwn(Object.prototype, key)
          && typeof value === 'number' && Number.isFinite(value) && value >= 0,
      )) as Record<string, number>;
    }
    return;
  }

  // 原作快照用秒數表示各種效果的剩餘時間。
  const effects = snapshotRecord(combat['effects']);
  const clocks = snapshotRecord(effects?.['clocks']);
  const statuses = monster.statuses;
  statuses.slowMs = Math.max(nonNegativeNumber(clocks?.['slowUntil']), nonNegativeNumber(clocks?.['chillUntil'])) * 1000;
  if (statuses.slowMs > 0) statuses.slowFactor = 0.5;
  const freezeMs = nonNegativeNumber(clocks?.['freezeUntil']) * 1000;
  if (effects?.['petrified'] === true) statuses.petrifyMs = freezeMs;
  else statuses.freezeMs = freezeMs;
  statuses.stunMs = nonNegativeNumber(clocks?.['stunUntil']) * 1000;
  statuses.blindMs = nonNegativeNumber(clocks?.['blindUntil']) * 1000;
  const angle = effects?.['blindDir'];
  if (typeof angle === 'number' && Number.isFinite(angle)) statuses.blindAngle = angle;
  statuses.weakMs = nonNegativeNumber(clocks?.['weakUntil']) * 1000;
  statuses.weakFactor = Math.min(0.75, nonNegativeNumber(effects?.['weak']));
  statuses.zenyMarkMs = nonNegativeNumber(clocks?.['zenyMarkUntil']) * 1000;
  statuses.vendMarkMs = nonNegativeNumber(clocks?.['vendMarkUntil']) * 1000;
  statuses.preyMs = nonNegativeNumber(clocks?.['preyUntil']) * 1000;
  const buffs = snapshotRecord(combat['buffs']);
  statuses.revengeMs = Math.min(5, nonNegativeNumber(buffs?.['revenge'])) * 1000;
  statuses.totemArmorMs = Math.min(5, nonNegativeNumber(buffs?.['totem'])) * 1000;
  const bleed = snapshotRecord(effects?.['bleed']);
  const burn = snapshotRecord(effects?.['burn']);
  statuses.bleedMs = nonNegativeNumber(bleed?.['remaining']) * 1000;
  statuses.bleedDps = nonNegativeNumber(bleed?.['dps']);
  statuses.bleedTickMs = nonNegativeNumber(bleed?.['tick']) * 1000;
  if (typeof bleed?.['src'] === 'string') statuses.bleedSrc = bleed['src'];
  statuses.burnMs = nonNegativeNumber(burn?.['remaining']) * 1000;
  statuses.burnDps = nonNegativeNumber(burn?.['dps']);
  statuses.burnTickMs = nonNegativeNumber(burn?.['tick']) * 1000;
  if (typeof burn?.['src'] === 'string') statuses.burnSrc = burn['src'];
  const poison = snapshotRecord(effects?.['poison']);
  statuses.poisonDps = nonNegativeNumber(poison?.['dps']);
  statuses.poisonTickMs = nonNegativeNumber(poison?.['tick']) * 1000;
  for (const source of Array.isArray(poison?.['sources']) ? poison['sources'] : []) {
    const record = snapshotRecord(source);
    if (!record || !Array.isArray(record['charges'])) continue;
    const key = record['src'] ?? record['key'];
    if (typeof key !== 'string' || Object.hasOwn(Object.prototype, key)) continue;
    for (const item of record['charges']) {
      const charge = snapshotRecord(item);
      const remaining = nonNegativeNumber(charge?.['remaining']) * 1000;
      if (!remaining) continue;
      statuses.poisonMs = Math.max(statuses.poisonMs, remaining);
      statuses.poisonBySource[key] = (statuses.poisonBySource[key] ?? 0) + nonNegativeNumber(charge?.['dps']);
      statuses.poisonStacks++;
    }
  }
}
