'use strict';
// 切片 8：專欄原稿（Markdown＋文章資訊）轉網頁與檢查。規格見《專欄規格書》W09、W10 與 Markdown 支援範圍。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { NEW_RULES_FROM, addTermNotes, parseFrontMatter, validateMeta, markdownToHtml, loadColumns } = require('../tools/column.js');

const md = (src) => markdownToHtml(src, { file: 'a.md', lineOffset: 0 }).html;
const mdErr = (src, re) => assert.throws(() => markdownToHtml(src, { file: 'a.md', lineOffset: 0 }), re);

// ---------- Markdown 轉換（DoD 1） ----------

test('轉換｜二、三級標題', () => {
  assert.equal(md('## 前言'), '<h2>前言</h2>');
  assert.equal(md('### 小節'), '<h3>小節</h3>');
});

test('轉換｜段落：空行分段，段內換行用 <br>', () => {
  assert.equal(md('第一行\n第二行\n\n第二段'), '<p>第一行<br>第二行</p>\n<p>第二段</p>');
});

test('轉換｜粗體、斜體、連結', () => {
  assert.equal(md('**粗**與*斜*'), '<p><strong>粗</strong>與<em>斜</em></p>');
  assert.equal(md('看[官網](https://www.cpbl.com.tw/)'), '<p>看<a href="https://www.cpbl.com.tw/">官網</a></p>');
  assert.equal(md('[儀表板](../index.html)'), '<p><a href="../index.html">儀表板</a></p>');
});

test('轉換｜圖片單獨一行；緊接的斜體行當圖說', () => {
  assert.equal(md('![勝率圖](images/a-1.png)'),
    '<figure><img src="images/a-1.png" alt="勝率圖" loading="lazy"></figure>');
  assert.equal(md('![勝率圖](images/a-1.png)\n*圖一：各隊勝率*'),
    '<figure><img src="images/a-1.png" alt="勝率圖" loading="lazy"><figcaption>圖一：各隊勝率</figcaption></figure>');
});

test('轉換｜回傳文中用到的圖片路徑（依出現順序）', () => {
  const r = markdownToHtml('![a](images/x-1.png)\n\n文字\n\n![b](images/x-2.png)', { file: 'a.md', lineOffset: 0 });
  assert.deepEqual(r.images, ['images/x-1.png', 'images/x-2.png']);
});

test('轉換｜無序、有序清單（單層）', () => {
  assert.equal(md('- 甲\n- 乙'), '<ul><li>甲</li><li>乙</li></ul>');
  assert.equal(md('1. 甲\n2. 乙'), '<ol><li>甲</li><li>乙</li></ol>');
});

test('轉換｜引用：連續的 > 行合成一段，段內換行用 <br>', () => {
  assert.equal(md('> 第一句\n> 第二句'), '<blockquote><p>第一句<br>第二句</p></blockquote>');
});

test('轉換｜表格包在 table-wrap 裡，對齊符號忽略', () => {
  assert.equal(md('| 隊伍 | 勝率 |\n| --- | :---: |\n| 味全 | **.558** |'),
    '<div class="table-wrap"><table><thead><tr><th>隊伍</th><th>勝率</th></tr></thead>' +
    '<tbody><tr><td>味全</td><td><strong>.558</strong></td></tr></tbody></table></div>');
});

test('轉換｜分隔線', () => {
  assert.equal(md('甲\n\n---\n\n乙'), '<p>甲</p>\n<hr>\n<p>乙</p>');
});

test('轉換｜HTML 一律轉義成純文字', () => {
  assert.equal(md('<script>alert("x")</script> & 好'),
    '<p>&lt;script&gt;alert(&quot;x&quot;)&lt;/script&gt; &amp; 好</p>');
  assert.equal(md('[A&B](https://a.com/?x=1&y=2)'), '<p><a href="https://a.com/?x=1&amp;y=2">A&amp;B</a></p>');
});

test('不支援｜一級、四級標題', () => {
  mdErr('# 大標', /a\.md:1/);
  mdErr('段落\n\n#### 太深', /a\.md:3/);
});

test('不支援｜程式碼區塊、行內程式碼', () => {
  mdErr('```\ncode\n```', /a\.md:1/);
  mdErr('文字 `code` 文字', /a\.md:1/);
});

