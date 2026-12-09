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

function renderPast(past) {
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

  const lines = [
    '<section class="past" id="past" aria-labelledby="past-title">',
    '<h2 id="past-title">過往文章</h2>',
    `<p class="caption">${escHtml(earliestYear)} 至 ${escHtml(latestYear)} 年發表在運動視界等平台的舊文，共 ${past.length} 篇；有網址的可以點進原文。</p>`,
  ];
  for (const year of years) {
    lines.push(`<h3>${escHtml(year)}</h3>`);
    lines.push('<ul class="past-list">');
    for (const row of groups.get(year)) {
      const titleHtml = row.url
        ? `<a href="${escHtml(row.url)}">${escHtml(row.title)}</a>`
        : `<span>${escHtml(row.title)}</span>`;
      const venueTag = row.venue && row.venue !== '運動視界'
        ? ` <span class="tag">${escHtml(row.venue)}</span>`
        : '';
      lines.push(`<li><span class="caption">${escHtml(row.date)}</span> ${titleHtml}${venueTag}</li>`);
    }
    lines.push('</ul>');
  }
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
    '<link rel="stylesheet" href="../shared/vbg.css?v=3">',
    '<link rel="stylesheet" href="../shared/column.css?v=1">',
    '</head>',
    '<body data-base="../">',
    '<nav id="sitenav"></nav>',
    '<main class="article">',
    '<header class="article-head">',
    `<p class="caption"><a href="index.html">${columnsTitle}</a></p>`,
    `<h1>${title}</h1>`,
    `<p class="caption">${date} · ${author}</p>`,
    `<ul class="tags">${tagsHtml}</ul>`,
    '</header>',
    '<div class="article-body">',
    col.html,
    '</div>',
    '<section class="article-end" aria-label="延伸閱聽">',
    '<h2>聽我們聊這題</h2>',
    `<div class="btn-row">${platformButtons}</div>`,
    `<div class="btn-row"><a class="btn" href="../index.html">看這份數據</a> <a class="btn" href="${escHtml(ctx.facebook)}">到 FB 粉專討論</a></div>`,
    '</section>',
    renderSubscribe(ctx, rssUrl),
    '</main>',
    '<footer class="site" id="sitefooter"></footer>',
    '<script src="../shared/site.js?v=3"></script>',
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
    const items = cols.map((col) =>
      `<li><a href="${escHtml(col.slug)}.html">${escHtml(col.title)}</a><span class="caption">${escHtml(col.date)}</span><p>${escHtml(col.summary)}</p></li>`
    );
    contentHtml = ['<ul class="column-list">', ...items, '</ul>'].join('\n');
  }

  const pastHtml = renderPast(past);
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
    '<link rel="stylesheet" href="../shared/vbg.css?v=3">',
    '<link rel="stylesheet" href="../shared/column.css?v=1">',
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
    '<script src="../shared/site.js?v=3"></script>',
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

module.exports = { renderArticle, renderIndex, renderFeed, columnsIndexJson, articleUrl, rfc822, validatePast };
