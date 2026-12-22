'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { validateAbout, episodeCount, renderAbout } = require('../tools/about-page.js');

const CFG = { lead: '一句話', intro: ['介紹<b>'], people: [{ name: 'A', role: '主持人', bio: '甲' }, { name: 'B', bio: '乙' }] };
const CTX = { siteUrl: 'https://e.com/', facebook: 'https://fb.com/x', platforms: { Spotify: 'https://s.com/a?x=1&y=2' } };

test('關於我們｜介紹、主持人、粉專與收聽平台都在，文字轉義', () => {
  const h = renderAbout(validateAbout(CFG), CTX);
  assert.ok(h.includes('介紹&lt;b&gt;'));
  assert.equal((h.match(/class="player"/g) || []).length, 2);
  assert.ok(h.includes('href="https://fb.com/x"') && h.includes('href="https://s.com/a?x=1&amp;y=2"'));
  assert.ok(h.includes('href="https://e.com/dashboard/about.html"'));
});
test('關於我們｜缺一句話介紹、沒有內文、主持人缺名字都擋下', () => {
  assert.throws(() => validateAbout({ ...CFG, lead: '' }), /lead/);
  assert.throws(() => validateAbout({ ...CFG, intro: [] }), /intro/);
  assert.throws(() => validateAbout({ ...CFG, people: [{ bio: '甲' }] }), /第 1 位/);
});
test('關於我們｜實際設定可用，且不含 Email', () => {
  const h = renderAbout(validateAbout(JSON.parse(fs.readFileSync(path.join(__dirname, '../config/about.json'), 'utf8'))), CTX);
  assert.ok(h.includes('Michael') && h.includes('Tim'));
  assert.ok(!/[\w.]+@[\w.]+\.\w+/.test(h));
});
test('關於我們｜計分板用傳入的集數與文章數，沒有數字的格子不顯示', () => {
  const a = validateAbout(CFG);
  const h = renderAbout(a, { ...CTX, episodes: 128, articles: 124 });
  assert.ok(h.includes('<dt>單集</dt><dd>128</dd>') && h.includes('<dt>文章</dt><dd>124</dd>'));
  assert.ok(!renderAbout(a, { ...CTX, episodes: 0 }).includes('<dt>單集</dt>'));
  assert.equal(episodeCount([{ title: '特別節目' }, { title: 'EP127 a' }, { title: 'EP128 b' }]), 128);
  assert.equal(episodeCount(undefined), 0);
});
test('關於我們｜時間軸由舊到新，日期錯或 Google 文件連結擋下', () => {
  const ms = (m) => validateAbout({ ...CFG, milestones: m });
  assert.deepEqual(ms([{ date: '2026-01-01', label: '乙' }, { date: '2024-01-01', label: '甲' }]).milestones.map((m) => m.label), ['甲', '乙']);
  assert.throws(() => ms([{ date: '2026/1/1', label: '乙' }]), /日期/);
  assert.throws(() => ms([{ date: '2026-01-01', label: '乙', url: 'https://docs.google.com/document/d/x' }]), /網址/);
});
