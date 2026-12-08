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
    '<link rel="stylesheet" href="../shared/vbg.css?v=2">',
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
    '<script src="../shared/site.js?v=2"></script>',
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

function renderIndex(cols, ctx) {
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

  return [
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
    '<link rel="stylesheet" href="../shared/vbg.css?v=2">',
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
    '</main>',
    '<footer class="site" id="sitefooter"></footer>',
    '<script src="../shared/site.js?v=2"></script>',
    '</body>',
    '</html>',
    '',
  ].join('\n');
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

module.exports = { renderArticle, renderIndex, renderFeed, columnsIndexJson, articleUrl, rfc822 };
