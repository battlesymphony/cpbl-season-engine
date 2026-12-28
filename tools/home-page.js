'use strict';
/*
 * 首頁 dashboard/index.html：開頭介紹 → 五張入口卡 → 最新單集 → 最新文章 → 近一年最多人聽 → 近一年熱門文章。
 * 純函數，不讀檔；建置時由 build-site.js 傳入資料。排行名單在 config/popular.json，沒有名單的區塊不輸出。
 */
const { escHtml, venueLogo, findMirror } = require('./column-pages.js');
const { MARK_SVG } = require('../dashboard/shared/site.js');

const DAY = 864e5;
const TOP_N = 3;

/** 檢查排行設定；網址只接受 https，草稿的 Google 文件連結一律擋下。 */
function validatePopular(cfg) {
  const out = {};
  for (const key of ['episodes', 'articles']) {
    const g = cfg && cfg[key];
    if (!g || !Array.isArray(g.items)) throw new Error(`popular 的 ${key}.items 必須是陣列`);
    g.items.forEach((row, i) => {
      const label = `popular 的 ${key} 第 ${i + 1} 筆`;
      if (!row || !row.title) throw new Error(label + '缺少標題');
      if (!/^\d{4}-\d{2}-\d{2}$/.test(row.date || '') || Number.isNaN(Date.parse(row.date))) throw new Error(label + '日期錯誤');
      if (!/^https:\/\/\S+$/.test(row.url || '') || /docs\.google\.com/i.test(row.url)) throw new Error(label + '網址錯誤');
    });
    if (g.items.length && !/^\d{4}-\d{2}-\d{2}$/.test(g.asOf || '')) throw new Error(`popular 的 ${key}.asOf 必須是日期`);
    out[key] = { asOf: g.asOf || '', source: g.source || '', items: g.items };
  }
  return out;
}

/** 只留 now 往前一年內發布的，維持名次順序，取前 n 筆。 */
function withinYear(items, now, n = TOP_N) {
  return items.filter((r) => {
    const age = (now - Date.parse(r.date)) / DAY;
    return age >= 0 && age <= 365;
  }).slice(0, n);
}

/** 文章總數：同一篇同時在本站與運動視界只算一次。 */
function articleCount(cols, past) {
  return cols.length + past.filter((row) => !cols.some((c) => findMirror(c, [row]))).length;
}

function section(id, title, sub, body, more) {
  return [
    `<section class="home-sec" id="${id}" aria-labelledby="${id}-title">`,
    `<div class="home-sec-head"><h2 id="${id}-title">${title}</h2>${more || ''}</div>`,
    sub ? `<p class="sub">${sub}</p>` : '',
    body,
    '</section>',
  ].filter(Boolean).join('\n');
}

const ext = 'target="_blank" rel="noopener noreferrer"';

function rankCards(rows, action) {
  return '<ol class="card-grid">\n' + rows.map((r, i) =>
    `<li><a class="card" href="${escHtml(r.href)}"${r.own ? '' : ' ' + ext}><span class="card-meta"><b class="rank">${i + 1}</b><span class="caption">${escHtml(r.date)}</span></span><span class="card-title">${escHtml(r.title)}</span><span class="card-go">${action} →</span></a></li>`
  ).join('\n') + '\n</ol>';
}

