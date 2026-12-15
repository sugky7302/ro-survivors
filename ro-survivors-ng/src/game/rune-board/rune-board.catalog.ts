import { JobId } from '../jobs/job.constants';
import type { BoardRuneDef } from './rune-board.types';

/**
 * 符文盤目錄。名稱為本專案自訂。
 * 初始內容涵蓋四種模組與數個流派，後續階段再依職業補齊。
 */
export const BOARD_RUNES: Readonly<Record<string, BoardRuneDef>> = Object.fromEntries(([
  { id: 'g.amp.projectile', nameKey: 'rune.board.g.amp.projectile', kind: 'generic', module: 'amp', cost: 1, tag: 'projectile', ampPct: 8 },
  { id: 'g.amp.fire', nameKey: 'rune.board.g.amp.fire', kind: 'generic', module: 'amp', cost: 1, tag: 'fire', ampPct: 8 },
  { id: 'g.amp.poison', nameKey: 'rune.board.g.amp.poison', kind: 'generic', module: 'amp', cost: 2, tag: 'poison', ampPct: 15 },
  { id: 'g.amp.melee', nameKey: 'rune.board.g.amp.melee', kind: 'generic', module: 'amp', cost: 1, tag: 'melee', ampPct: 8 },
  { id: 'g.thr.projectile5', nameKey: 'rune.board.g.thr.projectile5', kind: 'generic', module: 'threshold', cost: 3, tag: 'projectile', thresholdLevel: 5, effectId: 'projectile+1' },
  { id: 'g.thr.area5', nameKey: 'rune.board.g.thr.area5', kind: 'generic', module: 'threshold', cost: 2, tag: 'area', thresholdLevel: 5, effectId: 'area+15' },
  { id: 'c.flame.meteor', nameKey: 'rune.board.c.flame.meteor', kind: 'class', module: 'amp', cost: 2, jobs: [JobId.Mage, JobId.Wizard], school: 'flame', skill: 'meteor_storm', ampPct: 12 },
  { id: 'c.flame.burn', nameKey: 'rune.board.c.flame.burn', kind: 'class', module: 'trigger', cost: 3, jobs: [JobId.Mage, JobId.Wizard], school: 'flame', effectId: 'burn.explode' },
  { id: 'c.flame.rocket', nameKey: 'rune.board.c.flame.rocket', kind: 'class', module: 'threshold', cost: 2, jobs: [JobId.Mage, JobId.Wizard], school: 'flame', skill: 'fire_bolt', thresholdLevel: 5, effectId: 'bolt+1' },
  { id: 'c.flame.shift', nameKey: 'rune.board.c.flame.shift', kind: 'class', module: 'convert', cost: 5, jobs: [JobId.Mage, JobId.Wizard], school: 'flame', effectId: 'fire>dark' },
  { id: 'c.falcon.dive', nameKey: 'rune.board.c.falcon.dive', kind: 'class', module: 'amp', cost: 2, jobs: [JobId.Archer, JobId.Hunter], school: 'falcon', ampPct: 12 },
  { id: 'c.falcon.chain', nameKey: 'rune.board.c.falcon.chain', kind: 'class', module: 'trigger', cost: 3, jobs: [JobId.Archer, JobId.Hunter], school: 'falcon', effectId: 'falcon.chain' },
  { id: 'c.falcon.mark', nameKey: 'rune.board.c.falcon.mark', kind: 'class', module: 'threshold', cost: 3, jobs: [JobId.Archer, JobId.Hunter], school: 'falcon', thresholdLevel: 10, effectId: 'falcon+1' },
  { id: 'c.trap.blast', nameKey: 'rune.board.c.trap.blast', kind: 'class', module: 'amp', cost: 2, jobs: [JobId.Archer, JobId.Hunter], school: 'trap', ampPct: 12 },
  { id: 'c.venom.boil', nameKey: 'rune.board.c.venom.boil', kind: 'class', module: 'trigger', cost: 4, jobs: [JobId.Thief, JobId.Assassin], school: 'venom', effectId: 'venom.boil' },
  { id: 'c.venom.chain', nameKey: 'rune.board.c.venom.chain', kind: 'class', module: 'threshold', cost: 3, jobs: [JobId.Thief, JobId.Assassin], school: 'venom', skill: 'sonic_blow', thresholdLevel: 5, effectId: 'chain.sonic' },
  { id: 'c.venom.edge', nameKey: 'rune.board.c.venom.edge', kind: 'class', module: 'amp', cost: 2, jobs: [JobId.Thief, JobId.Assassin], school: 'venom', ampPct: 12 },
] as BoardRuneDef[]).map((rune) => [rune.id, rune]));
