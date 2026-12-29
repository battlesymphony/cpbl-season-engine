'use strict';
// 內容頁規格書 DoD 5：部署到 GitHub Pages 的網站只放前端需要的檔案；原始逐場資料（data/）與金鑰一律不上網站。
const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { build } = require('../tools/build-site.js');

const ROOT = path.join(__dirname, '..');
function listFiles(dir, base = dir) {
  return fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const p = path.join(dir, e.name);
    return e.isDirectory() ? listFiles(p, base) : [path.relative(base, p).split(path.sep).join('/')];
  }).sort();
}
function tmp(prefix) { return fs.mkdtempSync(path.join(os.tmpdir(), prefix)); }
// 預設用空的原稿資料夾，測試結果不受 repo 裡實際文章影響
function freshBuild(columnsDir = tmp('columns-empty-')) {
  const out = tmp('site-');
  build(out, { columnsDir });
  return { out, files: listFiles(out) };
}
function writeTree(dir, files) {
  for (const [rel, text] of Object.entries(files)) {
    fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true });
    fs.writeFileSync(path.join(dir, rel), text, 'utf8');
  }
  return dir;
}
const article = (slug, date, extra = '', body = '內文') =>
  `---
title: ${slug}
date: ${date}
tags: a, b
summary: S
slug: ${slug}
${extra}---

${body}
`;

test('網站｜三頁與共用檔、頁面需要的程式都在', () => {
  const { files } = freshBuild();
  for (const f of ['index.html', '.nojekyll', 'dashboard/index.html', 'dashboard/playoff.html', 'dashboard/shared/home.css', 'dashboard/cheer.html', 'dashboard/listen.html',
    'dashboard/shared/vbg.css', 'dashboard/shared/site.js', 'dashboard/data/cheer.json', 'dashboard/data/listen.json',
    'dashboard/data/config.js', 'dashboard/data/demo.js', 'dashboard/data/playoff.json', 'dashboard/projection.html', 'dashboard/data/projection.json', 'content/cheer.js', 'engine/engine.js', 'engine/backtest.js',
    'dashboard/shared/column.css', 'dashboard/columns/index.html', 'dashboard/data/columns.json', 'feed.xml']) {
    assert.ok(files.includes(f), '缺少 ' + f);
  }
});
test('網站｜只放白名單內的資料夾：不含原始資料、測試、工具、報告、設定與說明文件', () => {
  const { files } = freshBuild();
  const tops = [...new Set(files.map((f) => f.split('/')[0]))].sort();
  assert.deepEqual(tops, ['.nojekyll', 'content', 'dashboard', 'engine', 'feed.xml', 'index.html']);
  assert.deepEqual(files.filter((f) => f.startsWith('content/')), ['content/cheer.js']);
  assert.ok(!files.some((f) => /\.csv$|\.env|\.md$|\.docx$/.test(f)), '不該有 csv、.env、md、docx');
});
test('網站｜第一頁設定換成公開版：不指向任何 CSV，改讀計算結果檔', () => {
  const { out } = freshBuild();
  const cfg = fs.readFileSync(path.join(out, 'dashboard/data/config.js'), 'utf8');
  assert.ok(!/\.csv/.test(cfg), '公開版設定不能出現 CSV 路徑');
  const sandbox = { window: {} };
  new Function('window', cfg)(sandbox.window);
  assert.equal(sandbox.window.CPBL_CONFIG.resultJson, 'data/playoff.json');
  assert.ok(fs.existsSync(path.join(out, 'dashboard/data/playoff.json')), '網站要有第一頁的計算結果檔');
  // 本機版設定不受影響
  assert.match(fs.readFileSync(path.join(ROOT, 'dashboard/data/config.js'), 'utf8'), /\.csv/);
});
test('網站｜根目錄首頁導向儀表板第一頁', () => {
  const { out } = freshBuild();
  const html = fs.readFileSync(path.join(out, 'index.html'), 'utf8');
  assert.match(html, /http-equiv="refresh"[^>]*url=dashboard\/index\.html/i);
  assert.match(html, /href="dashboard\/index\.html"/);
});
test('網站｜重複建置會先清空輸出資料夾，不殘留舊檔', () => {
  const { out } = freshBuild();
  fs.writeFileSync(path.join(out, 'stale.txt'), 'x');
  build(out, { columnsDir: tmp('columns-empty-') });
  assert.ok(!fs.existsSync(path.join(out, 'stale.txt')));
});

