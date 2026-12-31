import { expect, it } from 'vitest';
import type { Translator } from '@web/adapters/locale';
import type { SkillTooltipData } from '@web/ui/skill';
import type { RoomBoost, RoomCard } from './room-tracks';
import { roomSkillTooltip } from './room-skill-tooltip';

/** 保留鍵名以辨識來源和上限，數字取自真實的強化計算。 */
const label: Translator = (key, args) => key + (args ? JSON.stringify(args) : '');

/** 產生同階測試卡。卡片順序由呼叫端決定。 */
function boost(id: RoomBoost, level = 5): RoomCard {
  return { kind: 'boost', id, level, uid: 1, name: id };
}

/** 使用真實技能識別碼，模擬同一行強化組合。 */
function skill(id: string): RoomCard {
  return { kind: 'skill', id, level: 1, uid: 2, name: id };
}

/** 已套用技能改裝的 HUD 明細不應被同一張卡重複相加。 */
function tooltip(id: string, cards: RoomCard[], live: SkillTooltipData = { id }) {
  return roomSkillTooltip(live, { cards: [...cards, skill(id)], capacity: 6 }, cards.length, label);
}

it('同名多重投射只列一組，投射上限 30，既有戰鬥總值不重算', () => {
  const cards = Array.from({ length: 4 }, () => boost('spread'));
  const rows = [{ label: 'skill.tooltip.projectiles', value: '30' }];
  const info = tooltip('arrow_repel', cards, { id: 'arrow_repel', rows });
  expect(info.rows?.[0]).toEqual(rows[0]);
  expect(info.upgrades).toHaveLength(1);
  expect(info.upgrades?.[0]).toContain('×4');
  expect(info.upgrades?.[0]).toContain('skill.roomTracks.directions');
  expect(info.upgrades?.[0]).toContain('skill.tooltip.cappedValue');
  expect(tooltip('coldbolt', cards).upgrades?.[0]).toContain('skill.tooltip.targets');
});

it('連發和巨大化分別封頂，非元素箭列出實際施放次數', () => {
  const info = tooltip('magnum', [boost('burst'), boost('burst'), boost('burst'), boost('giant'), boost('giant')]);
  expect(info.rows).toContainEqual({ label: 'skill.roomTracks.castCount', value: '20' });
  expect(info.upgrades?.[0]).toContain('+19');
  expect(info.upgrades?.[1]).toContain('+200%');
});

it('不相容、上組的卡和沒有前導技能的命中連接均不納入', () => {
  expect(tooltip('coldbolt', [boost('giant'), boost('onHit')]).upgrades).toBeUndefined();
  const linked = tooltip('coldbolt', [boost('spread'), skill('bash'), boost('onHit', 2)]);
  expect(linked.upgrades).toHaveLength(1);
  expect(linked.upgrades?.[0]).toContain('onHit');
  expect(linked.rows).toContainEqual({ label: 'skill.roomTracks.onHit', value: 'skill.bash.name' });
});

it('快速冷卻合計最多減少八成，二連矢顯示詠唱加成', () => {
  const info = tooltip('double_strafe', [boost('quick'), boost('quick')]);
  expect(info.rows?.[0].label).toBe('skill.roomTracks.castChange');
  expect(info.rows?.[0].value).toContain('−80%');
});

it('沒有強化也顯示基礎消耗。有效強化逐張增加一次 SP，保留比例顯示所在軌道的設定', () => {
  const base = tooltip('coldbolt', []);
  expect(base.rows).toContainEqual({ label: 'skill.roomTracks.costSp', value: '4 SP' });
  expect(base.rows).toContainEqual({ label: 'skill.roomTracks.keptSp', value: '0%' });
  const cards = [boost('burst'), boost('burst'), boost('giant'), boost('quick'), skill('coldbolt')];
  const info = roomSkillTooltip({ id: 'coldbolt' }, { capacity: 5, cards, reservePercent: 75 }, 4, label);
  expect(info.rows).toContainEqual({ label: 'skill.roomTracks.costSp', value: '6 SP' });
  expect(info.rows).toContainEqual({ label: 'skill.roomTracks.keptSp', value: '75%' });
  expect(info.upgrades?.[0]).toContain('+2 SP');
  expect(info.upgrades?.[1]).not.toContain('SP');
});