test('不支援｜縮排（含巢狀清單）', () => {
  mdErr('- 甲\n  - 乙', /a\.md:2/);
});

test('不支援｜段落中的圖片、外部圖片、上層路徑圖片', () => {
  mdErr('文字 ![a](images/x.png) 文字', /a\.md:1/);
  mdErr('![a](https://x.com/a.png)', /a\.md:1/);
  mdErr('![a](../secret.png)', /a\.md:1/);
});

test('不支援｜http 與 javascript 連結', () => {
  mdErr('[a](http://x.com)', /a\.md:1/);
  mdErr('[a](javascript:alert(1))', /a\.md:1/);
  mdErr('[a](//evil.com)', /a\.md:1/);
});

test('不支援｜表格欄數不一致', () => {
  mdErr('| a | b |\n| --- | --- |\n| 1 |', /a\.md:3/);
});

test('不支援｜錯誤行號加上 lineOffset', () => {
  assert.throws(() => markdownToHtml('文字\n# 大標', { file: 'b.md', lineOffset: 8 }), /b\.md:10/);
});

// ---------- 文章資訊（DoD 2） ----------

const FM = [
  '---',
  'title: 好球帶的距離',
  'date: 2026-12-10',
  'tags: ABS, 裁判',
  'summary: 一句話摘要',
  'slug: 2026-12-10-abs',
  '---',
  '',
  '## 前言',
].join('\n');

test('文章資訊｜解析出欄位、內文與內文起始行號', () => {
  const r = parseFrontMatter(FM, 'a.md');
  assert.equal(r.meta.title, '好球帶的距離');
  assert.equal(r.meta.slug, '2026-12-10-abs');
  assert.equal(r.body, '\n## 前言');
  assert.equal(r.lineOffset, 7);
});

test('文章資訊｜沒有開頭的 --- 區塊就失敗', () => {
  assert.throws(() => parseFrontMatter('## 前言', 'a.md'), /a\.md/);
});

test('文章資訊｜補預設值、標籤拆成陣列（逗號或頓號）', () => {
  const m = validateMeta({ title: 'T', date: '2026-12-10', tags: 'ABS、裁判, 數據', summary: 'S', slug: '2026-12-10-abs' }, 'a.md');
  assert.deepEqual(m, { title: 'T', date: '2026-12-10', author: 'Michael', tags: ['ABS', '裁判', '數據'], summary: 'S', slug: '2026-12-10-abs', draft: false, brief: null, explained: [] });
  assert.equal(validateMeta({ title: 'T', date: '2026-12-10', tags: 'a, b', summary: 'S', slug: '2026-12-10-x', draft: 'true' }, 'a.md').draft, true);
});

test('文章資訊｜缺必填欄位時指出檔名與欄位', () => {
  for (const k of ['title', 'date', 'summary', 'slug']) {
    const m = { title: 'T', date: '2026-12-10', tags: 'a, b', summary: 'S', slug: '2026-12-10-x' };
    delete m[k];
    assert.throws(() => validateMeta(m, 'a.md'), (e) => e.message.includes('a.md') && e.message.includes(k));
  }
});

test('文章資訊｜日期格式、代稱格式、標籤數量、未知欄位都會失敗', () => {
  const ok = { title: 'T', date: '2026-12-10', tags: 'a, b', summary: 'S', slug: '2026-12-10-x' };
  assert.throws(() => validateMeta({ ...ok, date: '2026/12/10' }, 'a.md'), /a\.md/);
  assert.throws(() => validateMeta({ ...ok, date: '2026-02-30' }, 'a.md'), /a\.md/);
  assert.throws(() => validateMeta({ ...ok, slug: '2026-12-11-x' }, 'a.md'), /a\.md/); // 代稱日期要等於文章日期
  assert.throws(() => validateMeta({ ...ok, slug: '2026-12-10-ABS' }, 'a.md'), /a\.md/); // 只能小寫英數與連字號
  assert.throws(() => validateMeta({ ...ok, tags: 'a' }, 'a.md'), /a\.md/);
  assert.throws(() => validateMeta({ ...ok, tags: 'a, b, c, d, e' }, 'a.md'), /a\.md/);
  assert.throws(() => validateMeta({ ...ok, tilte: 'x' }, 'a.md'), /a\.md/);
  assert.throws(() => validateMeta({ ...ok, draft: 'yes' }, 'a.md'), /a\.md/);
});

