// 產生 docs/skill-value/TABLES.md 的表格，只負責排版。

/** 格式化數字，固定小數位。 */
const f = (v, d = 0) => (v === undefined || Number.isNaN(v) ? '—' : v.toFixed(d));

/** 輸出所有技能與天賦的分數表。 */
export function renderTables(out, getJobSkillPool) {
  const { rows, talents, ref } = out;
  const lines = ['# 技能與天賦分數表（自動產生）', '',
    '由 `ro-survivors-ng/scripts/skill-value/evaluate.mjs` 產生，請勿手改。公式見 [PLAN.md](PLAN.md)。', '',
    `參考值（可傷害技能原始分的中位數）：${f(ref, 1)}，記為 100 SP。`, ''];
  const damage = rows.filter(r => r.kind === 'damage');
  for (const [title, source] of [['一轉與二轉技能', 'base'], ['進階技能', 'advanced'], ['普通攻擊（僅供對照）', 'basic']]) {
    lines.push(`## ${title}`, '', '| 技能 | 類型 | 單擊威力 | 命中數 | 涵蓋 | 週期(秒) | 分數 SP | 備註 |', '| --- | --- | ---: | ---: | ---: | ---: | ---: | --- |');
    for (const r of damage.filter(x => x.source === source).sort((a, b) => b.sp - a.sp)) {
      lines.push(`| ${r.id} | ${r.type} | ${f(r.potency)} | ${f(r.hits, 1)} | ${f(r.cov, 2)} | ${f(r.cycle, 1)} | ${f(r.sp)} | ${r.note ?? ''} |`);
    }
    lines.push('');
  }
  lines.push('## 各職業分數分布與離群值', '',
    '離群＝分數高於該職業中位數 2.5 倍，或低於 0.4 倍。跨職業比較受職業威力係數影響，先看職業內部。', '',
    '| 職業 | 招數 | 最低 | 中位 | 最高 | 偏高 | 偏低 |', '| --- | ---: | ---: | ---: | ---: | --- | --- |');
  const byJob = {};
  for (const r of damage.filter(x => x.source !== 'basic' && x.job)) (byJob[r.job] ??= []).push(r);
  for (const [job, list] of Object.entries(byJob)) {
    const sorted = list.map(r => r.sp).sort((a, b) => a - b);
    const mid = sorted[sorted.length >> 1];
    const high = list.filter(r => r.sp > mid * 2.5).map(r => r.id).join('、');
    const low = list.filter(r => r.sp < mid * 0.4).map(r => r.id).join('、');
    lines.push(`| ${job} | ${list.length} | ${f(sorted[0])} | ${f(mid)} | ${f(sorted.at(-1))} | ${high} | ${low} |`);
  }
  lines.push('');
  const utility = rows.filter(r => r.kind === 'utility' && r.source !== 'basic');
  lines.push('## 無傷害技能（輔助、控場、治療）', '', utility.map(r => `${r.id}（${r.type}）`).join('、'), '');
  const ladder = out.params.cardLadder;
  /** 以對數距離找最接近的傷害卡階梯，換成建議點數（1～5）。 */
  const suggest = (gain) => 1 + ladder.reduce((best, v, i) => (Math.abs(Math.log(gain / v)) < Math.abs(Math.log(gain / ladder[best])) ? i : best), 0);
  const valued = talents.filter(t => t.method === 'auto' && t.gain > 0);
  const off = valued.filter(t => Math.abs(suggest(t.gain) - t.cost) >= 2);
  const counts = {};
  for (const t of talents) counts[t.method] = (counts[t.method] ?? 0) + 1;
  lines.push('## 天賦估值覆蓋', '', Object.entries(counts).map(([k, v]) => `${k}：${v}`).join('；'), '',
    `可自動估值 ${valued.length} 張；其中現行點數與建議點數差 2 以上的有 ${off.length} 張（見下表前 40 筆）。`, '',
    '| 天賦 | 現行點數 | 建議點數 | 增益% | 明細 |', '| --- | ---: | ---: | ---: | --- |');
  for (const t of off.sort((a, b) => Math.abs(suggest(b.gain) - b.cost) - Math.abs(suggest(a.gain) - a.cost)).slice(0, 40)) {
    lines.push(`| ${t.id} | ${t.cost} | ${suggest(t.gain)} | ${f(t.gain, 1)} | ${t.parts} |`);
  }
  lines.push('');
  lines.push('## 天賦卡', '', '效果等級固定為 1。「增益」是對作用範圍的相對提升（%），與同稀有度的傷害卡階梯對照：+20/25/30/40/60%。', '',
    '| 天賦 | 稀有度 | 現行點數 | 範圍 | 方法 | 增益% | 明細 |', '| --- | ---: | ---: | --- | --- | ---: | --- |');
  for (const t of [...talents].sort((a, b) => a.rarity - b.rarity || b.gain - a.gain)) {
    lines.push(`| ${t.id} | ${t.rarity} | ${t.cost} | ${t.scope} | ${t.method} | ${f(t.gain, 1)} | ${t.parts} |`);
  }
  return lines.join('\n') + '\n';
}