// ---------- 切片 9：專欄（專欄規格書 DoD 3、4） ----------

test('專欄｜2 篇文章加 1 篇草稿：產出 2 個文章頁、列表、RSS、清單；草稿與沒用到的圖片不上網站', () => {
  const dir = writeTree(tmp('columns-'), {
    'new.md': article('2026-12-10-new', '2026-12-10', '', '![圖](images/new-1.png)\n*圖說*'),
    'old.md': article('2026-12-01-old', '2026-12-01'),
    'draft.md': article('2026-12-20-draft', '2026-12-20', 'draft: true\n', '![圖](images/draft-1.png)'),
    'images/new-1.png': 'png1',
    'images/draft-1.png': 'png2',
    'images/unused.png': 'png3',
  });
  const { out, files } = freshBuild(dir);
  const cols = files.filter((f) => f.startsWith('dashboard/columns/'));
  assert.deepEqual(cols, ['dashboard/columns/2026-12-01-old.html', 'dashboard/columns/2026-12-10-new.html',
    'dashboard/columns/images/new-1.png', 'dashboard/columns/index.html']);
  assert.equal(fs.readFileSync(path.join(out, 'dashboard/columns/images/new-1.png'), 'utf8'), 'png1');
  assert.ok(!files.some((f) => /\.md$/.test(f)), '不該有任何 .md');
  assert.ok(!files.some((f) => f.includes('draft')), '草稿與它的圖片不上網站');

  const page = fs.readFileSync(path.join(out, 'dashboard/columns/2026-12-10-new.html'), 'utf8');
  assert.ok(page.includes('<figcaption>圖說</figcaption>'));

  const index = fs.readFileSync(path.join(out, 'dashboard/columns/index.html'), 'utf8');
  assert.ok(index.indexOf('2026-12-10-new.html') < index.indexOf('2026-12-01-old.html'), '列表新到舊');

  const feed = fs.readFileSync(path.join(out, 'feed.xml'), 'utf8');
  assert.equal((feed.match(/<item>/g) || []).length, 2);
  assert.ok(feed.includes('<link>https://battlesymphony.github.io/cpbl-season-engine/dashboard/columns/2026-12-10-new.html</link>'),
    '網站根網址取自 config/site.json');

  const json = JSON.parse(fs.readFileSync(path.join(out, 'dashboard/data/columns.json'), 'utf8'));
  assert.deepEqual(json.columns.map((c) => c.url), ['columns/2026-12-10-new.html', 'columns/2026-12-01-old.html']);
});

test('專欄｜文末區塊用 config/content.json 的 Podcast 平台與 config/site.json 的 FB 粉專', () => {
  const dir = writeTree(tmp('columns-'), { 'a.md': article('2026-12-10-a', '2026-12-10') });
  const { out } = freshBuild(dir);
  const page = fs.readFileSync(path.join(out, 'dashboard/columns/2026-12-10-a.html'), 'utf8');
  const content = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/content.json'), 'utf8'));
  const site = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/site.json'), 'utf8'));
  for (const url of Object.values(content.podcast.platforms)) assert.ok(page.includes(url), '缺少平台 ' + url);
  assert.ok(page.includes(site.facebook));
});

test('專欄｜沒有任何文章時：列表顯示「第一篇即將上線」，RSS 沒有項目，清單是空的', () => {
  const { out } = freshBuild();
  assert.ok(fs.readFileSync(path.join(out, 'dashboard/columns/index.html'), 'utf8').includes('第一篇即將上線'));
  assert.equal((fs.readFileSync(path.join(out, 'feed.xml'), 'utf8').match(/<item>/g) || []).length, 0);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(out, 'dashboard/data/columns.json'), 'utf8')).columns, []);
});

test('專欄｜原稿有錯時建置失敗，而且不動到上一版的輸出（網站維持上一版）', () => {
  const { out } = freshBuild();
  fs.writeFileSync(path.join(out, 'keep.txt'), '上一版');
  const bad = writeTree(tmp('columns-'), { 'bad.md': article('2026-12-10-bad', '2026-12-10', '', '# 一級標題') });
  assert.throws(() => build(out, { columnsDir: bad }), /bad\.md:9/);
  assert.equal(fs.readFileSync(path.join(out, 'keep.txt'), 'utf8'), '上一版');
});

