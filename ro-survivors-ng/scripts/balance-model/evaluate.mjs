/**
 * 依標準配裝評估素質、裝備與卡片。只讀正式資料，不修改遊戲數值。
 *   node scripts/balance-model/evaluate.mjs                 產生 docs/balance-model/REPORT.md
 *   node scripts/balance-model/evaluate.mjs card=新卡.json   評估一張尚未加入遊戲的卡片
 *   node scripts/balance-model/evaluate.mjs item=新裝備.json 評估一件尚未加入遊戲的裝備
 */
import fs from 'node:fs';
import { resolve } from 'node:path';
import { createProfiles, load, PHASES, STAGES, standardAffixes } from './profiles.mjs';
import { compare, measure, uncovered } from './power.mjs';
import { median } from './unit.mjs';

const { CARD_CATALOG } = load('src/game/cards/cards.catalog.ts');
const { getCardById, canCardFitGearSlot } = load('src/game/cards/card.rules.ts');
const { EQUIPMENT_CATALOG } = load('src/game/equipment/equipment.catalog.ts');
const { isTwoHandedWeapon } = load('src/game/equipment/equipment.rules.ts');
const { canJobEquipItem } = load('src/game/equipment/loadouts/job-equipment.ts');
const { EQUIPMENT_SLOTS } = load('src/game/items/rarity.catalog.ts');
const { BASE_LIMITS } = load('src/game/equipment/base-progress.ts');

const STATS = ['str', 'agi', 'vit', 'int', 'dex', 'luk'];
const AXES = ['single', 'crowd', 'survival', 'economy'];
const REPORT_START = '<!-- balance-model:start -->';
const REPORT_END = '<!-- balance-model:end -->';
/** 與同組中位數相差的 pt。超過 check 要檢查，超過 fix 才進入修正候選。 */
export const LIMITS = { check: 15, fix: 30 };

/** 暫定戰力。總模型校準前，輸出與生存以 1：1 計算，經濟不計入。 */
export function combatPt(value) {
  return (value.single + value.crowd) / 2 + value.survival;
}

/** 平均多組標準配裝的四面向結果。 */
function average(rows) {
  return Object.fromEntries(AXES.map(axis => [axis, rows.reduce((sum, row) => sum + row[axis], 0) / rows.length]));
}

/** 以新裝備覆寫指定欄位。詞綴、精煉與基底沿用該階段標準，僅比較底材差異。 */
function withItem(profile, slot, itemId) {
  const uid = 'model-' + slot;
  const limits = BASE_LIMITS[profile.tier];
  const gear = { uid, itemId, quality: 3, tier: profile.tier, ilvl: 30, refine: limits.refine, affixPoolRules: 2,
    affixes: standardAffixes(itemId, profile.job, profile), cards: Array(limits.cards).fill(null),
    baseProgress: { tier: profile.tier, fp: limits.fp, branch: slot === 'weapon' ? 'power' : 'defense' } };
  return { ...profile, character: { ...profile.character, equipped: { ...profile.character.equipped, [slot]: uid } },
    stash: { ...profile.stash, inventory: [...profile.stash.inventory.filter(item => item.uid !== uid), gear] } };
}

/** 將卡片插入指定欄位的第一孔，其餘配裝不變。 */
function withCard(profile, slot, cardId) {
  const uid = profile.character.equipped[slot];
  return { ...profile, stash: { ...profile.stash, inventory: profile.stash.inventory.map(item =>
    item.uid === uid ? { ...item, cards: [cardId, ...item.cards.slice(1)] } : item) } };
}

const baselines = new Map();
/** 重用未改動配裝的量測，所有候選都以相同來襲傷害比較。 */
function baseline(profile) {
  if (!baselines.has(profile)) baselines.set(profile, measure(profile));
  return baselines.get(profile);
}

/** 比較改動前後，並附上模型無法換算的欄位。 */
function change(before, after) {
  const start = baseline(before);
  const end = measure(after, start.rawHit);
  return { ...compare(start, end), uncovered: uncovered(start, end), job: before.job, level: before.level };
}

