// 卡片數值平衡探針：沿用 simulate-expedition 的合成角色，但自帶戰鬥迴圈，
// 讓每次選卡後可注入「預算」（傷害、減傷、冷卻）。不修改任何現有檔案，避免與卡池實作衝突。
import { createStaticModuleLoader } from '../load-static-module.mjs';
import { resolve } from 'node:path';

const root = resolve(import.meta.dirname, '../..');
const load = createStaticModuleLoader(root);
const { FIELD_EASE } = load('src/game/stages/first-expedition.ts');
const { DefaultBattleSimulator } = load('src/game/runtime/battle-simulator.ts');
const { createCharacter, DEFAULT_CHARACTER_LOOK, initialStats, remainingStatPoints } = load('src/game/characters/index.ts');
const { normalizeAccountStash } = load('src/game/inventory/account-stash.ts');
const { getWorldEntryForStage } = load('src/game/stages/world-map.catalog.ts');
const { prepareHunt } = load('src/game/modes/expedition/hunt.ts');
const { applyHuntLevel } = load('src/game/difficulty/hunt-rewards.ts');
const { DEFAULT_DIFFICULTY } = load('src/game/difficulty/difficulty.catalog.ts');
const { arenaVersionRules, expeditionConfigs } = load('src/game/modes/expedition/expedition-config.ts');
const { BASE_LIMITS } = load('src/game/equipment/base-progress.ts');
const { getBaseJob } = load('src/game/jobs/jobs.rules.ts');
const { jobSkillIds } = load('src/game/skills/expedition-catalog.ts');
const { ACTIVE_SKILL_SPECS } = load('src/game/skills/skill-specs.catalog.ts');
const { RUN_ITEM_SPECS } = load('src/game/run-items/run-item-specs.catalog.ts');
const { SKILL_LEVEL_TABLE } = load('src/game/skills/skill-levels.catalog.ts');
const { addSkillMod } = load('src/game/characters/stats/stat-accumulator.ts');
const { computeCharacterGearScore } = load('src/game/equipment/stats/gear-score.ts');

export const WEAPONS = {
  knight: 1402, crusader: 1104, wizard: 1601, sage: 1550, hunter: 1701, bard: 1901, priest: 1601,
  monk: 1501, assassin: 1252, rogue: 1201, blacksmith: 1301, alchemist: 1301, star_gladiator: 1801, soul_linker: 1601,
};
const ARMOR = { head_top: 2207, armor: 2302, garment: 2502, shoes: 2402 };
// 校準用完整十格：再加中下頭飾與兩個飾品
const FULL_EXTRA = { head_mid: 2205, head_low: 2265, acc1: 2603, acc2: 2604 };

/** 低等級合成角色的配點：把預算依「主屬性、體力、敏捷」分配，與 simulate-expedition 的 growthLevel 相同。 */
function allocate(job, level) {
  const stats = { str: 1, dex: 1, agi: 1, vit: 1, int: 1, luk: 1 };
  const primary = ['wizard', 'sage', 'priest', 'soul_linker'].includes(job) ? 'int' : ['hunter', 'bard'].includes(job) ? 'dex' : 'str';
  const order = [primary, 'vit', primary, 'agi', 'vit'];
  for (let pass = 0; pass < 99; pass++) {
    let changed = false;
    for (const key of order) {
      if (stats[key] >= 99) continue;
      stats[key]++;
      if (remainingStatPoints(level, stats) < 0) stats[key]--; else changed = true;
    }
    if (!changed) break;
  }
  return stats;
}

/**
 * 把裝備分數補到目標值：缺口按 5 成傷害、3 成最大血量百分比、2 成護甲分配到每件裝備的詞綴。
 * 這是「穿該階裝備」的代理：關卡的裝備分數門檻（gsMin）就是遊戲自己定的該階裝備強度。
 */