// ---------- 切片 10：遊戲專區、過往文章索引（專欄規格書 W05、W15～W17、DoD 7） ----------

test('遊戲專區｜產出 dashboard/games.html，卡片取自 config/games.json', () => {
  const { out, files } = freshBuild();
  assert.ok(files.includes('dashboard/games.html'));
  const html = fs.readFileSync(path.join(out, 'dashboard/games.html'), 'utf8');
  const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/games.json'), 'utf8'));
  assert.equal((html.match(/<article class="game-card">/g) || []).length, cfg.games.length);
  assert.ok(html.includes('href="https://battlesymphony.github.io/zong-a-play/">開始玩</a>'), '總A你來當可以玩');
  assert.ok(html.includes('href="https://battlesymphony.github.io/hs-baseball-play/">開始玩</a>'), '高中球隊養成可以玩');
});

test('過往文章｜專欄列表下半部列出 config/past-columns.json 的全部舊文', () => {
  const { out } = freshBuild();
  const html = fs.readFileSync(path.join(out, 'dashboard/columns/index.html'), 'utf8');
  const past = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/past-columns.json'), 'utf8')).columns;
  assert.ok(html.includes('共 ' + past.length + ' 篇'));
  for (const row of past.filter((r) => r.url)) assert.ok(html.includes('href="' + row.url + '"'), '缺少 ' + row.title);
});

test('隱私｜網站任何檔案都不能出現 Google 文件連結（草稿是私人檔案）', () => {
  const { out, files } = freshBuild();
  for (const f of files) {
    if (!/\.(html|js|json|xml|css)$/.test(f)) continue;
    assert.ok(!fs.readFileSync(path.join(out, f), 'utf8').includes('docs.google.com'), f + ' 出現 Google 文件連結');
  }
});

test('快取｜三個既有頁面都載入新版共用檔（vbg.css 與 site.js 版本一致）', () => {
  const { out } = freshBuild();
  for (const f of ['dashboard/playoff.html', 'dashboard/cheer.html', 'dashboard/listen.html']) {
    const html = fs.readFileSync(path.join(out, f), 'utf8');
    assert.ok(html.includes('shared/vbg.css?v=6'), f + ' 的 vbg.css 版本');
    assert.ok(html.includes('shared/site.js?v=10'), f + ' 的 site.js 版本');
  }
});

test('季後賽頁｜沒有 Brier 回測區塊、有晉級季後賽／直接台灣大賽切換鈕、每場模擬 10,000 次', () => {
  const { out } = freshBuild();
  const html = fs.readFileSync(path.join(out, 'dashboard/playoff.html'), 'utf8');
  assert.ok(!/Brier|基準線|bs-engine/.test(html), '回測區塊已移除');
  assert.ok(html.includes('data-m="playoff"') && html.includes('data-m="direct"'));
  assert.ok(html.includes('class="vbg-loader"'));
  const playoff = JSON.parse(fs.readFileSync(path.join(out, 'dashboard/data/playoff.json'), 'utf8'));
  assert.equal(playoff.opts.nSims, 10000);
});

test('Podcast 頁｜專欄區移到專欄分頁，收聽平台以 Apple Podcasts、Spotify 標誌為主', () => {
  const { out } = freshBuild();
  const html = fs.readFileSync(path.join(out, 'dashboard/listen.html'), 'utf8');
  assert.ok(!html.includes('id="column-list"'));
  assert.ok(html.includes("logo: 'shared/logos/apple-podcasts.png'") && html.includes("logo: 'shared/logos/spotify.ico'"));
  for (const f of ['apple-podcasts.png', 'spotify.ico', 'sportsv.svg', 'rebas.png']) {
    assert.ok(fs.existsSync(path.join(out, 'dashboard/shared/logos', f)), f + ' 有一起部署');
  }
});

test('瀏覽統計｜每一頁都載入 site.js（計數程式由它加上），也都有頁尾說明的位置', () => {
  const dir = writeTree(tmp('columns-'), { 'a.md': article('2026-12-10-a', '2026-12-10') });
  const { out, files } = freshBuild(dir);
  const pages = files.filter((f) => f.startsWith('dashboard/') && f.endsWith('.html'));
  assert.ok(pages.length >= 8);
  for (const f of pages) {
    const html = fs.readFileSync(path.join(out, f), 'utf8');
    assert.ok(html.includes('shared/site.js?v=10') && html.includes('id="sitefooter"'), f);
  }
});
