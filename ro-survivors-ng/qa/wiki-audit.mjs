#!/usr/bin/env node
/**
 * 比對本機原作與 Angular 百科。各章以初次開啟時的子頁計量。
 * node qa/wiki-audit.mjs <原作網址> <新版網址> [--profile desktop-zh|mobile-zh] [--out <目錄>] [--responsive] [--skill-targets]
 * --skill-targets 從桌面技能章逐一讀取各職業卡片。手機仍依一般模式量測。
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { parseArgs } from 'node:util';
import { launchChrome } from './cdp.mjs';

const PROFILES = {
  'desktop-zh': { width: 1280, height: 800, mobile: false },
  'mobile-zh': { width: 390, height: 844, mobile: true },
};
const SHOTS = {
  start: '22-wiki-start', stats: '23-wiki-stats', gear: '24-wiki-gear', stages: '25-wiki-stages',
};
const SIDES = {
  orig: {
    window: '#wiki:not(.hidden)', nav: '#wk-nav .wk-nav-card[data-sec]',
    active: '#wk-nav .wk-nav-card.sel', sectionAttr: 'data-sec', detail: '#wk-detail',
  },
  ng: {
    window: 'dialog.wiki-window[open] ro-wiki-dialog', nav: 'ro-wiki-dialog .wk-nav-card[data-section]',
    active: 'ro-wiki-dialog .wk-nav-card[aria-current="true"]', sectionAttr: 'data-section',
    detail: 'ro-wiki-dialog .wk-detail',
  },
};
const CARD_SELECTORS = {
  steps: '.wk-step, .wk-step-card',
  mini: '.wk-mini',
  stats: '.wk-stat',
  quality: '.wk-qcard',
  items: '.wk-item',
  deity: '.wk-deity-sk',
  jobs: '.wk-job',
  gear: '.wk-gear, .wk-card',
  skills: '.wk-skill',
  stages: '.wk-stage',
  npcs: '.wk-npc',
  pets: '.wk-pet',
};
const RESPONSIVE_CARDS = {
  ...CARD_SELECTORS,
  chips: '.wk-chip',
  flow: '.wk-pipe-step',
  damage: '.wk-hit-big',
  progress: '.wk-trio-c',
  tips: '.wk-tip',
  formulas: '.wk-formula',
};

function localUrl(raw) {
  const url = new URL(raw);
  if (url.protocol !== 'http:' || url.hostname !== '127.0.0.1') {
    throw new Error('百科驗收網址須使用本機 127.0.0.1');
  }
  return url.href;
}

async function activate(cdp, selectors, id) {
  const target = selectors.nav + '[' + selectors.sectionAttr + '="' + id + '"]';
  await cdp.click(target);
  await cdp.wait(() => cdp.evaluate((active, attr, id) =>
    document.querySelector(active)?.getAttribute(attr) === id,
  selectors.active, selectors.sectionAttr, id), { label: '百科切換到 ' + id });
  await cdp.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function measure(cdp, selectors, id, responsive) {
  const metrics = await cdp.evaluate(({ detail, nav, window }, cardSelectors, chapter, responsiveCards) => {
    const root = document.querySelector(detail);
    const visible = (element) =>
      element.getClientRects().length > 0 && getComputedStyle(element).visibility !== 'hidden';
    const contents = (selector) => [...root.querySelectorAll(selector)].filter(visible);
    const text = (element) => element.textContent.replace(/\s+/gu, ' ').trim();
    const metric = (element) => {
      if (!element) return null;
      const rect = element.getBoundingClientRect();
      const style = getComputedStyle(element);
      return {
        w: Math.round(rect.width * 10) / 10, h: Math.round(rect.height * 10) / 10,
        fontSize: style.fontSize, fontWeight: style.fontWeight, lineHeight: style.lineHeight, padding: style.padding,
        gap: style.gap, borderRadius: style.borderRadius, minHeight: style.minHeight,
        gridTemplateColumns: style.gridTemplateColumns, zoom: style.zoom,
      };
    };
    const cardSelector = Object.values(cardSelectors).join(', ');
    const bannerSelector = '.wk-banner';
    const inBanner = (element) => Boolean(element.closest(bannerSelector));
    const inCard = (element) => Boolean(element.closest(cardSelector));
    const allParagraphs = contents('p');
    const paragraphs = allParagraphs.filter((element) => !inBanner(element) && !inCard(element));
    const headings = contents('.box-title, h1, h2, h3, h4, h5, h6')
      .filter((element) => !inBanner(element) && !inCard(element));
    const tables = contents('table').map((table) => {
      const rows = [...table.tBodies].flatMap((body) => [...body.rows]).filter(visible);
      const geometry = metric(table);
      return {
        header: table.tHead ? [...table.tHead.rows].map((row) => [...row.cells].map(text)) : [],
        rows: rows.length,
        width: geometry.w,
        height: geometry.h,
        ...(chapter === 'gear' ? {
          cells: rows.map((row) => [...row.cells].map(text)),
          rowHeights: rows.map((row) => metric(row).h),
        } : {}),
      };
    });
    const cards = Object.fromEntries(Object.entries(cardSelectors)
      .map(([kind, selector]) => [kind, contents(selector).length])
      .filter(([, count]) => count > 0));
    const navCard = document.querySelector(nav);
    const dialog = document.querySelector(window);
    const bold = contents('b, strong');
    const boldProse = bold.filter((element) => element.closest('p, .wk-tip'));
    const boldLabels = bold.filter((element) => !element.closest('p, .wk-tip'));
    const scrollbar = getComputedStyle(root, '::-webkit-scrollbar');
    const thumb = getComputedStyle(root, '::-webkit-scrollbar-thumb');
    const data = {
      paragraphCount: paragraphs.length,
      styledParagraphCount: paragraphs.filter((element) => element.classList.contains('wk-p')).length,
      bannerParagraphCount: allParagraphs.filter(inBanner).length,
      cardParagraphCount: allParagraphs.filter(inCard).length,
      headingCount: headings.length,
      cardCount: contents(cardSelector).length,
      shortcutCount: contents('.wk-jump').length,
      cards, tables,
      emphasis: {
        totalCount: bold.length,
        proseCount: boldProse.length,
        labelCount: boldLabels.length,
        prose: boldProse.map(text),
      },
      scroll: {
        overflowY: getComputedStyle(root).overflowY,
        visible: root.scrollHeight > root.clientHeight,
        viewportHeight: root.clientHeight,
        contentHeight: root.scrollHeight,
        occupiedWidth: root.offsetWidth - root.clientWidth,
        width: scrollbar.width,
        thumb: { color: thumb.backgroundColor, borderWidth: thumb.borderTopWidth, radius: thumb.borderTopLeftRadius },
      },
      layout: {
        window: metric(dialog?.querySelector('.wiki-window, .ro-window') ?? dialog),
        navCard: metric(navCard),
        navFace: metric(navCard?.querySelector('.wk-face, .wk-nav-icon')),
        search: metric(dialog?.querySelector('#wk-search, .wk-search')),
        banner: metric(root.querySelector('.wk-banner')),
        detailCard: metric(root.querySelector('.wk-box')),
        paragraph: metric(paragraphs[0]),
        table: metric(root.querySelector('table')),
      },
    };
    if (responsiveCards) {
      const readEntries = (elements) => elements.map((element) => {
        const content = text(element);
        const heading = element.querySelector('b, strong, h3, h4');
        const caption = element.querySelector('small, .wk-step-card p');
        return {
          label: (heading ? text(heading) : content).slice(0, 80),
          textLength: content.length,
          ...metric(element),
          titleFont: heading ? getComputedStyle(heading).fontSize : null,
          smallFont: caption ? getComputedStyle(caption).fontSize : null,
        };
      });
      data.responsive = {
        detail: metric(root),
        bannerTitle: metric(root.querySelector('.wk-banner h3, .wk-banner .stg-banner-text > b')),
        paragraphs: readEntries(paragraphs),
        cards: Object.fromEntries(Object.entries(responsiveCards)
          .map(([kind, selector]) => [kind, readEntries(contents(selector))])
          .filter(([, entries]) => entries.length)),
        tables: contents('table').map((element) => ({
          label: element.tHead ? text(element.tHead).slice(0, 80) : '',
          ...metric(element),
          tableLayout: getComputedStyle(element).tableLayout,
          wrapper: metric(element.closest('.wk-table-wrap') ?? element.parentElement),
          rows: [...element.rows].filter(visible).map((row) => ({
            label: row.cells.length ? text(row.cells[0]).slice(0, 48) : '',
            ...metric(row),
            cells: [...row.cells].map((cell) => ({
              ...metric(cell), text: text(cell), fontFamily: getComputedStyle(cell).fontFamily,
            })),
          })),
        })),
      };
      if (chapter === 'damage') {
        data.responsive.damageSourceBorders = contents('.wk-trio-c').map((card) => {
          const { borderTopWidth, borderTopColor } = getComputedStyle(card);
          return { borderTopWidth, borderTopColor };
        });
      }
      if (chapter === 'skills') {
        data.responsive.skillDetails = contents('.wk-skill').map((card) => ({
          id: card.dataset.sk,
          type: text(card.querySelector('.wk-skill-head small')),
          tags: [...card.querySelectorAll('.wk-tag')].map(text),
        }));
      }
    }
    if (chapter === 'stages') {
      const viewport = root.getBoundingClientRect();
      data.stageLabels = contents('.wk-stage').map((card) => ({
        title: text(card.querySelector('.wk-stage-body > b, .wk-stage-body > h4')),
        level: text(card.querySelector('.wk-stage-top > span')),
        requirements: [...card.querySelectorAll('.wk-stage-row .stg-req')].map((element) => {
          const rect = element.getBoundingClientRect();
          return { text: text(element), visibleInDetail: rect.top >= viewport.top && rect.bottom <= viewport.bottom };
        }),
      }));
    }
    if (chapter === 'gear') {
      data.paragraphs = paragraphs.map(text);
      const tier = paragraphs.find((paragraph) => /ATK.*10%/u.test(text(paragraph)));
      if (tier) {
        data.emphasis.tier = {
          text: text(tier),
          fontWeight: getComputedStyle(tier).fontWeight,
          fontFamily: getComputedStyle(tier).fontFamily,
          bold: [...tier.querySelectorAll('b, strong')].map((element) => ({
            text: text(element), fontWeight: getComputedStyle(element).fontWeight,
          })),
          nunito: [...document.fonts].filter(({ family }) => family.replaceAll(/["']/gu, '') === 'Nunito')
            .map(({ status }) => status),
        };
      }
      data.order = contents('.box-title, p, table, .wk-tip, .wk-grid4')
        .filter((element) => !inBanner(element) && !inCard(element))
        .map((element) => {
          if (element.matches('table')) return { kind: 'table', text: element.tHead ? text(element.tHead) : '' };
          if (element.matches('.wk-grid4')) return { kind: 'grid', cards: element.children.length };
          return { kind: element.matches('.box-title') ? 'heading' : element.matches('p') ? 'paragraph' : 'tip', text: text(element) };
        });
    }
    const probes = {
      gear: [[paragraphs.find((paragraph) => /ATK.*10%/u.test(text(paragraph))), ['25–45 ATK', 'MATK', '10%', 'DEF', '×2']]],
      stages: [[paragraphs[0], ['MVP', '50']], [root.querySelector('.wk-tip'), ['1']]],
    }[chapter];
    if (probes) {
      data.fonts = {
        loaded: [...document.fonts].filter(({ status }) => status === 'loaded')
          .map(({ family, weight }) => ({ family, weight })),
        samples: probes.map(([element, terms], index) => {
          if (!element) return null;
          element.dataset.wikiFontProbe = index;
          const walker = document.createTreeWalker(element, NodeFilter.SHOW_TEXT);
          const nodes = [];
          for (let node = walker.nextNode(); node; node = walker.nextNode()) nodes.push(node);
          return terms.flatMap((term) => {
            const parent = nodes.find((node) => node.textContent.includes(term))?.parentElement;
            if (!parent) return [];
            const style = getComputedStyle(parent);
            return [{ term, family: style.fontFamily, weight: style.fontWeight, marked: Boolean(parent.closest('b, strong')) }];
          });
        }),
      };
    }
    return data;
  }, selectors, CARD_SELECTORS, id, responsive ? RESPONSIVE_CARDS : null);
  if (metrics.fonts) {
    try {
      const { root } = await cdp.send('DOM.getDocument', { depth: 0 });
      metrics.fonts.platform = [];
      for (let index = 0; index < metrics.fonts.samples.length; index++) {
        const selector = selectors.detail + ' [data-wiki-font-probe="' + index + '"]';
        const { nodeId } = await cdp.send('DOM.querySelector', { nodeId: root.nodeId, selector });
        metrics.fonts.platform.push(nodeId ? (await cdp.send('CSS.getPlatformFontsForNode', { nodeId })).fonts : []);
      }
    } finally {
      await cdp.evaluate(() => {
        document.querySelectorAll('[data-wiki-font-probe]').forEach((element) => delete element.dataset.wikiFontProbe);
      });
    }
  }
  return metrics;
}

async function auditSide(side, url, profile, out, responsive, skillTargets) {
  const selectors = SIDES[side];
  const cdp = await launchChrome(PROFILES[profile]);
  try {
    if (side === 'ng') {
      await cdp.send('Page.addScriptToEvaluateOnNewDocument', {
        source: "localStorage.setItem('ro-survivors:settings', JSON.stringify({ lang: 'zh-TW', expandedContent: false }));",
      });
    }
    await cdp.goto(url);
    await cdp.wait('#sp-lang .sp-lang-btn', { timeoutMs: 30_000 });
    await cdp.click('#sp-lang .sp-lang-btn');
    await cdp.click('#sp-lang [data-lang="zh-TW"]');
    await cdp.wait('#wiki-btn', { timeoutMs: 30_000 });
    await cdp.click('#wiki-btn');
    await cdp.wait(selectors.window);
    await cdp.wait(() => cdp.evaluate((selector) =>
      [...document.querySelectorAll(selector)].some((card) => /裝備與精煉/u.test(card.textContent)),
    selectors.nav), { label: '百科使用正體中文' });

    await cdp.evaluate(() => document.fonts.ready.then(() => true));
    await cdp.send('DOM.enable');
    await cdp.send('CSS.enable');
    const ids = await cdp.evaluate(({ nav, sectionAttr }) => [...document.querySelectorAll(nav)]
      .map((link) => link.getAttribute(sectionAttr)), selectors);
    const directory = out && path.join(out, profile, side);
    if (directory) await mkdir(directory, { recursive: true });
    const comparisons = directory && side === 'ng' && responsive && path.join(out, profile, 'comparison');
    if (comparisons) await mkdir(comparisons, { recursive: true });
    const sections = {};
    for (const id of skillTargets ? ['skills'] : ids) {
      await activate(cdp, selectors, id);
      sections[id] = await measure(cdp, selectors, id, responsive);
      if (directory && (responsive || Object.hasOwn(SHOTS, id))) {
        await saveShot(cdp, (SHOTS[id] ?? 'wiki-' + id) + '.png', directory, comparisons, out, profile);
      }
      if (directory && responsive && id === 'skills') {
        await cdp.evaluate((detail) => document.querySelector(detail + ' .wk-skill').scrollIntoView({
          block: 'start', inline: 'nearest', behavior: 'instant',
        }), selectors.detail);
        await cdp.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
        await saveShot(cdp, 'wiki-skills-cards.png', directory, comparisons, out, profile);
      }
    }
    const skillJobs = skillTargets ? await measureSkillTargets(cdp, selectors.detail) : undefined;
    return { sections, skillJobs, blockedRequests: cdp.blockedRequests, consoleErrors: cdp.consoleErrors };
  } finally {
    await cdp.close();
  }
}

async function measureSkillTargets(cdp, detail) {
  const tabs = detail + ' .wk-jobbtn[data-sjob]';
  const jobs = await cdp.evaluate((selector) => [...document.querySelectorAll(selector)].map((tab) => ({
    id: tab.dataset.sjob, name: tab.textContent.trim(), rank: tab.classList.contains('dev') ? 2 : 1,
  })), tabs);
  if (!jobs.length) throw new Error('技能章沒有職業分頁');
  const skillList = detail + ' #wk-skill-list';
  for (const job of jobs) {
    const tab = tabs + '[data-sjob="' + job.id + '"]';
    const previous = await cdp.evaluate((selector, listSelector) => {
      const button = document.querySelector(selector);
      if (!button) throw new Error('找不到職業分頁 ' + selector);
      const list = document.querySelector(listSelector);
      if (!list) throw new Error('找不到技能卡清單');
      const selected = button.classList.contains('sel');
      const content = list.textContent;
      if (!selected) button.click();
      return { selected, content };
    }, tab, skillList);
    job.skills = await cdp.wait(() => cdp.evaluate((selector, listSelector, previous) => {
      const list = document.querySelector(listSelector);
      if (!list || !document.querySelector(selector + '.sel')) return null;
      // 詩人與舞孃共用技能。清單包含各職業的繼承說明，可辨識這次重繪。
      if (!previous.selected && list.textContent === previous.content) return null;
      const cards = [...list.querySelectorAll('.wk-skill[data-sk]')];
      if (!cards.length && !list.querySelector('.stg-empty')) return null;
      const normalize = (element) => element?.textContent.replace(/\s+/gu, ' ').trim() ?? '';
      return cards.map((card) => ({
        id: card.dataset.sk,
        name: normalize(card.querySelector('.wk-skill-head b')),
        target: normalize(card.querySelector('.wk-skill-tgt')),
      }));
    }, tab, skillList, previous), { label: '技能章已選取並更新清單 ' + job.id });
  }
  return jobs;
}

function skillTargetRows(origJobs, ngJobs) {
  const indexJobs = (jobs) => new Map(jobs.map((job) => [job.id, job]));
  const orig = indexJobs(origJobs);
  const ng = indexJobs(ngJobs);
  const readCap = (target) => {
    const match = /卡片最多\s*\+\s*(\d+)/u.exec(target);
    if (match) return Number(match[1]);
    return /卡片不會/u.test(target) ? 0 : null;
  };
  return [...new Set([...orig.keys(), ...ng.keys()])].flatMap((id) => {
    const before = orig.get(id);
    const after = ng.get(id);
    const job = before ?? after;
    const first = new Map(before?.skills.map((skill) => [skill.id, skill]));
    const last = new Map(after?.skills.map((skill) => [skill.id, skill]));
    const ids = [...new Set([...first.keys(), ...last.keys()])];
    return (ids.length ? ids : ['']).map((skillId) => {
      const original = first.get(skillId);
      const updated = last.get(skillId);
      const origCap = readCap(original?.target ?? '');
      const ngCap = readCap(updated?.target ?? '');
      const result = !before || !after ? '缺少分頁'
        : !skillId ? '無技能'
        : !original || !updated ? '缺少卡片'
        : origCap !== ngCap ? '卡片上限差異'
        : original.target !== updated.target ? '說明差異' : '一致';
      return {
        job: job.name, jobId: id, rank: job.rank, skill: original?.name ?? updated?.name ?? '', skillId,
        orig: original?.target ?? '', ng: updated?.target ?? '', origCap, ngCap, result,
      };
    });
  });
}

async function saveShot(cdp, name, directory, comparisons, out, profile) {
  const screenshot = path.join(directory, name);
  await cdp.screenshot(screenshot);
  if (comparisons) {
    const orig = path.join(out, profile, 'orig', name);
    await saveComparison(cdp, orig, screenshot, path.join(comparisons, name));
  }
}

/** 原作置左，新版置右。透過既有 Chrome 內建的 Canvas 保留原始像素。 */
async function saveComparison(cdp, original, updated, output) {
  const inputs = await Promise.all([original, updated].map((file) => readFile(file, 'base64')));
  const png = await cdp.evaluate(async (inputs) => {
    const [left, right] = await Promise.all(inputs.map(async (data) => {
      const image = new Image();
      image.src = 'data:image/png;base64,' + data;
      await image.decode();
      return image;
    }));
    const canvas = document.createElement('canvas');
    const header = 28;
    const gap = 4;
    canvas.width = left.width + gap + right.width;
    canvas.height = Math.max(left.height, right.height) + header;
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#18233f';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.font = 'bold 14px sans-serif';
    ctx.fillStyle = '#fff';
    ctx.fillText('原作', 12, 19);
    ctx.fillText('新版', left.width + gap + 12, 19);
    ctx.drawImage(left, 0, header);
    ctx.drawImage(right, left.width + gap, header);
    return canvas.toDataURL('image/png').split(',')[1];
  }, inputs);
  await writeFile(output, Buffer.from(png, 'base64'));
}