const shielded = new Map();
/** 盾牌需要單手武器。雙手武器職業不參與盾牌比較。 */
function withShield(profile) {
  if (!shielded.has(profile)) {
    const weapon = profile.stash.inventory.find(item => item.uid === profile.character.equipped.weapon);
    const shield = Object.values(EQUIPMENT_CATALOG).find(item => item.slot === 'shield' && !item.starter && item.base &&
      canJobEquipItem(profile.job, item.id));
    shielded.set(profile, shield && !isTwoHandedWeapon(EQUIPMENT_CATALOG[weapon?.itemId])
      ? withItem(profile, 'shield', shield.id) : null);
  }
  return shielded.get(profile);
}

/** 彙整一件物品在所有適用配裝上的價值，並找出受益最多的職業。 */
function summarize(id, group, rows) {
  const byJob = Object.entries(Object.groupBy(rows, row => row.job))
    .map(([job, values]) => ({ job, pt: combatPt(average(values)) })).sort((a, b) => b.pt - a.pt);
  const value = average(rows);
  return { id, group, ...value, pt: combatPt(value), best: byJob[0], byJob, jobs: byJob.length,
    uncovered: [...new Set(rows.flatMap(row => row.uncovered))] };
}

/** 評估一張卡片。沒有職業能裝備對應部位時回傳 null。 */
export function evaluateCard(profiles, card) {
  const slot = EQUIPMENT_SLOTS.find(entry => canCardFitGearSlot(card.id, entry.gear));
  if (!slot) return null;
  const rows = profiles.map(profile => slot.id === 'shield' ? withShield(profile) : profile)
    .filter(profile => profile?.character.equipped[slot.id])
    .map(profile => change(profile, withCard(profile, slot.id, card.id)));
  return rows.length ? summarize(card.id, `${card.compound} T${card.tier}`, rows) : null;
}

/** 評估一件裝備相對標準配裝同欄位底材的差異。 */
export function evaluateItem(profiles, item) {
  const slot = EQUIPMENT_SLOTS.find(entry => entry.gear === item.slot);
  if (!slot) return null;
  const rows = profiles.filter(profile => canJobEquipItem(profile.job, item.id))
    .map(profile => slot.id === 'shield' ? withShield(profile) : profile).filter(Boolean)
    .map(profile => change(profile, withItem(profile, slot.id, item.id)));
  return rows.length ? summarize(item.id, item.slot === 'weapon' ? `weapon ${item.wtype}` : item.slot, rows) : null;
}

/** 量測每提高 10 點素質的價值。上限外的點數視為料理或裝備來源。 */
export function evaluateStats(profiles) {
  return profiles.map(profile => ({ job: profile.job, level: profile.level, stats: Object.fromEntries(STATS.map(stat => {
    const stats = { ...profile.character.stats, [stat]: profile.character.stats[stat] + 10 };
    return [stat, change(profile, { ...profile, character: { ...profile.character, stats } })];
  })) }));
}

/** 只影響手感、拾取或彈道的屬性。列出但不因此要求模擬。 */
const HANDLING = new Set(['projSpeedMult', 'speedMult', 'speedBase', 'pickupRadius', 'reachMult', 'reachBase', 'potionMult']);

/** 與同組中位數比較。含未涵蓋機制者不得只憑公式判定偏弱。 */
export function judge(rows) {
  const groups = Object.groupBy(rows, row => row.group);
  // 逐職業取中位數，避免把不同職業原本的武器差異算成物品偏離。
  const middle = Object.fromEntries(Object.entries(groups).map(([group, peers]) => [group,
    Object.fromEntries(Object.entries(Object.groupBy(peers.flatMap(peer => peer.byJob), entry => entry.job))
      .map(([job, entries]) => [job, median(entries.map(entry => entry.pt))]))]));
  return rows.map(row => {
    const deviation = row.byJob.reduce((sum, { job, pt }) => sum + pt - middle[row.group][job], 0) / row.byJob.length;
    const size = Math.abs(deviation);
    const status = row.uncovered.some(key => !HANDLING.has(key)) && deviation < LIMITS.check ? '需模擬'
      : size > LIMITS.fix ? '修正候選' : size > LIMITS.check ? '檢查' : '合格';
    return { ...row, deviation, status };
  });
}

/** 初始裝備在正式規則中沒有攻防，納入會拉低同組中位數。 */
function isRated(item) {
  return !item.starter;
}

/** 讀取報告使用的正體中文物品語系資料。 */
function loadNames(kind) {
  return JSON.parse(fs.readFileSync(resolve(import.meta.dirname, `../../public/locales/zh-tw/${kind}.json`), 'utf8'));
}