function matchGearScore(character, inventory, target) {
  const score = () => computeCharacterGearScore(character, normalizeAccountStash({ inventory }));
  const base = inventory.map(item => item.affixes.map(a => ({ ...a })));
  // 以倍率 k 對每件裝備補詞綴（GS 經校準後非線性，用二分搜尋逼近）。
  const apply = k => inventory.forEach((item, i) => {
    item.affixes = base[i].map(a => ({ ...a }));
    for (const [stat, v] of [['damageMult', 0.25 * k / 250], ['maxHpPct', 0.35 * k / 180], ['armor', Math.max(1, Math.round(0.4 * k / 4))]]) {
      item.affixes.push({ stat, tier: 1, value: v });
    }
  });
  apply(0);
  if (score() >= target) return;
  let lo = 0, hi = target;
  for (let i = 0; i < 4 && (apply(hi), score() < target); i++) hi *= 4;
  for (let i = 0; i < 24; i++) { const mid = (lo + hi) / 2; apply(mid); if (score() < target) lo = mid; else hi = mid; }
  apply(hi);
}

/** 建立合成角色。armor 為 true 時加上同階四件防具（職業不合法的防具會被略過）。 */
export function outfit({ job, spec = 0, tier = 2, level = 40, armor = true, weapon = true, jobLevel = 10, stats: given, targetGs, fullSlots = !!targetGs, quality = targetGs ? 5 : 2 }) {
  const base = getBaseJob(job);
  const hero = createCharacter({ name: 'Sample', slot: 0, job: base, stats: initialStats(), look: DEFAULT_CHARACTER_LOOK },
    { id: 'simulation', characters: [], createdAt: 1 });
  const stats = given ?? (level < 40 ? allocate(job, level) : { str: 10, dex: 10, agi: 10, vit: 10, int: 10, luk: 10 });
  if (level >= 99) Object.assign(stats, { vit: 95, dex: 90, agi: 34 });
  if (remainingStatPoints(level, stats) < 0) throw Error('配點超出預算');
  const core = jobSkillIds(job, { job, spec }).find(id => {
    const s = ACTIVE_SKILL_SPECS[id];
    return s && !s.needsShield && !s.weapons?.length && !id.startsWith('atk_');
  });
  const limits = BASE_LIMITS[tier];
  const slots = { ...(weapon && { weapon: WEAPONS[job] }), ...(armor && ARMOR), ...(fullSlots && FULL_EXTRA) };
  const equipped = {};
  const inventory = Object.entries(slots).map(([uid, itemId]) => {
    equipped[uid] = uid;
    return { uid, itemId, cards: Array(limits.cards).fill(null), affixes: [], quality, tier, ilvl: 30,
      refine: limits.refine, baseProgress: { tier, fp: limits.fp, ...(tier > 1 && { branch: uid === 'weapon' ? 'power' : 'defense' }) } };
  });
  const character = { ...hero, job, spec, promotion: job, level, jobLevel, stats, equipped,
    expedition: { core: core ?? null, banished: [] } };
  if (targetGs) matchGearScore(character, inventory, targetGs);
  return { character, core, stash: normalizeAccountStash({ inventory }) };
}

/**
 * 使用 stageCalibration 時，啟用狩獵首領階段、擴充裝備及機制走位。未結算時回傳 unfinished。
 * 跑一場。budget = { dmg, cd, dr } 為「每次選卡」的預算：
 *   dmg 每張卡讓全技能傷害 +dmg（加法，沿用 mods.dmg），cd 為冷卻加成，dr 為每張卡的承傷折減（乘法，上限 maxDr）。
 * onPick(sim, card, n) 可選，用於接上真實卡片資料。
 */
