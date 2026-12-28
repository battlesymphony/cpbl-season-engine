'use strict';
// 切片 9：專欄的文章頁、專欄列表、feed.xml、最新文章清單。規格見《專欄規格書》W06、W10、W12、W13 與 DoD 3、4。
const test = require('node:test');
const assert = require('node:assert/strict');
const { renderArticle, renderIndex, renderFeed, columnsIndexJson, articleUrl, rfc822, validatePast } = require('../tools/column-pages.js');

const SITE = 'https://example.github.io/vbg/';
const CTX = {
  siteUrl: SITE,
  facebook: 'https://www.facebook.com/profile.php?id=1',
  columnsTitle: 'VBG 專欄',
  columnsDescription: '中職數據專欄',
  platforms: { SoundOn: 'https://soundon.example/p', 'Apple Podcasts': 'https://apple.example/p?a=1&b=2' },
};
const A = {
  title: '好球帶的<距離> & "誤差"', date: '2026-12-10', author: 'Michael', tags: ['ABS', '裁判'],
  summary: '摘要 <b>粗</b> & 更多', slug: '2026-12-10-abs', draft: false,
  html: '<h2>前言</h2>\n<figure><img src="images/abs-1.png" alt="圖" loading="lazy"></figure>',
  images: ['images/abs-1.png', 'images/abs-2.png'], file: 'abs.md',
};
const B = {
  title: '舊文', date: '2026-12-01', author: 'Michael', tags: ['富邦', '票房', '啦啦隊'],
  summary: '舊摘要', slug: '2026-12-01-old', draft: false, html: '<p>內文</p>', images: [], file: 'old.md',
};
const count = (s, re) => (s.match(re) || []).length;

// ---------- 小工具 ----------

test('工具｜文章完整網址', () => {
  assert.equal(articleUrl('2026-12-10-abs', SITE), 'https://example.github.io/vbg/dashboard/columns/2026-12-10-abs.html');
});

test('工具｜RFC 822 日期：文章日期當天台北 00:00', () => {
  assert.equal(rfc822('2026-12-10'), 'Wed, 09 Dec 2026 16:00:00 GMT');
  assert.equal(rfc822('2026-01-01'), 'Wed, 31 Dec 2025 16:00:00 GMT');
});

// ---------- 文章頁 ----------

test('文章頁｜標題、日期、作者、標籤都在，且文字都有轉義', () => {
  const h = renderArticle(A, CTX);
  assert.match(h, /^<!doctype html>\n<html lang="zh-Hant">/);
  assert.ok(h.includes('<title>好球帶的&lt;距離&gt; &amp; &quot;誤差&quot;｜VBG 專欄</title>'));
  assert.ok(h.includes('<h1>好球帶的&lt;距離&gt; &amp; &quot;誤差&quot;</h1>'));
  assert.ok(h.includes('2026-12-10') && h.includes('Michael'));
  assert.ok(h.includes('<li>ABS</li>') && h.includes('<li>裁判</li>'));
  assert.ok(!h.includes('<b>粗</b>'), '摘要不能直接輸出 HTML');
});

test('文章頁｜內文 HTML 原樣放進 article-body', () => {
  const h = renderArticle(A, CTX);
  assert.ok(h.includes('<div class="article-body">\n' + A.html + '\n</div>'));
});

test('文章頁｜分享預覽：標題、摘要、網址、第一張圖（完整網址）', () => {
  const h = renderArticle(A, CTX);
  const url = 'https://example.github.io/vbg/dashboard/columns/2026-12-10-abs.html';
  assert.ok(h.includes('<meta property="og:type" content="article">'));
  assert.ok(h.includes('<meta property="og:title" content="好球帶的&lt;距離&gt; &amp; &quot;誤差&quot;">'));
  assert.ok(h.includes('<meta property="og:description" content="摘要 &lt;b&gt;粗&lt;/b&gt; &amp; 更多">'));
  assert.ok(h.includes('<meta name="description" content="摘要 &lt;b&gt;粗&lt;/b&gt; &amp; 更多">'));
  assert.ok(h.includes(`<meta property="og:url" content="${url}">`));
  assert.ok(h.includes(`<link rel="canonical" href="${url}">`));
  assert.ok(h.includes('<meta property="og:image" content="https://example.github.io/vbg/dashboard/columns/images/abs-1.png">'));
});

