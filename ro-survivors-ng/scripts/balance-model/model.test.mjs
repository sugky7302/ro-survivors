import assert from 'node:assert/strict';
import test from 'node:test';
import { buildReport, evaluateCard, evaluateStats, judge, replaceReportResults } from './evaluate.mjs';
import { measure } from './power.mjs';
import { createProfiles, load, PHASES } from './profiles.mjs';
import { fromPt, toPt } from './unit.mjs';

const { remainingStatPoints } = load('src/game/characters/index.ts');
const { affixTierBands } = load('src/game/items/affix-tiers.rules.ts');
const profiles = createProfiles(['knight', 'wizard'], PHASES);

test('強度點可相加並還原為倍率', () => {
  assert.ok(Math.abs(toPt(1.2, 1) * 2 - toPt(1.44, 1)) < 1e-9);
  assert.ok(Math.abs(fromPt(toPt(1.35, 1)) - 1.35) < 1e-9);
  assert.throws(() => toPt(0, 1), RangeError);
});

test('標準配裝不超出配點與詞綴的正式上限', () => {
  for (const { level, affixTier, character, stash } of profiles) {
    assert.ok(remainingStatPoints(level, character.stats) >= 0);
    for (const { stat, value } of stash.inventory.flatMap(item => item.affixes)) {
      const band = affixTierBands(stat)?.[affixTier - 1];
      assert.ok(band && value >= band[0] && value <= band[1], stat);
    }
  }
});

test('主屬性提高輸出，體質只提高生存', () => {
  for (const { job, stats } of evaluateStats(profiles)) {
    assert.ok(stats[job === 'knight' ? 'str' : 'int'].single > 0);
    assert.ok(stats.vit.survival > 0);
    assert.ok(Math.abs(stats.vit.single) < 0.01);
  }
});

test('同一份配裝重複量測結果相同，等級越高越強', () => {
  const [low, , middle, , high] = profiles.map(profile => measure(profile));
  assert.equal(measure(profiles[0]).single, low.single);
  assert.ok(low.single < middle.single && middle.single < high.single);
});

test('大幅偏高的物品列為修正候選，機制類物品不會只憑公式判為偏弱', () => {
  /** 建立同組且只供騎士使用的測試物品，以隔離職業差異。 */
  const row = (id, pt, uncovered = []) => ({ id, group: 'g', pt, uncovered, byJob: [{ job: 'knight', pt }] });
  const result = judge([row(1, 5), row(2, 6), row(3, 7), row(4, 60), row(5, -40, ['ext:guard'])]);
  assert.equal(result[3].status, '修正候選');
  assert.equal(result[4].status, '需模擬');
  assert.ok(evaluateCard(profiles, load('src/game/cards/card.rules.ts').getCardById(4001)));
});

test('報告的裝備與卡片名稱使用正體中文且不含控制字元', () => {
  const { text } = buildReport(createProfiles());
  assert.match(text, /^\| 聖錘 十字星（1528） \|/m);
  assert.match(text, /^\| 貝利斯塔強弩（1722） \|/m);
  assert.match(text, /^\| 幽靈波利卡片（4047） \|/m);
  assert.match(text, /^- 裝備：火靈之劍（/m);
  assert.match(text, /^- 卡片：小野豬卡片（/m);
  assert.doesNotMatch(text, /(?:EQUIPMENT|CARD)_CATALOG\./);
  assert.doesNotMatch(text.replaceAll('\n', ''), /\p{Cc}/u);
});

test('重新產生報告保留標記外的手寫內容與換行', () => {
  const before = '# 數值模型報告\r\n\r\n手寫前言。\r\n\r\n<!-- balance-model:start -->';
  const after = '<!-- balance-model:end -->\r\n\r\n## 手寫補充\r\n';
  const report = `${before}\r\n\r\n舊結果\r\n\r\n${after}`;
  const results = '## 摘要\n\n新結果\n';
  const updated = replaceReportResults(report, results);
  assert.equal(updated, `${before}\r\n\r\n## 摘要\r\n\r\n新結果\r\n\r\n${after}`);
  assert.equal(replaceReportResults(updated, results), updated);
  assert.throws(() => replaceReportResults(before, results), /REPORT\.md/);
  assert.throws(() => replaceReportResults(`${report}\r\n${after}`, results), /REPORT\.md/);
  assert.throws(() => replaceReportResults(`${after}${before}`, results), /REPORT\.md/);
});
