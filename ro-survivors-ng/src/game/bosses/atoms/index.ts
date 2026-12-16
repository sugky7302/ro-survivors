import { siegeHandlers } from './siege';
import { seasonHandlers } from './season';
import { formationHandlers } from './formation';
import { phaseTwoAtoms } from '../phase-two-atoms';
import { areaAtoms } from './area';
import { dashAtoms } from './dashes';
import { encounterAtoms } from './encounters';
import type { BossAtomHandlers } from './handlers';
import { layoutAtoms } from './layouts';
import { movementAtoms } from './movement';
import { patternAtoms } from './patterns';
import { volleyAtoms } from './volleys';
import { strokeHandlers } from './strokes';
import { waveAtoms } from './waves';

/** 各招式只在所屬模組登記。新增 Schema 類型時，缺少處理函式會使型別檢查失敗。 */
export const bossAtomHandlers: BossAtomHandlers = {
  ...areaAtoms,
  ...dashAtoms,
  ...movementAtoms,
  ...layoutAtoms,
  ...patternAtoms,
  ...waveAtoms,
  ...strokeHandlers,
  ...volleyAtoms,
  ...formationHandlers,
  ...seasonHandlers,
  ...siegeHandlers,
  ...encounterAtoms,
  ...phaseTwoAtoms,

  /** 以施放當下的目標更新朝向。 */
  FaceTarget(_atom, host) {
    host.face(host.target);
  },

  /** 立即建立固定中心的持續區域，獨立於後續預警是否命中。 */
  Zone(atom, host) {
    const { x, y } = atom.atTarget ? host.target : host.source;
    const { radius, durationMs, ...spec } = atom.zone;
    host.persist({ kind: 'circle', x, y, radius }, durationMs, spec);
  },

  /** 治療同伴。找不到受傷的指定同伴時不回復。 */
  HealAlly(atom, host) {
    host.healAlly(atom.targets, atom.radius, atom.ratio);
  },

  /** 暫時加快攻擊。狂怒本身仍依模擬時間冷卻。 */
  Frenzy(atom, host) {
    host.frenzy(atom.durationMs);
  },

  /** 從當前時刻套用減傷。後續預警可在結算時解除防護。 */
  Guard(atom, host) {
    host.guard(atom.durationMs, atom.reduction);
  },

  /** 在後續預警之前送出指定的戰鬥公告。 */
  Announce(atom, host) {
    host.announce(atom.key);
  },

  /** 依動作樹順序播放一次音效，不建立預警或傷害區域。 */
  PlaySound(atom, host) {
    host.effect(host.source, 0, atom.sound);
  },

  /** 立即切換到當前模擬時間的施放姿勢。 */
  Pose(_atom, host) {
    host.pose(host.now);
  },

  /** 讓召喚規則使用這次施放的亂數流與選用的小怪識別碼。 */
  Summon(atom, host) {
    host.summon(host.rng, atom.minionId, atom.count);
  },
};
