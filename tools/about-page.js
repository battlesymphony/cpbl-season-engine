'use strict';
/*
 * 關於我們 dashboard/about.html：V／B／G 三個字母各帶一個入口 → 計分板 → 主持人球員卡 → 縫線時間軸 → 聯絡方式。
 * 文字在 config/about.json；集數取自最新單集標題的 EP 編號，文章數由建置時傳入。
 */
const { escHtml } = require('./column-pages.js');
const { MARK_SVG } = require('../dashboard/shared/site.js');

const text = (v) => (typeof v === 'string' ? v.trim() : '');
const EXT = 'target="_blank" rel="noopener noreferrer"';

// 標誌裁成單一字母：框到該字母的範圍，其餘兩組由 CSS 隱藏
const LETTERS = [
  { key: 'v', box: '16 47 114 152', word: 'Voice', zh: '聽聲音', desc: '每週五一集 Podcast', href: 'listen.html' },
  { key: 'b', box: '122 47 88 152', word: 'Baseball', zh: '讀棒球', desc: '中職數據專欄', href: 'columns/index.html' },
  { key: 'g', box: '194 47 88 152', word: 'Game', zh: '看比賽', desc: '每隊的季後賽機率', href: 'playoff.html' },
];
const letterSvg = (l) => MARK_SVG.replace(/viewBox="[^"]*"/, `viewBox="${l.box}"`).replace('class="vbg-mark"', `class="letter only-${l.key}"`);

/** 棒球線稿，中間放名字的第一個字母 */
const ballSvg = (name) => `<svg class="ball" viewBox="0 0 120 120" aria-hidden="true" focusable="false"><circle cx="60" cy="60" r="56" fill="none" stroke="currentColor" stroke-width="3"/><g fill="none" stroke="var(--stitch-red)" stroke-width="2.5" stroke-linecap="round"><path d="M22 19 Q46 60 22 101M98 19 Q74 60 98 101"/><path d="M24 34l10-5M29 47l11-3M31 60h11M29 73l11 3M24 86l10 5M96 34l-10-5M91 47l-11-3M89 60h-11M91 73l-11 3M96 86l-10 5"/></g><text x="60" y="74" text-anchor="middle" fill="currentColor">${escHtml(Array.from(name)[0].toUpperCase())}</text></svg>`;

function validateAbout(cfg) {
  const lead = text(cfg && cfg.lead);
  if (!lead) throw new Error('about 缺少 lead');
  const intro = (Array.isArray(cfg.intro) ? cfg.intro : []).map(text).filter(Boolean);
  if (!intro.length) throw new Error('about 的 intro 至少要有一段');
  if (!Array.isArray(cfg.people) || !cfg.people.length) throw new Error('about 的 people 必須是非空陣列');
  const people = cfg.people.map((p, i) => {
    const row = { name: text(p && p.name), bio: text(p && p.bio), quote: text(p && p.quote), facts: (p && p.facts) || [] };
    if (!row.name || !row.bio) throw new Error(`about 的 people 第 ${i + 1} 位缺少 name 或 bio`);
    if (!row.facts.every((f) => Array.isArray(f) && f.length === 2 && f.every(text))) throw new Error(`about 的 people 第 ${i + 1} 位 facts 每列要有名稱與內容`);
    return row;
  });
  const milestones = (cfg.milestones || []).map((m, i) => {
    const at = `about 的 milestones 第 ${i + 1} 筆`;
    if (!/^\d{4}-\d{2}-\d{2}$/.test(m.date || '')) throw new Error(at + '日期錯誤');
    if (!text(m.label)) throw new Error(at + '缺少 label');
    if (m.url && (!/^https:\/\/\S+$/.test(m.url) || /docs\.google\.com/i.test(m.url))) throw new Error(at + '網址錯誤');
    return { date: m.date, label: text(m.label), title: text(m.title), url: m.url || '' };
  }).sort((a, b) => (a.date < b.date ? -1 : a.date > b.date ? 1 : 0));
  return { lead, intro, since: text(cfg.since), people, milestones };
}

