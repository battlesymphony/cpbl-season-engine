'use strict';
// 切片 10：遊戲專區（專欄規格書 W15～W17、失效條件、DoD 7）。
const test = require('node:test');
const assert = require('node:assert/strict');
const { validateGames, renderGames } = require('../tools/games-page.js');

const OK = {
  games: [
    { title: '總A<你>來當', summary: '文本 & 遊戲', playTime: '約 15 分鐘', status: '可以玩', url: 'https://example.github.io/play/?a=1&b=2' },
    { title: '高中球隊養成', summary: '台灣地圖', playTime: '', status: '製作中', url: '' },
  ],
};
const clone = (x) => JSON.parse(JSON.stringify(x));

test('設定｜正確的設定原樣回傳遊戲清單（只留這五個欄位）', () => {
  const cfg = clone(OK);
  cfg.games[0].extra = 'x';
  assert.deepEqual(validateGames(cfg), [
    { title: '總A<你>來當', summary: '文本 & 遊戲', playTime: '約 15 分鐘', status: '可以玩', url: 'https://example.github.io/play/?a=1&b=2' },
    { title: '高中球隊養成', summary: '台灣地圖', playTime: '', status: '製作中', url: '' },
  ]);
});

test('設定｜playTime、url 沒寫視為空字串', () => {
  const g = validateGames({ games: [{ title: 'T', summary: 'S', status: '製作中' }] });
  assert.deepEqual(g, [{ title: 'T', summary: 'S', playTime: '', status: '製作中', url: '' }]);
});

test('設定｜缺標題或介紹時失敗，訊息指出是哪一款', () => {
  const a = clone(OK); delete a.games[1].summary;
  assert.throws(() => validateGames(a), /高中球隊養成/);
  const b = clone(OK); b.games[0].title = '';
  assert.throws(() => validateGames(b), /第 1 款/);
});

test('設定｜狀態只能是「可以玩」或「製作中」', () => {
  const a = clone(OK); a.games[1].status = '開發中';
  assert.throws(() => validateGames(a), /高中球隊養成/);
});

test('設定｜可以玩一定要有 https 網址；製作中不能有網址', () => {
  const a = clone(OK); a.games[0].url = '';
  assert.throws(() => validateGames(a), /總A<你>來當/);
  const b = clone(OK); b.games[0].url = 'http://example.com/';
  assert.throws(() => validateGames(b), /總A<你>來當/);
  const c = clone(OK); c.games[1].url = 'https://example.com/';
  assert.throws(() => validateGames(c), /高中球隊養成/);
});

test('設定｜沒有 games 陣列或是空的就失敗', () => {
  assert.throws(() => validateGames({}), /games/);
  assert.throws(() => validateGames({ games: [] }), /games/);
});

test('頁面｜每款一張卡片，依設定順序；文字與網址都轉義', () => {
  const h = renderGames(validateGames(OK));
  assert.equal((h.match(/<article class="game-card">/g) || []).length, 2);
  assert.ok(h.indexOf('總A&lt;你&gt;來當') < h.indexOf('高中球隊養成'));
  assert.ok(h.includes('<h2>總A&lt;你&gt;來當</h2>'));
  assert.ok(h.includes('文本 &amp; 遊戲'));
});

test('頁面｜可以玩：顯示遊玩時間與「開始玩」按鈕', () => {
  const h = renderGames(validateGames(OK));
  const card = h.slice(h.indexOf('<article class="game-card">'), h.indexOf('</article>'));
  assert.ok(card.includes('<a class="btn primary" href="https://example.github.io/play/?a=1&amp;b=2">開始玩</a>'));
  assert.ok(card.includes('遊玩時間：約 15 分鐘'));
});

test('頁面｜製作中：顯示「製作中」標記，沒有任何連結，也不顯示空的遊玩時間', () => {
  const h = renderGames(validateGames(OK));
  const start = h.lastIndexOf('<article class="game-card">');
  const card = h.slice(start, h.indexOf('</article>', start));
  assert.ok(card.includes('<span class="game-status">製作中</span>'));
  assert.ok(!card.includes('<a '));
  assert.ok(!card.includes('遊玩時間'));
});

test('頁面｜骨架：標題、共用樣式、導覽列、頁尾、唯一一支程式、沒有 data-base', () => {
  const h = renderGames(validateGames(OK));
  assert.match(h, /^<!doctype html>\n<html lang="zh-Hant">/);
  assert.ok(h.includes('<meta name="viewport" content="width=device-width, initial-scale=1">'));
  assert.ok(h.includes('<title>遊戲｜VBG 中職生態系</title>'));
  assert.ok(h.includes('<h1>遊戲</h1>'));
  assert.ok(h.includes('<link rel="stylesheet" href="shared/vbg.css?v=6">'));
  assert.ok(h.includes('<link rel="stylesheet" href="shared/column.css?v=3">'));
  assert.ok(h.includes('<body>'));
  assert.ok(h.includes('<nav id="sitenav"></nav>'));
  assert.ok(h.includes('<footer class="site" id="sitefooter"></footer>'));
  assert.equal((h.match(/<script/g) || []).length, 1);
  assert.ok(h.includes('<script src="shared/site.js?v=10"></script>'));
});

test('頁面｜不修改輸入', () => {
  const g = validateGames(OK);
  const snap = JSON.stringify(g);
  renderGames(g);
  assert.equal(JSON.stringify(g), snap);
});
