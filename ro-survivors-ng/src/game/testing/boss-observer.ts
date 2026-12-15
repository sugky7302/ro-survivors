import { MonsterTier } from '../monsters/monster.constants';
import type { DefaultBattleSimulator } from '../runtime/battle-simulator';
import type { RuntimeMonster } from '../spawning/runtime-monster';
import { FIELD_MVP_SEC } from '../stages/first-expedition';

/** 只在要求技能明細時統計。入場等級取首領登場時，傷害僅計有效扣血。 */
interface BossSkillStats {
  runLevel: number;
  bonusLevel: number;
  casts: number;
  hits: number;
  damage: number;
  otherDamage: number;
}

/** 只供一次普隆德拉模擬使用。觀察結算而非延遲浮字，避免溢傷及多段動畫重複計入。 */
export function observeBoss(sim: DefaultBattleSimulator, options?: { readonly skills: true }) {
  let target: RuntimeMonster | undefined;
  let boss: RuntimeMonster | undefined;
  let start = 0;
  let end = 0;
  let last = 0;
  let longest = 0;
  let idleMs = 0;
  let chaseMs = 0;
  let farMs = 0;
  let hits = 0;
  let damage = 0;
  let total = 0;
  let movingGap = 0;
  let stopped = false;
  const skills: Record<string, number> = {};
  const received = new Map<string, number>();

  const breakdown = options?.skills ? new Map<string, BossSkillStats>() : undefined;

  /** 保留有施放但未命中首領的技能。非技能槽來源及入場後才取得的技能以零級標記。 */
  function entry(id: string) {
    if (!breakdown) return;
    let row = breakdown.get(id);
    if (!row) {
      row = { runLevel: 0, bonusLevel: 0, casts: 0, hits: 0, damage: 0, otherDamage: 0 };
      breakdown.set(id, row);
    }
    return row;
  }

  /** 在每步取出事件時統計出手，包含致死當步。出手次數與多段扣血次數分開。 */
  function cast(id: string) {
    if (!boss || sim.elapsedMs > end) return;
    const row = entry(id);
    if (row) row.casts++;
  }

  /** 以實際登場為起點，包含首次攻擊與最後一擊後的等待。 */
  function begin(m: RuntimeMonster) {
    if (boss) return;
    boss = m;
    if (breakdown) {
      for (const slot of sim.skills) {
        const row = entry(slot.id)!;
        row.runLevel = slot.level;
        row.bonusLevel = slot.isBasic ? 0 : sim.derived.skillLevelSources?.[slot.id] ?? 0;
      }
    }
    start = last = end = sim.elapsedMs;
  }

  /** 只累加至少一秒的無傷害區間。移動期間未必在追擊，故另列距離。 */
  function gap(now: number) {
    const length = now - last;
    longest = Math.max(longest, length);
    if (length >= 1000) {
      idleMs += length;
      chaseMs += movingGap;
    }
    movingGap = 0;
    last = now;
  }

  // 只包裝此合成局的物件。反射、觸發和持續傷害可能巢狀結算，離開時還原上一個目標。
  const apply = sim.applyRawDamageToMonster.bind(sim);
  sim.applyRawDamageToMonster = (monster, ...args) => {
    const previous = target;
    target = monster;
    try {
      apply(monster, ...args);
    } finally {
      target = previous;
    }
  };
  const record = sim.recordSkillDamage.bind(sim);
  sim.recordSkillDamage = (id, part, effective, amount, killed) => {
    record(id, part, effective, amount, killed);
    // 致死當步仍可能結算先前攻擊，等該步全部結束後再封存。
    if (stopped || effective <= 0) return;
    if (target?.tier === MonsterTier.Mvp && target.defId === 'mastering') begin(target);
    if (!boss) return;
    total += effective;
    const row = entry(id);
    if (target !== boss) {
      if (row) row.otherDamage += effective;
      return;
    }
    if (row) {
      row.hits++;
      row.damage += effective;
    }
    gap(sim.elapsedMs);
    hits++;
    damage += effective;
    skills[id] = (skills[id] ?? 0) + effective;
    if (killed) {
      end = sim.elapsedMs;
      stopped = true;
    }
  };
  const incoming = sim.incomingDamage.record.bind(sim.incomingDamage);
  sim.incomingDamage.record = (source, lost) => {
    incoming(source, lost);
    if (!boss || stopped || lost <= 0) return;
    const key = JSON.stringify(source);
    received.set(key, (received.get(key) ?? 0) + lost);
  };

  /** 每步只取當下位置，死亡及勝利後不累加結算延遲。 */
  function tick() {
    if (stopped || sim.elapsedMs < FIELD_MVP_SEC * 1000 - 1) return;
    if (!boss) {
      const m = sim.monsters.find(unit => unit.defId === 'mastering' && unit.tier === MonsterTier.Mvp);
      if (!m) return;
      begin(m);
    }
    if (!boss) return;
    const dt = Math.max(0, sim.elapsedMs - end);
    if (sim.moving && last < sim.elapsedMs) movingGap += dt;
    if (Math.hypot(sim.playerX - boss.x, sim.playerY - boss.y) > 130) farMs += dt;
    end = sim.elapsedMs;
    stopped = sim.dead || boss.dead || !!sim.summary;
  }

  /** 在結算後讀取統計，未遇到首領的死亡不產生虛構血量。 */
  function finish() {
    const fatal = sim.incomingDamage.summary().fatal ?? null;
    if (!boss) return { fatal, fight: null };
    gap(end);
    return { fatal, ...(breakdown && { breakdown: Object.fromEntries(breakdown) }), fight: {
      durationMs: Math.round(end - start), hits, damage, total, skills,
      remaining: Math.max(0, boss.hp), maxHp: boss.maxHp,
      longestMs: Math.round(longest), idleMs: Math.round(idleMs), chaseMs: Math.round(chaseMs),
      farMs: Math.round(farMs), received: [...received].map(([key, lost]) => ({ source: JSON.parse(key), lost })),
    } };
  }
  return { tick, cast, finish };
}