/** 取語系中的顯示名稱，缺少翻譯時使用備援名稱或物品編號。 */
function reportName(names, id) {
  const entry = names[id];
  // 部分裝備以 U+0004 分隔翻譯鍵和英文備援名稱，中文名稱另存於 displayName。
  const name = entry?.displayName ?? entry?.name?.split('\u0004').at(-1);
  return name?.replace(/\p{Cc}/gu, '').trim() || String(id);
}

/** 將 pt 顯示至小數一位，保留正值符號並避免負零。 */
function format(value) {
  return (value > 0 ? '+' : '') + (Math.abs(value) < 0.05 ? 0 : value).toFixed(1);
}

/** 將物品列轉成 Markdown 表格。 */
function table(rows, title) {
  return ['| 物品 | 組別 | 單體 | 清怪 | 生存 | 經濟 | 戰力 | 與中位數差 | 最受益職業 | 判定 |',
    '| --- | --- | ---: | ---: | ---: | ---: | ---: | ---: | --- | --- |',
    ...rows.map(row => `| ${title(row.id)}（${row.id}） | ${row.group} | ${AXES.map(axis => format(row[axis])).join(' | ')} | ` +
      `${format(row.pt)} | ${format(row.deviation)} | ${row.best.job} ${format(row.best.pt)} | ${row.status} |`)].join('\n');
}

/** 產生報告的自動更新區段，並回傳原始評估結果供測試與終端摘要使用。 */
export function buildReport(profiles) {
  const cardNames = loadNames('card');
  const itemNames = loadNames('equipment');
  const stats = evaluateStats(profiles);
  const cards = judge(Object.values(CARD_CATALOG).map(card => evaluateCard(profiles, getCardById(card.id) ?? card)).filter(Boolean));
  const items = judge(Object.values(EQUIPMENT_CATALOG).filter(isRated)
    .map(item => evaluateItem(profiles, item)).filter(Boolean));
  /** 依偏離幅度排序，讓差距最大的物品優先列出。 */
  const order = (a, b) => Math.abs(b.deviation) - Math.abs(a.deviation);
  /** 只列需要檢查或修正的物品。需模擬的物品另列。 */
  const flagged = rows => rows.filter(row => row.status === '檢查' || row.status === '修正候選').sort(order);
  /** 依摘要表的欄位順序統計各判定的件數。 */
  const count = rows => ['合格', '檢查', '修正候選', '需模擬'].map(key => rows.filter(row => row.status === key).length).join(' | ');
  const base = profiles.map(profile => ({ profile, value: baseline(profile) }));
  const text = `## 摘要

| 類別 | 合格 | 檢查 | 修正候選 | 需模擬 |
| --- | ---: | ---: | ---: | ---: |
| 卡片 | ${count(cards)} |
| 裝備 | ${count(items)} |

## 標準配裝

只計普攻與核心技能。單體以各關 MVP、清怪以各關一般怪平均。

| 職業 | 等級 | GS | 入場門檻 | 單體 | 清怪 | 有效生命 |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
${base.map(({ profile, value }) => `| ${profile.job} | ${profile.level} | ${profile.gearScore.toFixed(0)} | ${profile.gateGs} | ` +
    `${value.single.toFixed(0)} | ${value.crowd.toFixed(0)} | ${value.survival.toFixed(0)} |`).join('\n')}

## 素質 +10 的價值

每格為「單體／清怪／生存」pt，取三個等級階段平均。

| 職業 | ${STATS.map(stat => stat.toUpperCase()).join(' | ')} |
| --- |${' ---: |'.repeat(STATS.length)}
${Object.entries(Object.groupBy(stats, row => row.job)).map(([job, rows]) => `| ${job} | ` + STATS.map(stat => {
    const value = average(rows.map(row => row.stats[stat]));
    return `${format(value.single)}／${format(value.crowd)}／${format(value.survival)}`;
  }).join(' | ') + ' |').join('\n')}

## 偏離的卡片

${table(flagged(cards), id => reportName(cardNames, id))}

## 偏離的裝備

裝備數值為相對標準配裝同欄位底材的差異。

${table(flagged(items), id => reportName(itemNames, id))}

## 需要模擬的物品

這些物品含有模型無法換算的機制，不能只憑上面的數字判定偏弱。

- 卡片：${cards.filter(row => row.status === '需模擬').map(row => `${reportName(cardNames, row.id)}（${row.uncovered.join('、')}）`).join('；') || '無'}
- 裝備：${items.filter(row => row.status === '需模擬').map(row => `${reportName(itemNames, row.id)}（${row.uncovered.join('、')}）`).join('；') || '無'}

## 關卡 GS 門檻

| 關卡 | 建議等級上緣 | GS 門檻 |
| --- | ---: | ---: |
${[...STAGES].sort((a, b) => a.level - b.level).map(stage => `| ${stage.id} | ${stage.level} | ${stage.gate.gsMin} |`).join('\n')}
`;
  return { text, cards, items, stats };
}

