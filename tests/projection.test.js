'use strict';
// 成績預測頁：計算結果檔的格式、數字合理性，以及頁面必要元素
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const DASH = path.join(__dirname, '..', 'dashboard');
const D = JSON.parse(fs.readFileSync(path.join(DASH, 'data/projection.json'), 'utf8'));
const html = fs.readFileSync(path.join(DASH, 'projection.html'), 'utf8');
const TEAMS = ['中信兄弟', '統一7-ELEVEn獅', '樂天桃猿', '富邦悍將', '味全龍', '台鋼雄鷹'];
const STATUS = ['', '去留待確認', '申請旅外', '未簽約'];

test('結果檔｜版本、賽季、日期與聯盟平均齊全', () => {
  assert.equal(D.version, 1);
  assert.ok(Number.isInteger(D.season));
  for (const k of ['frozenAt', 'rosterCheckedAt']) assert.match(D[k], /^\d{4}-\d{2}-\d{2}$/);
  for (const k of ['avg', 'ops', 'opsPlus', 'era', 'whip']) {
    assert.ok(D.league[k] > 0, k);
    const c = D.curve[k];
    assert.ok(c.q10 < 0 && c.q90 > 0 && c.step > 0 && c.from < c.q10, k + ' 分布');
    assert.ok(c.d.length > 10 && c.d.every((v) => v >= 0 && v <= 1), k + ' 濃淡');
  }
});

test('結果檔｜每位球員的球隊、角色、狀態合法，代碼不重複', () => {
  for (const [list, roles] of [[D.batters, ['主力', '替補']], [D.pitchers, ['先發', '後援']]]) {
    assert.ok(list.length > 0);
    assert.equal(new Set(list.map((p) => p.id)).size, list.length, '球員代碼重複');
    for (const p of list) assert.ok(p.name && TEAMS.includes(p.team) && roles.includes(p.role) && STATUS.includes(p.status), JSON.stringify(p));
  }
});

test('結果檔｜預測值都落在自己的 80% 區間內，2026 個人成績齊全', () => {
  const check = (p, keys, last) => {
    for (const k of keys) assert.ok(p[k].length === 3 && p[k][1] > 0 && p[k][1] < p[k][0] && p[k][0] < p[k][2], p.name + ' ' + k);
    for (const k of last) assert.ok(Number.isFinite(p.last[k]), p.name + ' last.' + k);
  };
  for (const p of D.batters) { check(p, ['avg', 'ops', 'opsPlus'], ['avg', 'ops', 'opsPlus']); assert.ok(p.p300 >= 0 && p.p300 <= 100); }
  for (const p of D.pitchers) { check(p, ['era', 'fip', 'whip'], ['era', 'whip']); assert.equal(p.era[0], p.fip[0], '防禦率用 FIP 預測，兩者預測值要相同'); }
});

test('頁面｜使用共用樣式、導覽列與頁尾，只讀計算結果檔', () => {
  for (const s of ['shared/vbg.css', 'shared/site.js?v=10', 'id="sitenav"', 'id="sitefooter"', "fetch('data/projection.json'", 'id="preseason"']) assert.ok(html.includes(s), s);
  assert.ok(!/\.csv/.test(html));
  assert.ok(!html.includes('尚未上線'), '正式頁不能留預覽標籤');
});
