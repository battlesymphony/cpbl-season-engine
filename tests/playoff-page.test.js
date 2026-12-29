'use strict';
// 季後賽機率頁：手機預設突出機率最高的一隊（輕度球迷改版，2026-12-28 決定）。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const html = fs.readFileSync(path.join(__dirname, '../dashboard/playoff.html'), 'utf8').replace(/\r\n/g, '\n');
const src = html.match(/  function rankTeams\([\s\S]*?\n  }\n/)[0];
const rankTeams = new Function(src + 'return rankTeams;')();
const point = (rows) => ({ teams: rows.map(([playoff, direct]) => ({ playoff, direct })), record: rows.map(([, , w, l]) => ({ w, l, t: 0 })) });
const names = (rows, metric) => rankTeams(['甲', '乙', '丙'], point(rows), metric).map((r) => r.t).join('');

test('機率頁｜依目前切換的機率由高到低', () => {
  const rows = [[0.5, 0.3, 50, 50], [0.9, 0.1, 55, 45], [0.2, 0, 40, 60]];
  assert.equal(names(rows, 'playoff'), '乙甲丙');
  assert.equal(names(rows, 'direct'), '甲乙丙');
});
test('機率頁｜同為 100% 時比直接台灣大賽機率，再比勝率', () => {
  assert.equal(names([[1, 0, 70, 50], [1, 1, 60, 60], [1, 0, 72, 48]], 'playoff'), '乙丙甲');
});