/** 替換報告內唯一一對標記之間的內容。標記缺失、重複或順序錯誤時拋出例外。 */
export function replaceReportResults(report, results) {
  const sections = report.split(/^(<!-- balance-model:(?:start|end) -->)(?=\r?$)/m);
  if (sections.length !== 5 || sections[1] !== REPORT_START || sections[3] !== REPORT_END) {
    throw new Error(`REPORT.md 必須依序包含各一個 ${REPORT_START} 和 ${REPORT_END} 標記。`);
  }
  const newline = sections[2].startsWith('\r\n') ? '\r\n' : '\n';
  sections[2] = `${newline}${newline}${results.trimEnd().replaceAll('\n', newline)}${newline}${newline}`;
  return sections.join('');
}

/** 將尚未收錄的物品加入本次程序的目錄副本，並與既有同組物品比較。 */
function evaluateDraft(profiles, kind, file) {
  const draft = JSON.parse(fs.readFileSync(file, 'utf8'));
  const card = kind === 'card';
  const required = card ? ['id', 'compound', 'tier', 'bonuses'] : ['id', 'slot', 'bonuses'];
  const missing = required.filter(key => draft[key] === undefined);
  if (missing.length) throw new Error(`草稿缺少欄位：${missing.join('、')}。`);
  const catalog = card ? CARD_CATALOG : EQUIPMENT_CATALOG;
  if (catalog[draft.id]) throw new Error(`編號 ${draft.id} 已被使用，請改用新編號。`);
  catalog[draft.id] = { name: '', englishName: '', icon: '', image: '', monster: '', cardSlots: 0, ...draft };
  const evaluate = card ? evaluateCard : evaluateItem;
  const peers = Object.values(catalog).filter(item => (card || isRated(item)) && item.id !== draft.id &&
    (card ? item.compound === draft.compound && item.tier === draft.tier : item.slot === draft.slot && item.wtype === draft.wtype));
  const [row] = judge([draft, ...peers].map(item => evaluate(profiles, item)).filter(Boolean)).filter(item => item.id === draft.id);
  if (!row) throw new Error('沒有職業可以使用這件物品。');
  if (!card && (draft.base?.atk || draft.base?.def)) {
    console.log('注意：正式規則依武器類型、階級與品質計算攻防，不讀取 base 的 atk 與 def 數值。');
  }
  return row;
}

if (import.meta.main) {
  const args = Object.fromEntries(process.argv.slice(2).map(arg => arg.split('=')));
  const profiles = createProfiles();
  const kind = ['card', 'item'].find(key => args[key]);
  if (kind) {
    const row = evaluateDraft(profiles, kind, args[kind]);
    console.log(`單體 ${format(row.single)}　清怪 ${format(row.crowd)}　生存 ${format(row.survival)}　經濟 ${format(row.economy)}（pt）`);
    console.log(`戰力 ${format(row.pt)}，與 ${row.group} 中位數相差 ${format(row.deviation)}：${row.status}`);
    console.log(`最受益職業 ${row.best.job}（${format(row.best.pt)} pt），適用 ${row.jobs} 個職業。`);
    if (row.uncovered.length) console.log(`未換算的機制：${row.uncovered.join('、')}`);
  } else {
    const { text, cards, items } = buildReport(profiles);
    const output = resolve(import.meta.dirname, '../../../docs/balance-model/REPORT.md');
    const report = fs.readFileSync(output, 'utf8');
    fs.writeFileSync(output, replaceReportResults(report, text));
    console.log(`已評估 ${PHASES.length * new Set(profiles.map(p => p.job)).size} 組配裝、${cards.length} 張卡片、${items.length} 件裝備。`);
  }
}
