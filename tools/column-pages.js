'use strict';

function escHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function escXml(value) {
  return escHtml(value).replace(/'/g, '&apos;');
}

function normalizeSiteUrl(siteUrl) {
  const s = String(siteUrl ?? '');
  return s.endsWith('/') ? s : s + '/';
}

function articleUrl(slug, siteUrl) {
  return normalizeSiteUrl(siteUrl) + 'dashboard/columns/' + slug + '.html';
}

function rfc822(date) {
  return new Date(date + 'T00:00:00+08:00').toUTCString();
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function isValidDate(dateStr) {
  if (!DATE_RE.test(dateStr)) return false;
  const year = Number(dateStr.slice(0, 4));
  const month = Number(dateStr.slice(5, 7));
  const day = Number(dateStr.slice(8, 10));
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return d.getUTCFullYear() === year && d.getUTCMonth() === month - 1 && d.getUTCDate() === day;
}

function trimOpt(value) {
  return value === undefined || value === null ? '' : String(value).trim();
}

function validatePast(cfg) {
  if (!cfg || typeof cfg !== 'object' || !Array.isArray(cfg.columns)) {
    throw new Error('past-columns 的 columns 必須是陣列');
  }
  const rows = cfg.columns.map((row, idx) => {
    if (!row || typeof row !== 'object') {
      throw new Error(`第 ${idx + 1} 篇過往文章格式錯誤`);
    }
    const title = trimOpt(row.title);
    const label = title || `第 ${idx + 1} 篇`;
    if (!title) {
      throw new Error(`${label}缺少標題（title）`);
    }
    const date = trimOpt(row.date);
    if (!isValidDate(date)) {
      throw new Error(`過往文章「${label}」日期格式錯誤或無效：${date || '（空白）'}`);
    }
    const venue = trimOpt(row.venue);
    const url = trimOpt(row.url);
    if (url.toLowerCase().includes('docs.google.com')) {
      throw new Error(`過往文章「${label}」不可使用 Google 文件連結`);
    }
    if (url !== '' && (!url.startsWith('https://') || url.length <= 'https://'.length)) {
      throw new Error(`過往文章「${label}」網址必須為空字串或以 https:// 開頭`);
    }
    return { date, title, venue, url, _i: idx };
  });

  rows.sort((a, b) => {
    if (a.date !== b.date) return a.date > b.date ? -1 : 1;
    return a._i - b._i;
  });

  return rows.map(({ date, title, venue, url }) => ({ date, title, venue, url }));
}

// 刊登處標誌（圖示取自各站官網，放在 dashboard/shared/logos/）
const VENUE_LOGOS = {
  '運動視界': { cls: 'sportsv', src: 'sportsv.svg' },
  '野球革命': { cls: 'rebas', src: 'rebas.png' },
};

/** 刊登處標誌；有網址時整個標誌就是連到原文的連結。沒有對應標誌的刊登處改用文字標籤。 */
function venueLogo(venue, url, logoBase) {
  const v = VENUE_LOGOS[venue];
  if (!v) {
    if (!venue) return '';
    return url
      ? `<a class="tag" href="${escHtml(url)}">${escHtml(venue)}</a>`
      : `<span class="tag">${escHtml(venue)}</span>`;
  }
  const img = `<img src="${escHtml(logoBase + v.src)}" alt="${escHtml(venue)}" loading="lazy">`;
  return url
    ? `<a class="venue-logo ${v.cls}" href="${escHtml(url)}" title="在${escHtml(venue)}閱讀" aria-label="在${escHtml(venue)}閱讀">${img}</a>`
    : `<span class="venue-logo ${v.cls}" title="刊登於${escHtml(venue)}">${img}</span>`;
}

/** 本站文章若也刊在運動視界（過往文章裡同日期、同標題），回傳那一筆。 */
function findMirror(col, past) {
  return (past || []).find((row) => row.url && row.date === col.date && row.title === col.title) || null;
}

function renderPast(past, logoBase = '../shared/logos/') {
  if (!Array.isArray(past) || past.length === 0) return '';
  const groups = new Map();
  for (const row of past) {
    const year = String(row.date || '').slice(0, 4);
    if (!groups.has(year)) groups.set(year, []);
    groups.get(year).push(row);
  }
  const years = Array.from(groups.keys()).sort((a, b) => (a > b ? -1 : a < b ? 1 : 0));
  const latestYear = years[0];
  const earliestYear = years[years.length - 1];

  // 歷年收成一條捲動區：每季一個可展開的區塊，同一時間只展開一季（name 相同的 details 互斥），
  // 預設展開最新一季；「全部展開」鈕由 site.js 接手。
  const lines = [
    '<section class="past" id="past" aria-labelledby="past-title">',
    '<div class="past-head">',
    '<h2 id="past-title">過往文章</h2>',
    '<button type="button" class="btn" id="past-expand" aria-expanded="false" aria-controls="past-scroll">全部展開</button>',
    '</div>',
    `<p class="caption">${escHtml(earliestYear)} 至 ${escHtml(latestYear)} 年的文章，共 ${past.length} 篇；點標題或標誌可以讀原文。</p>`,
    '<div class="past-scroll" id="past-scroll">',
  ];
  years.forEach((year, idx) => {
    const rows = groups.get(year);
    lines.push(`<details class="past-year" name="past-year"${idx === 0 ? ' open' : ''}>`);
    lines.push(`<summary><span class="past-year-label">${escHtml(year)}</span> <span class="caption">${rows.length} 篇</span></summary>`);
    lines.push('<ul class="past-list">');
    for (const row of rows) {
      const link = row.page || row.url;
      const titleHtml = link
        ? `<a href="${escHtml(link)}">${escHtml(row.title)}</a>`
        : `<span>${escHtml(row.title)}</span>`;
      lines.push(`<li><span class="caption">${escHtml(row.date)}</span> ${titleHtml} ${venueLogo(row.venue, row.url, logoBase)}</li>`);
    }
    lines.push('</ul>');
    lines.push('</details>');
  });
  lines.push('</div>');
  lines.push('</section>');
  return lines.join('\n');
}

function renderSubscribe(ctx, rssUrl) {
  const columnsTitle = escHtml(ctx.columnsTitle);
  const rss = escHtml(rssUrl);
  return [
    '<section class="subscribe" id="subscribe" aria-label="訂閱">',
    `<h2>追蹤 ${columnsTitle}</h2>`,
    `<p>用 RSS 閱讀器訂閱，新文章上線就會收到：<a href="${rss}">${rss}</a></p>`,
    '</section>',
  ].join('\n');
}

/** 標題下方的「三句話看懂」；舊文章沒有就不輸出。 */
function renderBrief(brief) {
  if (!brief) return [];
  return [
    '<section class="brief" aria-labelledby="brief-title">',
    '<h2 id="brief-title">三句話看懂</h2>',
    `<dl><dt>問題</dt><dd>${escHtml(brief.question)}</dd><dt>答案</dt><dd>${escHtml(brief.answer)}</dd><dt>為什麼值得看</dt><dd>${escHtml(brief.why)}</dd></dl>`,
    '</section>',
  ];
}

function renderArticle(col, ctx) {
  const base = normalizeSiteUrl(ctx.siteUrl);
  const url = articleUrl(col.slug, base);
  const rssUrl = base + 'feed.xml';
  const defaultOgImage = base + 'dashboard/shared/og-default.png';
  const ogImage = Array.isArray(col.images) && col.images.length > 0
    ? base + 'dashboard/columns/' + col.images[0]
    : defaultOgImage;

  const title = escHtml(col.title);
  const columnsTitle = escHtml(ctx.columnsTitle);
  const summary = escHtml(col.summary);
  const date = escHtml(col.date);
  const author = escHtml(col.author);
  const tagsHtml = (Array.isArray(col.tags) ? col.tags : [])
    .map((tag) => `<li>${escHtml(tag)}</li>`)
    .join('');

  const platformButtons = Object.entries(ctx.platforms || {})
    .map(([name, href], idx) => {
      const cls = idx === 0 ? 'btn primary' : 'btn';
      return `<a class="${cls}" href="${escHtml(href)}">${escHtml(name)}</a>`;
    })
    .join(' ');

  return [
    '<!doctype html>',
    '<html lang="zh-Hant">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${title}｜${columnsTitle}</title>`,
    `<meta name="description" content="${summary}">`,
    `<link rel="canonical" href="${escHtml(url)}">`,
    '<meta property="og:type" content="article">',
    '<meta property="og:site_name" content="VBG｜中職生態系">',
    `<meta property="og:title" content="${title}">`,
    `<meta property="og:description" content="${summary}">`,
    `<meta property="og:url" content="${escHtml(url)}">`,
    `<meta property="og:image" content="${escHtml(ogImage)}">`,
    `<meta property="article:published_time" content="${date}">`,
    `<link rel="alternate" type="application/rss+xml" title="${columnsTitle}" href="${escHtml(rssUrl)}">`,
    '<link rel="stylesheet" href="../shared/vbg.css?v=6">',
    '<link rel="stylesheet" href="../shared/column.css?v=3">',
    '</head>',
    '<body data-base="../">',
    '<nav id="sitenav"></nav>',
    '<main class="article">',
    '<p><a class="btn back-link" href="index.html">← 回上一頁</a></p>',
    '<header class="article-head">',
    `<p class="caption"><a href="index.html">${columnsTitle}</a></p>`,
    `<h1>${title}</h1>`,
    `<p class="caption">${date} · ${author}</p>`,
    `<ul class="tags">${tagsHtml}</ul>`,
    '</header>',
    ...renderBrief(col.brief),
    '<div class="article-body">',
    col.html,
    '</div>',
    '<section class="article-end" aria-label="延伸閱聽">',
    '<h2>聽我們聊這題</h2>',
    `<div class="btn-row">${platformButtons}</div>`,
    `<div class="btn-row"><a class="btn" href="../playoff.html">看這份數據</a> <a class="btn" href="${escHtml(ctx.facebook)}">到 FB 粉專討論</a></div>`,
    '</section>',
    renderSubscribe(ctx, rssUrl),
    '<p><a class="btn back-link" href="index.html">← 回上一頁</a></p>',
    '</main>',
    '<footer class="site" id="sitefooter"></footer>',
    '<script src="../shared/site.js?v=10"></script>',
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

function renderIndex(cols, ctx, past = []) {
  const base = normalizeSiteUrl(ctx.siteUrl);
  const listUrl = base + 'dashboard/columns/';
  const rssUrl = base + 'feed.xml';
  const ogImage = base + 'dashboard/shared/og-default.png';

  const columnsTitle = escHtml(ctx.columnsTitle);
  const columnsDescription = escHtml(ctx.columnsDescription);

  let contentHtml;
  if (cols.length === 0) {
    contentHtml = '<p class="status-box">第一篇即將上線，先用 RSS 訂閱吧。</p>';
  } else {
    // 上方只放最新一篇（loadColumns 已依日期新到舊），其餘收進過往文章；同步刊在運動視界的附標誌連結
    const items = cols.slice(0, 1).map((col) => {
      const mirror = findMirror(col, past);
      const logo = mirror ? ' ' + venueLogo(mirror.venue, mirror.url, '../shared/logos/') : '';
      return `<li><a href="${escHtml(col.slug)}.html">${escHtml(col.title)}</a><span class="caption">${escHtml(col.date)}${logo}</span><p>${escHtml(col.summary)}</p></li>`;
    });
    contentHtml = ['<ul class="column-list">', ...items, '</ul>'].join('\n');
  }

  // 較早的本站文章併入過往文章：標題連到站內全文，標誌連到運動視界；同一篇不重複列
  const older = cols.slice(1).map((col) => {
    const mirror = findMirror(col, past);
    return { date: col.date, title: col.title, venue: mirror ? mirror.venue : '', url: mirror ? mirror.url : '', page: col.slug + '.html' };
  });
  const rows = older.concat(past.filter((row) => !cols.some((col) => findMirror(col, [row]))));
  rows.sort((a, b) => (a.date === b.date ? 0 : a.date > b.date ? -1 : 1));
  const pastHtml = renderPast(rows);
  const lines = [
    '<!doctype html>',
    '<html lang="zh-Hant">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${columnsTitle}</title>`,
    `<meta name="description" content="${columnsDescription}">`,
    `<link rel="canonical" href="${escHtml(listUrl)}">`,
    '<meta property="og:type" content="website">',
    '<meta property="og:site_name" content="VBG｜中職生態系">',
    `<meta property="og:title" content="${columnsTitle}">`,
    `<meta property="og:description" content="${columnsDescription}">`,
    `<meta property="og:url" content="${escHtml(listUrl)}">`,
    `<meta property="og:image" content="${escHtml(ogImage)}">`,
    `<link rel="alternate" type="application/rss+xml" title="${columnsTitle}" href="${escHtml(rssUrl)}">`,
    '<link rel="stylesheet" href="../shared/vbg.css?v=6">',
    '<link rel="stylesheet" href="../shared/column.css?v=3">',
    '</head>',
    '<body data-base="../">',
    '<nav id="sitenav"></nav>',
    '<main class="column-index">',
    '<header class="page">',
    `<h1>${columnsTitle}</h1>`,
    `<p class="lead">${columnsDescription}</p>`,
    '</header>',
    contentHtml,
    renderSubscribe(ctx, rssUrl),
  ];
  if (pastHtml) lines.push(pastHtml);
  lines.push(
    '</main>',
    '<footer class="site" id="sitefooter"></footer>',
    '<script src="../shared/site.js?v=10"></script>',
    '</body>',
    '</html>',
    ''
  );
  return lines.join('\n');
}

function renderFeed(cols, ctx) {
  const base = normalizeSiteUrl(ctx.siteUrl);
  const listUrl = base + 'dashboard/columns/';
  const rssUrl = base + 'feed.xml';

  const lines = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">',
    '<channel>',
    `<title>${escXml(ctx.columnsTitle)}</title>`,
    `<link>${escXml(listUrl)}</link>`,
    `<description>${escXml(ctx.columnsDescription)}</description>`,
    '<language>zh-TW</language>',
    `<atom:link href="${escXml(rssUrl)}" rel="self" type="application/rss+xml"/>`,
  ];

  if (cols.length > 0) {
    lines.push(`<lastBuildDate>${rfc822(cols[0].date)}</lastBuildDate>`);
    for (const col of cols) {
      const url = escXml(articleUrl(col.slug, base));
      lines.push('<item>');
      lines.push(`<title>${escXml(col.title)}</title>`);
      lines.push(`<link>${url}</link>`);
      lines.push(`<guid isPermaLink="true">${url}</guid>`);
      lines.push(`<pubDate>${rfc822(col.date)}</pubDate>`);
      lines.push(`<description>${escXml(col.summary)}</description>`);
      for (const tag of Array.isArray(col.tags) ? col.tags : []) {
        lines.push(`<category>${escXml(tag)}</category>`);
      }
      lines.push('</item>');
    }
  }

  lines.push('</channel>');
  lines.push('</rss>');
  lines.push('');

  return lines.join('\n');
}

function columnsIndexJson(cols) {
  return {
    version: 1,
    columns: cols.map((col) => ({
      title: col.title,
      date: col.date,
      summary: col.summary,
      tags: Array.isArray(col.tags) ? col.tags.slice() : [],
      url: 'columns/' + col.slug + '.html',
    })),
  };
}

module.exports = {
  escHtml, findMirror, venueLogo, renderArticle, renderIndex, renderFeed, columnsIndexJson, articleUrl, rfc822, validatePast };