function responsiveDifferences(orig, ng) {
  const rows = [];
  const compare = (chapter, part, before, after) => {
    if (!before || !after) {
      if (before || after) rows.push({
        chapter, part, field: '元素', orig: before ? before.label || '有' : '—', ng: after ? after.label || '有' : '—',
      });
      return;
    }
    for (const field of ['w', 'h', 'fontSize', 'titleFont', 'smallFont']) {
      const first = before[field];
      const last = after[field];
      const different = typeof first === 'number' && typeof last === 'number'
        ? Math.abs(first - last) > 2.000001
        : first != null && last != null && first !== last;
      if (different) rows.push({ chapter, part, field, orig: first, ng: last });
    }
  };
  const pairs = (before, after) => {
    if (before.length === after.length) return before.map((entry, i) => [entry, after[i], i]);
    const remaining = [...after];
    const result = before.map((entry, i) => {
      const index = remaining.findIndex(({ label }) => label === entry.label);
      return [entry, index < 0 ? undefined : remaining.splice(index, 1)[0], i];
    });
    return [...result, ...remaining.map((entry, i) => [undefined, entry, before.length + i])];
  };
  for (const chapter of new Set([...Object.keys(orig), ...Object.keys(ng)])) {
    const first = orig[chapter];
    const last = ng[chapter];
    if (!first || !last) {
      rows.push({ chapter, part: '章節', field: '元素', orig: first ? chapter : '—', ng: last ? chapter : '—' });
      continue;
    }
    for (const part of Object.keys(first.layout)) compare(chapter, part, first.layout[part], last.layout[part]);
    for (const part of ['detail', 'bannerTitle']) {
      compare(chapter, part, first.responsive[part], last.responsive[part]);
    }
    const groups = {
      段落: [first.responsive.paragraphs, last.responsive.paragraphs],
      ...Object.fromEntries([...new Set([...Object.keys(first.responsive.cards), ...Object.keys(last.responsive.cards)])]
        .map((kind) => [kind, [first.responsive.cards[kind] ?? [], last.responsive.cards[kind] ?? []]])),
    };
    for (const [kind, [before, after]] of Object.entries(groups)) {
      for (const [a, b, i] of pairs(before, after)) {
        compare(chapter, kind + ' ' + (i + 1) + ' ' + (a?.label ?? b?.label ?? ''), a, b);
      }
    }
    for (const [a, b, i] of pairs(first.responsive.tables, last.responsive.tables)) {
      const part = '表格 ' + (i + 1);
      compare(chapter, part, a, b);
      if (!a || !b) continue;
      compare(chapter, part + ' 容器', a.wrapper, b.wrapper);
      for (const [firstRow, lastRow, ri] of pairs(a.rows, b.rows)) {
        const row = part + ' 列 ' + (ri + 1);
        compare(chapter, row, firstRow, lastRow);
        if (!firstRow || !lastRow) continue;
        const count = Math.max(firstRow.cells.length, lastRow.cells.length);
        for (let ci = 0; ci < count; ci++) compare(chapter, row + ' 欄 ' + (ci + 1), firstRow.cells[ci], lastRow.cells[ci]);
      }
    }
  }
  return rows;
}

