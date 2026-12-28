'use strict';
// 首頁：最新單集 → 最新文章 → 近一年最多人聽 → 近一年熱門文章
const test = require('node:test');
const assert = require('node:assert/strict');
const { validatePopular, withinYear, renderHome } = require('../tools/home-page.js');

const NOW = Date.parse('2026-12-22T00:00:00Z');
const row = (n, date) => ({ title: '項目' + n, date, url: 'https://example.com/' + n });
const group = (items) => ({ asOf: items.length ? '2026-12-22' : '', source: '測試', items });
const COL = { slug: '2026-12-20-x', title: '新文<章>', date: '2026-12-20', summary: '摘要', images: ['images/x.png'] };
const PAST = [{ date: '2026-12-20', title: '新文<章>', venue: '運動視界', url: 'https://www.sportsv.net/articles/9' }];
const base = (o) => Object.assign({
  siteUrl: 'https://e.com/', cols: [COL], past: PAST, now: NOW, platforms: { Spotify: 'https://open.spotify.com/show/a' },
  episodes: [{ title: 'EP2', link: 'https://p.com/2', date: '2026-12-18' }, { title: 'EP1', link: 'https://p.com/1', date: '2026-12-11' }],
  popular: { episodes: group([row(1, '2026-02-01')]), articles: group([{ title: '新文<章>', date: '2026-12-20', url: PAST[0].url }]) },
}, o);

test('首頁｜四個區塊順序固定', () => {
  const h = renderHome(base());
  const at = ['latest-episode', 'latest-article', 'top-episodes', 'top-articles'].map((id) => h.indexOf('id="' + id + '"'));
  assert.ok(at.every((x) => x > 0));
  assert.deepEqual(at, at.slice().sort((a, b) => a - b));
});
test('首頁｜只放最新一集與最新一篇，標題跳脫，文章連到站內', () => {
  const h = renderHome(base());
  assert.ok(h.includes('EP2') && !h.includes('EP1'));
  assert.ok(h.includes('<a href="columns/2026-12-20-x.html">新文&lt;章&gt;</a>'));
  assert.ok(h.includes('src="columns/images/x.png"'));
});
test('首頁｜熱門文章若本站有全文就連站內', () => {
  const top = renderHome(base()).split('id="top-articles"')[1];
  assert.ok(top.includes('class="card" href="columns/2026-12-20-x.html"'));
});
test('首頁｜沒有排行名單時整個區塊不出現', () => {
  const h = renderHome(base({ popular: { episodes: group([]), articles: group([]) } }));
  assert.ok(!h.includes('top-episodes') && !h.includes('top-articles'));
});
test('近一年｜剛好 365 天算在內、366 天與未來日期略過，維持名次，最多 3 筆', () => {
  const items = [row(1, '2025-12-21'), row(2, '2025-12-22'), row(3, '2027-01-01'), row(4, '2026-05-01'), row(5, '2026-01-01'), row(6, '2026-08-01'), row(7, '2026-09-01')];
  assert.deepEqual(withinYear(items, NOW).map((r) => r.title), ['項目2', '項目4', '項目5']);
});
test('排行設定｜缺標題、日期錯、非 https、Google 文件連結都擋下', () => {
  const bad = (r) => () => validatePopular({ episodes: group([Object.assign(row(1, '2026-01-01'), r)]), articles: group([]) });
  assert.doesNotThrow(bad({}));
  assert.throws(bad({ title: '' }), /標題/);
  assert.throws(bad({ date: '2026/1/1' }), /日期/);
  assert.throws(bad({ url: 'http://a.com' }), /網址/);
  assert.throws(bad({ url: 'https://docs.google.com/document/d/x' }), /網址/);
});
test('首頁｜五個入口：Podcast 與專欄在最前面，每個都有一句說明', () => {
  const grid = renderHome(base()).split('class="entry-grid"')[1].split('</nav>')[0];
  assert.deepEqual([...grid.matchAll(/class="entry" href="([^"]+)"/g)].map((m) => m[1]), ['listen.html', 'columns/index.html', 'cheer.html', 'games.html', 'playoff.html']);
  assert.equal((grid.match(/<span class="caption">[^<]+<\/span>/g) || []).length, 5);
});