/** 從單集標題找最大的 EP 編號；找不到回傳 0（計分板就不放這格）。 */
function episodeCount(episodes) {
  return (episodes || []).reduce((max, e) => {
    const m = /^EP(\d+)/i.exec((e && e.title) || '');
    return m ? Math.max(max, Number(m[1])) : max;
  }, 0);
}

function renderAbout(about, { siteUrl, facebook, platforms, episodes, articles }) {
  const url = escHtml(String(siteUrl).replace(/\/*$/, '/') + 'dashboard/about.html');
  const lead = escHtml(about.lead);

  const letters = LETTERS.map((l) =>
    `<a class="letter-card" href="${l.href}">${letterSvg(l)}<span class="letter-word">${l.word}</span><b>${l.zh}</b><span class="caption">${l.desc}</span></a>`).join('\n');

  const board = [['開播', about.since], ['單集', episodes], ['文章', articles], ['主持人', about.people.length]]
    .filter(([, n]) => n).map(([k, n]) => `<div><dt>${k}</dt><dd>${escHtml(n)}</dd></div>`).join('');

  const people = about.people.map((p) => `<article class="player">
<div class="player-pic">${ballSvg(p.name)}</div>
<div class="player-body"><h3>${escHtml(p.name)}</h3>
${p.facts.length ? `<dl>${p.facts.map(([k, v]) => `<div><dt>${escHtml(k)}</dt><dd>${escHtml(v)}</dd></div>`).join('')}</dl>` : ''}
<p>${escHtml(p.bio)}</p>${p.quote ? `\n<blockquote>「${escHtml(p.quote)}」</blockquote>` : ''}</div>
</article>`).join('\n');

  const timeline = about.milestones.length ? `<section id="milestones" aria-labelledby="milestones-title">
<h2 id="milestones-title">一路走來</h2>
<ol class="seam">
${about.milestones.map((m) => `<li><time datetime="${m.date}">${m.date}</time><b>${escHtml(m.label)}</b>${m.title ? (m.url ? `<a href="${escHtml(m.url)}" ${EXT}>${escHtml(m.title)}</a>` : `<span>${escHtml(m.title)}</span>`) : ''}</li>`).join('\n')}
</ol>
</section>` : '';

  const listen = Object.entries(platforms || {}).map(([n, u]) => `<a class="btn" href="${escHtml(u)}" ${EXT}>${escHtml(n)}</a>`).join('\n');
  return `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>關於我們｜VBG 中職生態系</title>
<meta name="description" content="${lead}">
<link rel="canonical" href="${url}">
<meta property="og:type" content="website">
<meta property="og:title" content="關於我們｜VBG 中職生態系">
<meta property="og:description" content="${lead}">
<meta property="og:url" content="${url}">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=JetBrains+Mono:wght@500&family=Noto+Sans+TC:wght@400;500;700&family=Oswald:wght@600;700&display=swap" rel="stylesheet">
<link rel="stylesheet" href="shared/vbg.css?v=6">
<link rel="stylesheet" href="shared/about.css?v=1">
</head>
<body>
<nav id="sitenav"></nav>
<main class="about">
<header>
<p class="eyebrow">關於我們</p>
<h1>${lead}</h1>
${about.intro.map((p) => `<p class="lead">${escHtml(p)}</p>`).join('\n')}
</header>
<nav class="letters" aria-label="VBG 三個字母">
${letters}
</nav>
<dl class="board" aria-label="VBG 目前累積">${board}</dl>
<section id="people" aria-labelledby="people-title">
<h2 id="people-title">先發名單</h2>
<div class="players">
${people}
</div>
</section>
${timeline}
<section id="contact" aria-labelledby="contact-title">
<h2 id="contact-title">換你上場</h2>
<p>想聊球、建議話題，歡迎到 Facebook 粉專留言。</p>
<div class="btn-row">
<a class="btn primary" href="${escHtml(facebook)}" ${EXT}>到 Facebook 粉專</a>
${listen}
</div>
</section>
<footer class="site" id="sitefooter"></footer>
</main>
<script src="shared/site.js?v=10"></script>
</body>
</html>
`;
}

module.exports = { validateAbout, episodeCount, renderAbout };