function differenceRows(orig, ng) {
  const ids = new Set([...Object.keys(orig), ...Object.keys(ng)]);
  return [...ids].map((id) => {
    const original = orig[id];
    const updated = ng[id];
    const format = (data) => !data ? '—' : [
      data.paragraphCount, data.cardCount,
      data.tables.length ? data.tables.map(({ rows }) => rows).join('/') : '—',
    ].join(' · ');
    const before = format(original);
    const after = format(updated);
    const bold = (data) => data ? data.emphasis.proseCount + ' / ' + data.emphasis.totalCount : '—';
    const same = before === after && bold(original) === bold(updated);
    return '| ' + [id, before, after, bold(original), bold(updated),
      same ? '一致' : id === 'online' ? '僅線上' : '有差異'].join(' | ') + ' |';
  });
}

async function main() {
  const { positionals, values } = parseArgs({
    allowPositionals: true,
    options: {
      profile: { type: 'string', multiple: true }, out: { type: 'string' },
      responsive: { type: 'boolean' }, 'skill-targets': { type: 'boolean' },
    },
  });
  if (positionals.length !== 2) {
    throw new Error('用法：node qa/wiki-audit.mjs <原作網址> <新版網址> [--profile desktop-zh|mobile-zh] [--out <目錄>] [--responsive] [--skill-targets]');
  }
  const [origUrl, ngUrl] = positionals.map(localUrl);
  const profiles = values.profile ?? ['desktop-zh'];
  const out = values.out ? path.resolve(values.out) : undefined;
  const output = {};
  for (const profile of profiles) {
    if (!Object.hasOwn(PROFILES, profile)) throw new Error('未支援的 profile ' + profile);
    const skillTargets = values['skill-targets'] && !PROFILES[profile].mobile;
    const orig = await auditSide('orig', origUrl, profile, out, values.responsive, skillTargets);
    const ng = await auditSide('ng', ngUrl, profile, out, values.responsive, skillTargets);
    const table = [
      '## ' + profile, '',
      '| 章節 | 原作（段落 · 卡片 · 各表資料列） | 新版（段落 · 卡片 · 各表資料列） | 原作粗體（段落與提示 / 全章） | 新版粗體（段落與提示 / 全章） | 結果（結構與粗體） |',
      '|---|---|---|---:|---:|---|', ...differenceRows(orig.sections, ng.sections),
    ].join('\n');
    const responsive = values.responsive ? responsiveDifferences(orig.sections, ng.sections) : undefined;
    const targets = skillTargets ? skillTargetRows(orig.skillJobs, ng.skillJobs) : undefined;
    output[profile] = { orig, ng, responsive, targets };
    console.log(table);
    if (out) await writeFile(path.join(out, profile, 'diff.md'), table + '\n');
    if (responsive) {
      console.log(profile + ' 量測差異 ' + responsive.length + ' 筆');
      const heading = '| 章節 | 元素 | 欄位 | 原作 | 新版 |\n|---|---|---|---:|---:|\n';
      const escapes = (value) => String(value).replaceAll('|', '&#124;');
      const rows = responsive.map((row) => '| ' + Object.values(row).map(escapes).join(' | ') + ' |');
      if (out) await writeFile(path.join(out, profile, 'responsive-diff.md'), heading + rows.join('\n') + '\n');
    }
    if (targets) {
      const escape = (value) => String(value ?? '—').replaceAll('|', '&#124;') || '—';
      const heading = '| 職業 | 職業 ID | 轉職 | 技能 | 技能 ID | 原作 | 新版 | 原作上限 | 新版上限 | 結果 |\n|---|---|---:|---|---|---|---|---:|---:|---|\n';
      const rows = targets.map((row) => '| ' + Object.values(row).map(escape).join(' | ') + ' |');
      if (out) await writeFile(path.join(out, profile, 'skill-targets.md'), heading + rows.join('\n') + '\n');
      console.log(profile + ' 職業分頁 ' + orig.skillJobs.length + '/' + ng.skillJobs.length + '，技能卡對照 ' + targets.length + ' 筆');
    }
    if (out) await writeFile(path.join(out, 'metrics.json'), JSON.stringify(output, null, 2) + '\n');
  }
  if (!out) console.log(JSON.stringify(output, null, 2));
}

main().catch((error) => {
  console.error(error instanceof Error ? error.stack ?? error.message : error);
  process.exitCode = 1;
});