test('文章頁｜沒有圖片時用預設分享圖', () => {
  const h = renderArticle(B, CTX);
  assert.ok(h.includes('<meta property="og:image" content="https://example.github.io/vbg/dashboard/shared/og-default.png">'));
});

test('文章頁｜文末區塊：Podcast 平台依設定順序、看這份數據、到 FB 粉專討論', () => {
  const h = renderArticle(A, CTX);
  const end = h.slice(h.indexOf('class="article-end"'));
  const iS = end.indexOf('href="https://soundon.example/p"');
  const iA = end.indexOf('href="https://apple.example/p?a=1&amp;b=2"');
  assert.ok(iS > 0 && iA > iS, 'SoundOn 在 Apple Podcasts 之前，網址要轉義');
  assert.ok(end.includes('>SoundOn</a>') && end.includes('>Apple Podcasts</a>'));
  assert.ok(/href="\.\.\/playoff\.html"[^>]*>看這份數據<\/a>/.test(end));
  assert.ok(/href="https:\/\/www\.facebook\.com\/profile\.php\?id=1"[^>]*>到 FB 粉專討論<\/a>/.test(end));
});

test('文章頁｜訂閱區塊：現階段放 RSS', () => {
  const h = renderArticle(A, CTX);
  assert.ok(h.includes('id="subscribe"'));
  assert.ok(h.includes('href="https://example.github.io/vbg/feed.xml"'));
  assert.ok(h.includes('<link rel="alternate" type="application/rss+xml" title="VBG 專欄" href="https://example.github.io/vbg/feed.xml">'));
});

test('文章頁｜共用樣式、導覽列、頁尾與唯一的一支程式', () => {
  const h = renderArticle(A, CTX);
  assert.ok(h.includes('<link rel="stylesheet" href="../shared/vbg.css?v=6">'));
  assert.ok(h.includes('<link rel="stylesheet" href="../shared/column.css?v=3">'));
  assert.ok(h.includes('<body data-base="../">'));
  assert.ok(h.includes('<nav id="sitenav"></nav>'));
  assert.ok(h.includes('<footer class="site" id="sitefooter"></footer>'));
  assert.equal(count(h, /<script/g), 1);
  assert.ok(h.includes('<script src="../shared/site.js?v=10"></script>'));
  assert.ok(h.includes('<meta name="viewport" content="width=device-width, initial-scale=1">'));
});

// ---------- 專欄列表 ----------

test('列表｜最新一篇在上方附摘要，較早的在過往文章，連到各自的頁面，文字轉義', () => {
  const h = renderIndex([A, B], CTX);
  const iA = h.indexOf('href="2026-12-10-abs.html"');
  const iB = h.indexOf('href="2026-12-01-old.html"');
  assert.ok(iA > 0 && iB > iA);
  assert.ok(h.includes('好球帶的&lt;距離&gt; &amp; &quot;誤差&quot;'));
  assert.ok(h.includes('摘要 &lt;b&gt;粗&lt;/b&gt; &amp; 更多'));
  assert.ok(iB > h.indexOf('id="past"') && h.includes('2026-12-01'));
  assert.ok(!h.includes('第一篇即將上線'));
});