// ---------- 整個資料夾（DoD 2） ----------

function makeDir(files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'columns-'));
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text, 'utf8');
  }
  return dir;
}
const article = (slug, date, extra = '', body = '內文') =>
  `---\ntitle: ${slug}\ndate: ${date}\ntags: a, b\nsummary: S\nslug: ${slug}\n${extra}---\n\n${body}\n`;

test('資料夾｜依日期新到舊排序，略過草稿，附上 html', () => {
  const dir = makeDir({
    'x.md': article('2026-12-01-old', '2026-12-01'),
    'y.md': article('2026-12-10-new', '2026-12-10', '', '![圖](images/n-1.png)'),
    'z.md': article('2026-12-20-draft', '2026-12-20', 'draft: true\n'),
    'images/n-1.png': 'png',
    'README.txt': '不是原稿',
  });
  const list = loadColumns(dir);
  assert.deepEqual(list.map((c) => c.slug), ['2026-12-10-new', '2026-12-01-old']);
  assert.equal(list[0].html, '<figure><img src="images/n-1.png" alt="圖" loading="lazy"></figure>');
  assert.deepEqual(list[0].images, ['images/n-1.png']);
  assert.equal(list[0].file, 'y.md');
});

test('資料夾｜同一天兩篇時依代稱排序，結果固定', () => {
  const dir = makeDir({ 'b.md': article('2026-12-10-b', '2026-12-10'), 'a.md': article('2026-12-10-a', '2026-12-10') });
  assert.deepEqual(loadColumns(dir).map((c) => c.slug), ['2026-12-10-a', '2026-12-10-b']);
});

test('資料夾｜代稱重複時指出兩個檔名', () => {
  const dir = makeDir({ 'a.md': article('2026-12-10-x', '2026-12-10'), 'b.md': article('2026-12-10-x', '2026-12-10') });
  assert.throws(() => loadColumns(dir), (e) => e.message.includes('a.md') && e.message.includes('b.md'));
});

test('資料夾｜引用的圖片不存在時指出檔名與路徑', () => {
  const dir = makeDir({ 'a.md': article('2026-12-10-x', '2026-12-10', '', '![圖](images/none.png)') });
  assert.throws(() => loadColumns(dir), (e) => e.message.includes('a.md') && e.message.includes('images/none.png'));
});

test('資料夾｜草稿裡的錯誤也要擋（避免轉正時才爆）', () => {
  const dir = makeDir({ 'a.md': article('2026-12-10-x', '2026-12-10', 'draft: true\n', '# 大標') });
  assert.throws(() => loadColumns(dir), /a\.md:10/);
});

test('資料夾｜錯誤行號是原稿中的實際行號', () => {
  const dir = makeDir({ 'a.md': article('2026-12-10-x', '2026-12-10', '', '第一段\n\n# 大標') });
  assert.throws(() => loadColumns(dir), /a\.md:11/);
});

test('資料夾｜資料夾不存在或沒有原稿時回傳空陣列', () => {
  assert.deepEqual(loadColumns(path.join(os.tmpdir(), 'no-such-columns-dir-xyz')), []);
  assert.deepEqual(loadColumns(makeDir({})), []);
});

test('資料夾｜檔案開頭有 BOM、CRLF 換行也能讀', () => {
  const dir = makeDir({ 'a.md': '﻿' + article('2026-12-10-x', '2026-12-10').replace(/\n/g, '\r\n') });
  assert.equal(loadColumns(dir)[0].html, '<p>內文</p>');
});

// ---------- 輕度球迷改版第 4 項：三句話看懂、名詞白話 ----------
const META = (o) => Object.assign({ title: 'T', date: '2026-12-29', tags: 'a, b', summary: 'S', slug: '2026-12-29-x',
  question: '冠軍靠投還是靠打？', answer: '多半靠先發投手。', why: '下次看季後賽就知道先看誰。' }, o);

