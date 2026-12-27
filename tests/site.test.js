'use strict';
// 共用導覽列與資料更新時間（內容頁規格書 C12、C13）
const test = require('node:test');
const assert = require('node:assert/strict');
const S = require('../dashboard/shared/site.js');

const NOW = Date.parse('2026-12-04T00:00:00Z');

const FRESH_TABLE = [
  ['剛更新', '2026-12-03T16:00:00Z', false, '資料更新時間：2026-12-04 00:00（台北）'],
  ['剛好 3 天：還不算過期', '2026-12-01T00:00:00Z', false, '資料更新時間：2026-12-01 08:00（台北）'],
  ['超過 3 天：紅字', '2026-11-30T23:59:00Z', true, '資料更新時間：2026-12-01 07:59（台北），已超過 3 天未更新'],
  ['從未成功更新', '', true, '資料更新時間：尚未成功更新'],
  ['格式錯誤', 'yesterday', true, '資料更新時間：格式無法辨識'],
];
for (const [name, iso, stale, text] of FRESH_TABLE) {
  test('更新時間｜' + name, () => assert.deepEqual(S.freshness(iso, NOW), { text, stale }));
}

test('導覽列｜八個分頁，順序與名稱固定（專欄規格書 W06、W15）', () => {
  assert.deepEqual(S.PAGES.map((p) => [p.file, p.label]), [
    ['index.html', '首頁'], ['playoff.html', '季後賽機率'], ['projection.html', '成績預測'], ['cheer.html', '啦啦隊影片排行'], ['listen.html', 'Podcast'],
    ['columns/index.html', '專欄'], ['games.html', '遊戲'], ['about.html', '關於我們']]);
});

test('導覽列｜目前頁面判斷；資料夾根目錄視為第一頁', () => {
  assert.equal(S.currentPage('/repo/dashboard/cheer.html'), 'cheer.html');
  assert.equal(S.currentPage('/repo/dashboard/'), 'index.html');
  assert.equal(S.currentPage('/repo/dashboard/unknown.html'), 'index.html');
  assert.equal(S.currentPage('/repo/dashboard/games.html'), 'games.html');
});

test('導覽列｜專欄資料夾裡的列表與每篇文章都標示「專欄」分頁', () => {
  assert.equal(S.currentPage('/repo/dashboard/columns/'), 'columns/index.html');
  assert.equal(S.currentPage('/repo/dashboard/columns/index.html'), 'columns/index.html');
  assert.equal(S.currentPage('/repo/dashboard/columns/2026-12-10-abs.html'), 'columns/index.html');
});

test('導覽列｜連結加上頁面的 data-base 前綴，並標示目前分頁', () => {
  assert.deepEqual(S.navItems('../', '/repo/dashboard/columns/2026-12-10-abs.html'), [
    { href: '../index.html', label: '首頁', current: false },
    { href: '../playoff.html', label: '季後賽機率', current: false },
    { href: '../projection.html', label: '成績預測', current: false },
    { href: '../cheer.html', label: '啦啦隊影片排行', current: false },
    { href: '../listen.html', label: 'Podcast', current: false },
    { href: '../columns/index.html', label: '專欄', current: true },
    { href: '../games.html', label: '遊戲', current: false },
    { href: '../about.html', label: '關於我們', current: false },
  ]);
  assert.deepEqual(S.navItems('', '/repo/dashboard/cheer.html').map((n) => [n.href, n.current]), [
    ['index.html', false], ['playoff.html', false], ['projection.html', false], ['cheer.html', true], ['listen.html', false], ['columns/index.html', false], ['games.html', false], ['about.html', false]]);
});

test('導流入口｜頁尾導到 Podcast 與本站專欄，連結同樣加上 data-base 前綴', () => {
  assert.deepEqual(S.GATEWAY.map((g) => [g.href, g.label]), [['listen.html#podcast', '聽 VBG Podcast'], ['columns/index.html', '讀 VBG 專欄']]);
  assert.deepEqual(S.gatewayItems('../').map((g) => g.href), ['../listen.html#podcast', '../columns/index.html']);
  assert.deepEqual(S.gatewayItems('').map((g) => g.href), ['listen.html#podcast', 'columns/index.html']);
  assert.equal(S.gatewayItems('../')[0].primary, true);
});

// ---------- 連結頁「最新 5 篇」（專欄規格書 W06、失效條件：本站文章少於 5 篇時以運動視界補滿） ----------