test('列表｜還沒有文章時顯示「第一篇即將上線」', () => {
  const h = renderIndex([], CTX);
  assert.ok(h.includes('第一篇即將上線'));
  assert.ok(!/href="\d{4}-/.test(h), '不該有文章連結');
});

test('列表｜頁面標題、分享預覽、訂閱區塊、共用樣式與程式', () => {
  const h = renderIndex([A], CTX);
  assert.ok(h.includes('<title>VBG 專欄</title>'));
  assert.ok(h.includes('<h1>VBG 專欄</h1>'));
  assert.ok(h.includes('<meta property="og:type" content="website">'));
  assert.ok(h.includes('<meta property="og:url" content="https://example.github.io/vbg/dashboard/columns/">'));
  assert.ok(h.includes('<meta property="og:image" content="https://example.github.io/vbg/dashboard/shared/og-default.png">'));
  assert.ok(h.includes('id="subscribe"'));
  assert.ok(h.includes('<body data-base="../">'));
  assert.equal(count(h, /<script/g), 1);
  assert.ok(h.includes('<script src="../shared/site.js?v=10"></script>'));
});

// ---------- feed.xml ----------

test('RSS｜頻道資訊與自我連結', () => {
  const x = renderFeed([A, B], CTX);
  assert.ok(x.startsWith('<?xml version="1.0" encoding="UTF-8"?>\n<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">'));
  assert.ok(x.includes('<title>VBG 專欄</title>'));
  assert.ok(x.includes('<link>https://example.github.io/vbg/dashboard/columns/</link>'));
  assert.ok(x.includes('<description>中職數據專欄</description>'));
  assert.ok(x.includes('<language>zh-TW</language>'));
  assert.ok(x.includes('<atom:link href="https://example.github.io/vbg/feed.xml" rel="self" type="application/rss+xml"/>'));
  assert.ok(x.includes('<lastBuildDate>Wed, 09 Dec 2026 16:00:00 GMT</lastBuildDate>'));
  assert.ok(x.trimEnd().endsWith('</channel>\n</rss>'));
});

test('RSS｜項目依傳入順序，連結都是完整網址，文字轉義', () => {
  const x = renderFeed([A, B], CTX);
  assert.equal(count(x, /<item>/g), 2);
  const url = 'https://example.github.io/vbg/dashboard/columns/2026-12-10-abs.html';
  const first = x.slice(x.indexOf('<item>'), x.indexOf('</item>'));
  assert.ok(first.includes('<title>好球帶的&lt;距離&gt; &amp; &quot;誤差&quot;</title>'));
  assert.ok(first.includes(`<link>${url}</link>`));
  assert.ok(first.includes(`<guid isPermaLink="true">${url}</guid>`));
  assert.ok(first.includes('<pubDate>Wed, 09 Dec 2026 16:00:00 GMT</pubDate>'));
  assert.ok(first.includes('<description>摘要 &lt;b&gt;粗&lt;/b&gt; &amp; 更多</description>'));
  assert.ok(first.includes('<category>ABS</category>') && first.includes('<category>裁判</category>'));
  assert.ok(x.indexOf('2026-12-10-abs') < x.indexOf('2026-12-01-old'));
});

test('RSS｜沒有文章時仍是有效頻道：沒有 item，也沒有 lastBuildDate', () => {
  const x = renderFeed([], CTX);
  assert.ok(x.includes('<channel>') && x.includes('</channel>'));
  assert.equal(count(x, /<item>/g), 0);
  assert.ok(!x.includes('lastBuildDate'));
});

// ---------- 最新文章清單（給連結頁） ----------

test('清單｜只放公開欄位，網址相對於 dashboard/', () => {
  assert.deepEqual(columnsIndexJson([A, B]), {
    version: 1,
    columns: [
      { title: A.title, date: '2026-12-10', summary: A.summary, tags: ['ABS', '裁判'], url: 'columns/2026-12-10-abs.html' },
      { title: '舊文', date: '2026-12-01', summary: '舊摘要', tags: ['富邦', '票房', '啦啦隊'], url: 'columns/2026-12-01-old.html' },
    ],
  });
  assert.deepEqual(columnsIndexJson([]), { version: 1, columns: [] });
});

test('不修改輸入', () => {
  const snap = JSON.stringify([A, B, CTX]);
  renderArticle(A, CTX); renderIndex([A, B], CTX); renderFeed([A, B], CTX); columnsIndexJson([A, B]);
  assert.equal(JSON.stringify([A, B, CTX]), snap);
});

// ---------- 切片 10：過往文章索引（專欄規格書 W05） ----------

const PAST = {
  columns: [
    { date: '2025-01-05', title: '舊文<一>', venue: '運動視界', url: '' },
    { date: '2026-12-05', title: '二軍常駐啦啦隊', venue: '運動視界', url: 'https://www.sportsv.net/articles/129752' },
    { date: '2025-05-08', title: 'WPA & 情境', venue: '野球革命', url: '' },
  ],
};

test('過往文章｜設定：依日期新到舊排序，只留四個欄位', () => {
  assert.deepEqual(validatePast(PAST), [
    { date: '2026-12-05', title: '二軍常駐啦啦隊', venue: '運動視界', url: 'https://www.sportsv.net/articles/129752' },
    { date: '2025-05-08', title: 'WPA & 情境', venue: '野球革命', url: '' },
    { date: '2025-01-05', title: '舊文<一>', venue: '運動視界', url: '' },
  ]);
});

test('過往文章｜設定：日期、標題、網址不對就失敗，訊息指出是哪一篇', () => {
  const bad = (row) => ({ columns: [{ date: '2025-01-05', title: 'T', venue: '運動視界', url: '', ...row }] });
  assert.throws(() => validatePast(bad({ date: '2025/01/05' })), /T/);
  assert.throws(() => validatePast(bad({ date: '2025-02-30' })), /T/);
  assert.throws(() => validatePast(bad({ title: '' })), /第 1 篇/);
  assert.throws(() => validatePast(bad({ url: 'http://x.com' })), /T/);
  assert.throws(() => validatePast({}), /columns/);
});

test('過往文章｜設定：草稿的 Google 文件連結絕不能上網站', () => {
  assert.throws(() => validatePast({ columns: [{ date: '2025-01-05', title: 'T', venue: '運動視界', url: 'https://docs.google.com/document/d/x/edit' }] }), /Google/);
});

test('過往文章｜歷年收成一條捲動區，每季一個區塊，只預設展開最新一季，附「全部展開」鈕', () => {
  const h = renderIndex([A], CTX, validatePast(PAST));
  const past = h.slice(h.indexOf('id="past"'));
  assert.ok(h.indexOf('id="subscribe"') < h.indexOf('id="past"'), '本站文章與訂閱在上，過往文章在下');
  assert.ok(past.includes('<h2 id="past-title">過往文章</h2>'));
  assert.ok(past.includes('共 3 篇'));
  assert.ok(past.includes('<div class="past-scroll" id="past-scroll">'));
  assert.ok(past.includes('<button type="button" class="btn" id="past-expand" aria-expanded="false" aria-controls="past-scroll">全部展開</button>'));
  const years = past.match(/<details class="past-year" name="past-year"( open)?>/g);
  assert.equal(years.length, 2, '2026、2025 兩季');
  assert.equal(years.filter((d) => d.includes(' open')).length, 1, '只展開一季');
  assert.ok(past.indexOf('<details class="past-year" name="past-year" open>') < past.indexOf('2026</span>'), '展開的是最新一季');
  assert.ok(past.indexOf('2026</span>') < past.indexOf('2025</span>'));
  assert.ok(past.includes('<span class="caption">2 篇</span>'));
});

test('過往文章｜運動視界文章附標誌連結到原文，野球革命附標誌，沒有網址只顯示標題', () => {
  const past = renderIndex([A], CTX, validatePast(PAST)).split('id="past"')[1];
  assert.ok(past.includes('<a href="https://www.sportsv.net/articles/129752">二軍常駐啦啦隊</a> <a class="venue-logo sportsv" href="https://www.sportsv.net/articles/129752" title="在運動視界閱讀" aria-label="在運動視界閱讀"><img src="../shared/logos/sportsv.svg" alt="運動視界" loading="lazy"></a>'));
  assert.ok(past.includes('<span>WPA &amp; 情境</span> <span class="venue-logo rebas" title="刊登於野球革命"><img src="../shared/logos/rebas.png" alt="野球革命" loading="lazy"></span>'));
  assert.ok(past.includes('<span>舊文&lt;一&gt;</span> <span class="venue-logo sportsv"'), '沒有網址：標誌不做連結');
  assert.ok(past.indexOf('二軍常駐') < past.indexOf('WPA') && past.indexOf('WPA') < past.indexOf('舊文&lt;一'), '從最新排起');
});

test('專欄列表｜本站文章同步刊在運動視界時附標誌連結，且不在過往文章重複列出', () => {
  const mirrorPast = validatePast({ columns: PAST.columns.concat([{ date: A.date, title: A.title, venue: '運動視界', url: 'https://www.sportsv.net/articles/1' }]) });
  const h = renderIndex([A], CTX, mirrorPast);
  const [top, past] = h.split('id="past"');
  assert.ok(top.includes('<a class="venue-logo sportsv" href="https://www.sportsv.net/articles/1"'), '本站文章旁有運動視界標誌');
  assert.ok(!past.includes('https://www.sportsv.net/articles/1"'), '過往文章不再列這篇');
  assert.ok(past.includes('共 3 篇'));
});

test('過往文章｜沒有傳入時不輸出這個區塊', () => {
  assert.ok(!renderIndex([A], CTX).includes('id="past"'));
  assert.ok(!renderIndex([A], CTX, []).includes('id="past"'));
});

test('專欄列表｜上方只放最新一篇，較早的本站文章收進過往文章並連到站內全文', () => {
  const older = Object.assign({}, A, { slug: '2024-03-01-older', date: '2024-03-01', title: '較早的本站文章' });
  const cfg = validatePast({ columns: [{ date: older.date, title: older.title, venue: '運動視界', url: 'https://www.sportsv.net/articles/7' }] });
  const [top, past] = renderIndex([A, older], CTX, cfg).split('id="past"');
  assert.ok(top.includes(A.slug + '.html') && !top.includes('2024-03-01-older'));
  assert.ok(past.includes('<a href="2024-03-01-older.html">較早的本站文章</a>'));
  assert.equal((past.match(/較早的本站文章/g) || []).length, 1, '不重複列');
  assert.ok(past.includes('class="venue-logo sportsv" href="https://www.sportsv.net/articles/7"'));
  assert.ok(past.includes('共 1 篇'));
});

test('文章頁｜開頭與結尾各有一個回上一頁，沒有上一頁時連到專欄列表', () => {
  const h = renderArticle(A, CTX);
  assert.equal((h.match(/<a class="btn back-link" href="index\.html">← 回上一頁<\/a>/g) || []).length, 2);
  assert.ok(h.indexOf('back-link') < h.indexOf('<h1>') && h.lastIndexOf('back-link') > h.indexOf('article-end'));
});

test('文章頁｜三句話看懂放在標題與內文之間、有轉義；舊文章不出現', () => {
  const h = renderArticle({ ...A, brief: { question: '誰<強>？', answer: '投手。', why: '好懂。' } }, CTX);
  const at = ['</header>', 'class="brief"', '誰&lt;強&gt;？', 'class="article-body"'].map((x) => h.indexOf(x));
  assert.ok(at.every((x, i) => x > 0 && (i === 0 || x > at[i - 1])));
  assert.ok(!renderArticle(A, CTX).includes('class="brief"'));
});