export function run({ job = 'hunter', spec = 0, tier = 2, level = 40, armor = true, weapon = true, jobLevel, stats, hpMult, atkMult, ease, difficulty = 'normal',
  seed = 1, stageId = 'prontera', targetGs, monsterLevel, stageCalibration = false, calibration, hitLog, offerLog, forceItem, mech, prio = [], prioFirst = false, forceSkill, sample, tickHook, density = 1, aoeBonus = 0, mvpDamage = 1, bossShieldCd = 0, v2, boltPerLevel, budget = {}, strategy = 'single', onPick, choose, maxDr = 0.6 }) {
  if (ease) Object.assign(FIELD_EASE, ease);
  const { character, core, stash } = outfit({ job, spec, tier, level, armor, weapon, jobLevel, stats, targetGs });
  const settings = applyHuntLevel(DEFAULT_DIFFICULTY, difficulty);
  const hunt = prepareHunt(getWorldEntryForStage(stageId, true), settings);
  const { initial } = expeditionConfigs({
    character, stageId, stash, difficulty: settings, expandedContent: true, ...(hunt && { hunt }),
    ...(stageCalibration && { expansionGearRules: true, ...(hunt && { bossPhaseRules: 1 }) }),
    standaloneBalanceRules: true, gearEffectRules: 2, skillLevelAffixRules: true, overflowRules: true,
  }, { seed, rules: arenaVersionRules(), debugEvents: false, walkGrid: null, isWalkable: () => true });
  const sim = new DefaultBattleSimulator();
  // monsterLevel：用怪物等級規則（保留首圖開場規則）；calibration 覆寫該關的血量與傷害倍率。
  sim.init(monsterLevel ? { ...initial, monsterLevelRules: true, dynamicLevelRules: false,
    ...(calibration && { levelCalibrationOverride: calibration }) } : initial);
  const basic = sim.skills[0].id;
  if (density !== 1) {
    // 探針專用：縮放每秒生成數與同場上限（只改工作副本的運行時資料）
    for (const w of sim.waveState.script.waves) { w.perSecond *= density; w.maxAlive = Math.max(1, Math.round(w.maxAlive * density)); }
  }
  if (hpMult) sim.waveState.script.mobHpMult = (sim.waveState.script.mobHpMult ?? 1) * hpMult;
  if (atkMult) sim.waveState.script.mobAtkMult = (sim.waveState.script.mobAtkMult ?? 1) * atkMult;
  const aoeSeen = new Set();
  const mvpSeen = new Set();
  let lastMantle = -1e9;
  const DEFENSE_ITEMS = ['e_armor', 'p_armor', 'e_hp', 'p_hp', 'p_regen', 'b_regen', 'b_lifesteal', 'e_dodge'];
  // single＝只優先核心技能；defense＝核心技能加上寶箱優先拿防禦類消耗品
  const priority0 = strategy === 'basic' ? ['basic'] : strategy === 'single' ? [core]
    : strategy === 'defense' ? [core, ...DEFENSE_ITEMS]
    : strategy === 'defense2' ? [core, ...DEFENSE_ITEMS, 'd_vit'] : [];  // defense2＝再加上 VIT 料理
  const priority = prioFirst ? [...prio, ...priority0] : [...priority0, ...prio];
  const step = 1000 / 60;
  const maxTicks = Math.ceil((sim.waveState.script.runLengthSec + 240) * 1000 / step);
  let picks = 0;
  let dr = 1;
  const origHurt = sim.hurtPlayer;
  sim.hurtPlayer = function (raw, ...rest) { hitLog?.push([Math.round(sim.elapsedMs / 1000), Math.round(raw), rest[0]?.defId ?? '?', rest[0]?.tier ?? '']); return origHurt.call(this, raw * dr, ...rest); };
  const timeline = [];
  let forced = 0, forceOffered = false, forcedIdx = -1;
  const picked = [];
  const mechs = {};
  let maxShield = 0;
  // 每 200 毫秒讀一次畫面可見的機制。用一般移動輸入應對鐘罩與王座，保留碰撞及傷害。
  let movement = { moveX: 0, moveY: 0 };
  const mechanics = stageCalibration && (stageId === 'payon_cave' || stageId === 'goblin_throne');
  for (let tick = 0; tick < maxTicks && !sim.summary; tick++) {
    if (mechanics && tick % 12 === 0 && sim.elapsedMs >= 175000) {
      const { player, monsters } = sim.getState();
      const bell = monsters.find(m => m.moonBell && !m.moonBell.tolled)?.moonBell;
      const target = bell?.sealed ? monsters.find(m => m.defId === 'cat_o_nine_tail')
        : bell ?? monsters.find(m => m.goblinThrone?.mode === 'fight');
      const dx = target ? target.x - player.x : 0;
      const dy = target ? target.y - player.y : 0;
      const distance = Math.hypot(dx, dy);
      movement = distance > 60 ? { moveX: dx / distance, moveY: dy / distance } : { moveX: 0, moveY: 0 };
    }
    sim.stepIntermediate(step, movement);
    sim.drainEvents();
    while (sim.pendingPicker) {
      const cards = sim.pendingPicker.choices;
      if (forceSkill && !sim.skills.some(x => x.id === forceSkill) && sim.skills.length > 1) {
        // 探針專用：把一張「新技能」卡換成指定技能，模擬一定會學到
        const spec = ACTIVE_SKILL_SPECS[forceSkill];
        // 換掉一張非新技能卡，避免奪走原本會學到的輸出技能
        const slot = cards.findLast(c => c.kind !== 'new_skill');
        if (slot && spec) Object.assign(slot, { id: 'new:' + forceSkill, kind: 'new_skill', targetId: forceSkill, rarity: 0,
          titleKey: spec.name, descriptionKey: 'skill.picker.newSkill', icon: spec.icon, descriptionArgs: undefined,
          aspect: undefined, amount: undefined, effect: undefined, lines: undefined, levels: undefined });
        if (slot) forcedIdx = cards.indexOf(slot);
      }
      if (forceItem && forced < forceItem.times) {
        // 探針專用：把寶箱的藥水格換成指定藥水（只在藥水格空著或已是該藥水時），模擬「保證出現」
        const spec = RUN_ITEM_SPECS[forceItem.id];
        const held = sim.runItemSlots.get('potion');
        const potion = cards.find(c => c.kind === 'run_item' && c.descriptionKey === 'potion');
        if (potion && spec && (!held || held.item === forceItem.id)) {
          const value = Math.max(1, Math.round((spec.range[0] + (spec.range[1] - spec.range[0]) * potion.rarity / 4) * (spec.unit ? 1 : 100))) / (spec.unit ? 1 : 100);
          Object.assign(potion, { id: 'run_item:' + spec.id + ':' + potion.rarity, targetId: spec.id, titleKey: spec.name,
            icon: String(spec.icon), amount: value, descriptionArgs: { value } });
          forceOffered = true;
        }
      }
      offerLog?.push(cards.map(c => c.kind + ':' + c.targetId));
      // v2 規則（Arvin 12/16）：升級只抽技能卡，寶箱只掉藥水與靈藥類，不出祝福
      const banned = c => v2 && c.kind === 'run_item' && c.descriptionKey === 'blessing';
      let pick = 0, best = Infinity;
      if (mech) {
        const m = cards.findIndex(c => c.effect && mech.some(e => c.effect === 'battle.card.' + e));
        if (m >= 0) { best = -1; pick = m; }
      }
      for (const [i, c] of cards.entries()) {
        if (best === -1) break;
        if (banned(c)) continue;
        const idx = priority.indexOf(c.targetId === basic ? 'basic' : c.targetId);
        if (idx >= 0 && idx < best) { pick = i; best = idx; }
      }
      if (choose) { const i = choose(cards, sim); if (i >= 0) pick = i; }
      if (banned(cards[pick])) pick = Math.max(0, cards.findIndex(c => !banned(c)));
      if (forcedIdx >= 0) { pick = forcedIdx; forcedIdx = -1; }
      if (forceOffered) { pick = cards.findIndex(c => c.targetId === forceItem.id); forced++; forceOffered = false; }
      const card = cards[pick];
      picked.push(card);
      if (card.effect?.startsWith('battle.card.')) mechs[card.effect] = (mechs[card.effect] ?? 0) + 1;
      sim.choosePickerOption(pick);
      picks++;
      if (budget.dmg || budget.cd) for (const s of sim.skills) s.mods = addSkillMod(s.mods, { dmg: budget.dmg ?? 0, cd: budget.cd ?? 0 });
      if (budget.dr) dr = Math.max(1 - maxDr, dr * (1 - budget.dr));
      if (boltPerLevel && ['firebolt', 'coldbolt', 'lightning'].includes(card.targetId)) {
        // 探針專用：boltPerLevel＝每 N 級自動 +1 發（N 為數字；true 視為 1）。
        // 實作的投射物數只來自卡片，不隨等級增加；這裡把「解鎖發數」直接寫進 mods.count，再扣掉卡片自己加的。
        const slot = sim.skills.find(x => x.id === card.targetId);
        if (slot) {
          const n = boltPerLevel === true ? 1 : boltPerLevel;
          const cardCount = slot.history.reduce((a, e) => a + (e.aspect === 'count' ? e.amount : 0), 0);
          const auto = Math.min(9, Math.floor((slot.level - 1) / n));
          slot.mods = addSkillMod(slot.mods, { count: cardCount + auto - slot.mods.count });
        }
      }
      if (aoeBonus) {
        // 探針專用：範圍技能（aoe／zone）傷害一次性 +aoeBonus
        for (const sl of sim.skills) {
          const t = ACTIVE_SKILL_SPECS[sl.id]?.type;
          if (!sl.isBasic && (t === 'aoe' || t === 'zone') && !aoeSeen.has(sl.id)) { aoeSeen.add(sl.id); sl.mods = addSkillMod(sl.mods, { dmg: aoeBonus }); }
        }
      }
      onPick?.(sim, card, picks);
    }
    if (mvpDamage !== 1 || bossShieldCd) {
      const boss = sim.monsters.find(m => !m.dead && m.tier === 'mvp');
      if (boss) {
        // 探針專用：對 MVP 傷害 ×mvpDamage（等同把首領血量除以倍率，只縮一次）
        if (mvpDamage !== 1 && !mvpSeen.has(boss.id)) { mvpSeen.add(boss.id); boss.hp /= mvpDamage; if (boss.maxHp) boss.maxHp /= mvpDamage; }
        // 探針專用：首領戰期間外套護盾破了就每 bossShieldCd 秒補回（不受 20 秒冷卻限制）
        if (bossShieldCd && sim.shield <= 0 && sim.elapsedMs - lastMantle >= bossShieldCd * 1000 && maxShield > 0) { sim.shield = maxShield; lastMantle = sim.elapsedMs; }
      }
    }
    tickHook?.(sim);
    if (sample && tick % 1800 === 0) sample(sim);
    if (sim.shield > maxShield) maxShield = sim.shield;
    if (tick % 3600 === 0) timeline.push({ s: Math.round(sim.elapsedMs / 1000), lv: sim.level, hp: Math.round(sim.hp) });
  }
  const r = sim.summary;
  if (stageCalibration && (!r || r.aborted)) return { outcome: 'unfinished', seed };
  if (!r || r.aborted) throw new Error('未正常結算');
  const items = {}; for (const c of picked) if (c.kind === 'run_item') items[c.targetId] = (items[c.targetId] ?? 0) + 1;
  const boss = sim.monsters.find(m => m.defId === 'mastering' && !m.dead);
  return { bossLeft: boss ? Math.round(boss.hp / (boss.maxHp ?? boss.hp) * 100) : null, maxShield: Math.round(maxShield), mantleCasts: sim.skills.find(x => x.id === 'psi_mantle')?.casts ?? 0, items, mechs, outcome: r.victory ? 'victory' : 'death', summary: r, seed, elapsedMs: r.elapsedMs, level: r.levelReached, kills: r.kills, picks,
    bossMs: sim.mvpsDefeated.length ? 1 : null, timeline };
}