const OWN = [
  { title: '本站新文', date: '2026-12-10', summary: 'S', tags: ['a', 'b'], url: 'columns/2026-12-10-new.html' },
  { title: '本站同日', date: '2026-12-05', summary: 'S', tags: ['a', 'b'], url: 'columns/2026-12-05-same.html' },
];
const LEGACY = [
  { date: '2026-12-05', title: '運動視界同日', url: 'https://www.sportsv.net/articles/3' },
  { date: '2026-11-28', title: '運動視界二', url: 'https://www.sportsv.net/articles/2' },
  { date: '2026-11-25', title: '沒有網址', url: '' },
  { date: '2026-11-15', title: '運動視界一', url: 'https://www.sportsv.net/articles/1' },
  { date: '2026-11-12', title: '運動視界零', url: 'https://www.sportsv.net/articles/0' },
];

test('最新 5 篇｜本站與運動視界依日期新到舊合併，同一天本站在前；沒有網址的舊文略過', () => {
  assert.deepEqual(S.mergeLatest(OWN, LEGACY, 5), [
    { title: '本站新文', date: '2026-12-10', url: 'columns/2026-12-10-new.html', own: true },
    { title: '本站同日', date: '2026-12-05', url: 'columns/2026-12-05-same.html', own: true },
    { title: '運動視界同日', date: '2026-12-05', url: 'https://www.sportsv.net/articles/3', own: false },
    { title: '運動視界二', date: '2026-11-28', url: 'https://www.sportsv.net/articles/2', own: false },
    { title: '運動視界一', date: '2026-11-15', url: 'https://www.sportsv.net/articles/1', own: false },
  ]);
});

test('最新 5 篇｜本站文章夠多時只放本站；任一邊缺資料也能運作', () => {
  const many = Array.from({ length: 6 }, (_, i) => ({ title: 'T' + i, date: '2026-12-2' + i, url: 'columns/2026-12-2' + i + '-t.html' }));
  assert.deepEqual(S.mergeLatest(many, LEGACY, 5).map((x) => x.title), ['T5', 'T4', 'T3', 'T2', 'T1']);
  assert.equal(S.mergeLatest(null, LEGACY, 5).length, 4);
  assert.equal(S.mergeLatest(OWN, undefined, 5).length, 2);
  assert.deepEqual(S.mergeLatest([], [], 5), []);
});

test('最新 5 篇｜本站網址只接受 columns/ 底下的站內頁，舊文只接受 https', () => {
  const r = S.mergeLatest(
    [{ title: '壞', date: '2026-12-10', url: 'javascript:alert(1)' }, { title: '好', date: '2026-12-09', url: 'columns/2026-12-09-ok.html' }],
    [{ title: '壞舊', date: '2026-12-08', url: 'http://x.com' }], 5);
  assert.deepEqual(r.map((x) => x.title), ['好']);
});

// ---------- 頁首：左上 VBG 標誌，點了回首頁 ----------
test('頁首｜標誌連回首頁，子資料夾頁面加上 data-base 前綴', () => {
  assert.equal(S.homeHref(''), 'index.html');
  assert.equal(S.homeHref('../'), '../index.html');
});
test('頁首｜VBG 標誌含 V、B、G 三組圖形（載入動畫輪流跳動用），線條跟著文字色變', () => {
  for (const cls of ['v', 'b', 'g']) assert.ok(S.MARK_SVG.includes('<g class="' + cls + '"'), cls);
  assert.ok(S.MARK_SVG.includes('stroke="currentColor"'));
  assert.ok(!S.MARK_SVG.includes('stroke="#000"'));
});

test('回上一頁｜從本站點進來才用瀏覽器上一頁，外部或直接開啟就走連結', () => {
  const o = 'https://battlesymphony.github.io';
  assert.equal(S.canGoBack(o + '/cpbl-season-engine/dashboard/index.html', o, 2), true);
  assert.equal(S.canGoBack('https://www.facebook.com/', o, 5), false);
  assert.equal(S.canGoBack('', o, 1), false);
  assert.equal(S.canGoBack(o + '.evil.com/', o, 3), false);
  assert.equal(S.canGoBack(o + '/x', o, 1), false);
});

test('瀏覽統計｜同一頁的不同網址寫法算同一筆', () => {
  const b = '/cpbl-season-engine/dashboard/';
  assert.equal(S.statsPath(b + 'columns/a.html'), '/dashboard/columns/a.html');
  assert.equal(S.statsPath(b + 'columns/'), '/dashboard/columns/index.html');
  assert.equal(S.statsPath(b), '/dashboard/index.html');
  assert.equal(S.statsPath('/cpbl-season-engine-x/a.html'), '/cpbl-season-engine-x/a.html');
});
test('瀏覽統計｜計數程式固定版本並帶雜湊，只在正式網域載入', () => {
  assert.match(S.STATS.src, /^https:\/\/gc\.zgo\.at\/count\.v\d+\.js$/);
  assert.match(S.STATS.integrity, /^sha384-/);
  assert.equal(S.STATS.host, 'battlesymphony.github.io');
});