test('三句話｜12/29 起必填，之前的文章可以不填', () => {
  assert.equal(NEW_RULES_FROM, '2026-12-29');
  assert.deepEqual(validateMeta(META(), 'a.md').brief, { question: '冠軍靠投還是靠打？', answer: '多半靠先發投手。', why: '下次看季後賽就知道先看誰。' });
  assert.throws(() => validateMeta(META({ question: '', answer: '', why: '' }), 'a.md'), /a\.md.*question、answer、why/);
  const old = { date: '2026-12-28', slug: '2026-12-28-x' };
  assert.equal(validateMeta(META({ ...old, question: '', answer: '', why: '' }), 'a.md').brief, null);
  assert.throws(() => validateMeta(META({ ...old, why: '' }), 'a.md'), /why/, '只填一部分一律擋下');
});
test('三句話｜不可用英文縮寫；一般英文名字可以', () => {
  for (const bad of ['OPS+ 很高', '看 wRC+', 'BIP% 是什麼', '每場 K/9']) assert.throws(() => validateMeta(META({ answer: bad }), 'a.md'), /英文縮寫/, bad);
  assert.ok(validateMeta(META({ answer: '答案跟 Michael 猜的一樣。' }), 'a.md').brief);
});

const TERMS = { 'OPS+': '打擊綜合', OPS: '整體火力', 'K%': '三振率' };
test('名詞白話｜只在第一次出現的段落後補一次，OPS 與 OPS+ 分開算', () => {
  assert.deepEqual(addTermNotes(['<p>先看 OPS+ 與 OPS+</p>', '<p>再看 OPS+</p>', '<p>OPS 呢</p>'], TERMS), [
    '<p>先看 OPS+ 與 OPS+</p>', '<aside class="term-notes" aria-label="名詞說明"><p><b>OPS+</b>：打擊綜合</p></aside>',
    '<p>再看 OPS+</p>', '<p>OPS 呢</p>', '<aside class="term-notes" aria-label="名詞說明"><p><b>OPS</b>：整體火力</p></aside>']);
});
test('名詞白話｜標題裡的延到下一段後；替代文字、網址、更長的字不算；explained 不補', () => {
  const out = addTermNotes(['<h2>K% 怎麼看</h2>', '<p>內文</p>'], TERMS);
  assert.ok(out[1] === '<p>內文</p>' && out[2].includes('三振率'));
  assert.equal(addTermNotes(['<figure><img src="images/OPS.png" alt="OPS"></figure>', '<p>BOPS</p>'], TERMS).length, 2);
  assert.equal(addTermNotes(['<p>OPS+</p>'], TERMS, ['OPS+']).length, 1);
});

// ---------- 第 5 項：圖表直式版 ----------
const png = (w, h) => { const b = Buffer.alloc(24); b.write('\x89PNG', 0, 'latin1'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };
function site(date, files) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'col-m-'));
  fs.mkdirSync(path.join(dir, 'images'));
  for (const [n, b] of Object.entries(files)) fs.writeFileSync(path.join(dir, 'images', n), b);
  fs.writeFileSync(path.join(dir, 'a.md'), `---\ntitle: T\ndate: ${date}\ntags: a, b\nsummary: S\nslug: ${date}-x\nquestion: 問\nanswer: 答\nwhy: 因\n---\n\n看 OPS+\n\n![圖](images/a.png)\n`);
  return dir;
}
test('直式圖｜有 -m 檔時手機換直式、電腦仍是橫式', () => {
  const [col] = loadColumns(site('2026-12-29', { 'a.png': png(1600, 900), 'a-m.png': png(1080, 1600) }));
  assert.ok(col.html.includes('<figure><picture><source media="(max-width: 640px)" srcset="images/a-m.png"><img src="images/a.png" alt="圖" loading="lazy"></picture></figure>'));
  assert.deepEqual([col.images, col.portraits], [['images/a.png'], ['images/a-m.png']]);
  assert.ok(col.html.includes('class="term-notes"'));
});
test('直式圖｜直式檔不是直的就擋下；新文章缺直式版只提醒；舊文章不提醒也不補名詞', () => {
  assert.throws(() => loadColumns(site('2026-12-29', { 'a.png': png(1600, 900), 'a-m.png': png(1600, 900) })), /高大於寬/);
  const w = [];
  loadColumns(site('2026-12-29', { 'a.png': png(1600, 900) }), { warn: (m) => w.push(m) });
  assert.ok(w.length === 1 && w[0].includes('images/a-m.png'));
  const [old] = loadColumns(site('2026-12-28', { 'a.png': png(1600, 900) }), { warn: (m) => w.push(m) });
  assert.ok(w.length === 1 && !old.html.includes('term-notes') && !old.html.includes('<picture>'));
});