function renderHome({ siteUrl, cols, past, episodes, platforms, popular, now }) {
  const ep = (episodes || []).find((e) => e && /^https:\/\//.test(e.link || ''));
  const blocks = [];

  if (ep) {
    const links = ['Apple Podcasts', 'Spotify'].filter((n) => platforms && platforms[n])
      .map((n) => `<a class="btn" href="${escHtml(platforms[n])}" ${ext}>${n}</a>`).join(' ');
    blocks.push(section('latest-episode', '最新單集', '',
      `<article class="feature"><a class="feature-pic mark" href="${escHtml(ep.link)}" ${ext} tabindex="-1" aria-hidden="true">${MARK_SVG}</a>`
      + `<div class="feature-body"><p class="caption">${escHtml(ep.date)}</p><h3><a href="${escHtml(ep.link)}" ${ext}>${escHtml(ep.title)}</a></h3>`
      + `<div class="btn-row"><a class="btn primary" href="${escHtml(ep.link)}" ${ext}>聽這一集</a> ${links}</div></div></article>`,
      '<a class="more" href="listen.html">全部單集 →</a>'));
  }

  // 本站還沒有文章時，用最新一篇舊文補上
  const col = cols[0];
  const old = past[0];
  if (col || old) {
    const mirror = col && findMirror(col, past);
    const href = col ? 'columns/' + col.slug + '.html' : old.url;
    const item = col || old;
    const pic = col && col.images[0]
      ? `<a class="feature-pic" href="${escHtml(href)}" tabindex="-1" aria-hidden="true"><img src="columns/${escHtml(col.images[0])}" alt=""></a>` : '';
    blocks.push(section('latest-article', '最新文章', '',
      `<article class="feature">${pic}<div class="feature-body"><p class="caption">${escHtml(item.date)}${mirror ? ' ' + venueLogo(mirror.venue, mirror.url, 'shared/logos/') : ''}</p>`
      + `<h3>${href ? `<a href="${escHtml(href)}">${escHtml(item.title)}</a>` : escHtml(item.title)}</h3>`
      + (col ? `<p>${escHtml(col.summary)}</p><div class="btn-row"><a class="btn primary" href="${escHtml(href)}">讀這一篇</a></div>` : '')
      + '</div></article>',
      '<a class="more" href="columns/index.html">全部文章 →</a>'));
  }

  const note = (g) => `${escHtml(g.source)}，統計至 ${escHtml(g.asOf)}。`;
  const eps = withinYear(popular.episodes.items, now);
  if (eps.length) {
    blocks.push(section('top-episodes', '近一年最多人聽', note(popular.episodes),
      rankCards(eps.map((r) => ({ ...r, href: r.url })), '收聽')));
  }
  const arts = withinYear(popular.articles.items, now);
  if (arts.length) {
    blocks.push(section('top-articles', '近一年熱門文章', note(popular.articles),
      rankCards(arts.map((r) => {
        const own = cols.find((c) => { const m = findMirror(c, past); return m && m.url === r.url; });
        return { ...r, own: !!own, href: own ? 'columns/' + own.slug + '.html' : r.url };
      }), '閱讀')));
  }

  const url = escHtml(String(siteUrl).replace(/\/*$/, '/') + 'dashboard/index.html');
  const total = articleCount(cols, past);
  const desc = '兩位工程師用數據聊台灣棒球：Podcast、專欄與中職數據。';
  return `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>VBG｜中職生態系</title>
<meta name="description" content="${desc}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:title" content="VBG｜中職生態系">
<meta property="og:description" content="${desc}">
<meta property="og:url" content="${url}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500&family=Noto+Sans+TC:wght@400;500;700&family=Oswald:wght@600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="shared/vbg.css?v=6">
<link rel="stylesheet" href="shared/home.css?v=3">
</head>
<body>
<nav id="sitenav"></nav>
<main class="home">
<header class="home-intro">
<p class="eyebrow">聽~棒賽的聲音！Voice of Baseball Game</p>
<h1>用數據，聊台灣棒球</h1>
<p class="lead">兩位工程師 Michael 與 Tim，每週五一集 Podcast，加上不定期的中職數據專欄。</p>
</header>
<nav class="entry-grid" aria-label="從哪裡開始">
<a class="entry" href="listen.html"><b>聽 Podcast</b><span class="caption">每週五更新</span></a>
<a class="entry" href="columns/index.html"><b>讀專欄</b><span class="caption">共 ${total} 篇</span></a>
<a class="entry" href="cheer.html"><b>啦啦隊</b><span class="caption">哪支舞最多人看</span></a>
<a class="entry" href="games.html"><b>玩遊戲</b><span class="caption">換你當總教練</span></a>
<a class="entry" href="playoff.html"><b>季後賽機率</b><span class="caption">各隊晉級機會</span></a>
</nav>
${blocks.join('\n')}
<footer class="site" id="sitefooter"></footer>
</main>
<script src="shared/site.js?v=10"></script>
</body>
</html>
`;
}

module.exports = { validatePopular, withinYear, articleCount, renderHome };
