'use strict';
// 季冠軍判定：封王當天就算產生，沒確定不能標
const test = require('node:test');
const assert = require('node:assert/strict');
const { halfChampions } = require('../engine/backtest.js');

const CFG = { halves: [{ name: '上半季', fromSno: 1, toSno: 4 }, { name: '下半季', fromSno: 5, toSno: 6 }] };
// r：'h' 主勝、'a' 客勝、't' 和局、null 未賽。主隊一律 A、客隊一律 B
const games = (rs) => rs.map((r, i) => ({ sno: i + 1, date: '2026-04-0' + (i + 1), home: 'A', away: 'B', played: r !== null,
  hs: r === null ? null : r === 'h' ? 2 : 1, as: r === null ? null : r === 'a' ? 2 : 1 }));
const run = (rs) => halfChampions({ games: games(rs) }, CFG);

test('季冠軍｜提前封王：日期是確定那一天，不是半季最後一天', () => {
  assert.deepEqual(run(['h', 'h', 'h', null, null, null]), [{ half: '上半季', team: 'A', date: '2026-04-03' }]);
});
test('季冠軍｜領先但還可能被追平時不標', () => {
  assert.deepEqual(run(['h', 'h', null, null, null, null]), []);
});
test('季冠軍｜打完同勝率要加賽，不標', () => {
  assert.deepEqual(run(['h', 'h', 'a', 'a', null, null]), []);
});
test('季冠軍｜和局不計入勝率；上下半季各自判定', () => {
  assert.deepEqual(run(['h', 't', 't', 't', 'a', 'a']), [
    { half: '上半季', team: 'A', date: '2026-04-04' }, { half: '下半季', team: 'B', date: '2026-04-06' }]);
});
test('季冠軍｜賽程資料不完整時不判定', () => {
  const g = games(['h', 'h', 'h', null, null, null]).filter((x) => x.sno !== 4);
  assert.deepEqual(halfChampions({ games: g }, CFG), []);
});
test('季冠軍｜補賽排在很後面也照比賽日計算', () => {
  const g = games(['h', 'h', 'a', 'h', null, null]);
  g[0].date = '2026-09-01';
  assert.deepEqual(halfChampions({ games: g }, CFG).map((c) => c.date), ['2026-09-01']);
});
