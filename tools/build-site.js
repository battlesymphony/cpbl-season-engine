#!/usr/bin/env node
/*
 * 建置公開網站到 _site/（只放前端需要的白名單檔案，原始資料與金鑰一律不放）。
 *   node tools/build-site.js
 * 匯出 build(outDir, opts) 供測試使用。
 */
'use strict';
const fs = require('node:fs');
const path = require('node:path');
const { loadColumns } = require('./column.js');
const { renderArticle, renderIndex, renderFeed, columnsIndexJson, validatePast } = require('./column-pages.js');
const { validatePopular, articleCount, renderHome } = require('./home-page.js');
const { validateAbout, episodeCount, renderAbout } = require('./about-page.js');
const { validateGames, renderGames } = require('./games-page.js');

const ROOT = path.join(__dirname, '..');
const DEFAULT_OUT = path.join(ROOT, '_site');
const DEFAULT_COLUMNS = path.join(ROOT, 'columns');
const FORBIDDEN_RE = /\.csv$|\.env|\.md$|\.docx$/i;

const ROOT_INDEX_HTML = `<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta http-equiv="refresh" content="0; url=dashboard/index.html">
<title>VBG｜中職生態系</title>
</head>
<body>
<p>正在前往首頁…若未自動跳轉，請點擊<a href="dashboard/index.html">VBG 首頁</a>。</p>
</body>
</html>
`;

function build(outDir = DEFAULT_OUT, opts = {}) {
  const columnsDir = opts.columnsDir !== undefined ? opts.columnsDir : DEFAULT_COLUMNS;

  // 先讀再清：先完成原稿載入、設定讀取與頁面產生，任何一步失敗都不動 outDir
  const cols = loadColumns(columnsDir);
  const siteCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/site.json'), 'utf8'));
  const contentCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/content.json'), 'utf8'));
  const ctx = {
    siteUrl: siteCfg.url,
    facebook: siteCfg.facebook,
    columnsTitle: siteCfg.columnsTitle,
    columnsDescription: siteCfg.columnsDescription,
    platforms: contentCfg.podcast.platforms,
  };

  const gamesCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/games.json'), 'utf8'));
  const games = validateGames(gamesCfg);
  const gamesHtml = renderGames(games);
  const about = validateAbout(JSON.parse(fs.readFileSync(path.join(ROOT, 'config/about.json'), 'utf8')));

  const pastCfg = JSON.parse(fs.readFileSync(path.join(ROOT, 'config/past-columns.json'), 'utf8'));
  const past = validatePast(pastCfg);

  const articlePages = cols.map((col) => ({
    rel: 'dashboard/columns/' + col.slug + '.html',
    html: renderArticle(col, ctx),
  }));
  const columnIndexHtml = renderIndex(cols, ctx, past);
  const feedXml = renderFeed(cols, ctx);
  const columnsJsonText = JSON.stringify(columnsIndexJson(cols), null, 1);

  const popular = validatePopular(JSON.parse(fs.readFileSync(path.join(ROOT, 'config/popular.json'), 'utf8')));
  const listen = JSON.parse(fs.readFileSync(path.join(ROOT, 'dashboard/data/listen.json'), 'utf8'));
  const homeHtml = renderHome({
    siteUrl: ctx.siteUrl, cols, past, popular, platforms: ctx.platforms,
    episodes: (listen.podcast && listen.podcast.episodes) || [], now: opts.now !== undefined ? opts.now : Date.now(),
  });

  const aboutHtml = renderAbout(about, {
    ...ctx, episodes: episodeCount(listen.podcast && listen.podcast.episodes), articles: articleCount(cols, past),
  });

  const imageSet = new Set();
  for (const col of cols) {
    for (const src of col.images.concat(col.portraits)) {
      imageSet.add(src);
    }
  }

  fs.rmSync(outDir, { recursive: true, force: true });
  fs.mkdirSync(outDir, { recursive: true });

  let count = 0;

  function copyFile(src, dest) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.copyFileSync(src, dest);
    count += 1;
  }

  function writeFile(dest, content) {
    fs.mkdirSync(path.dirname(dest), { recursive: true });
    fs.writeFileSync(dest, content, 'utf8');
    count += 1;
  }

  // 1. 複製 dashboard/ 整個資料夾，但排除 config.js、config.public.js 與不應公開的檔名
  const dashSrc = path.join(ROOT, 'dashboard');
  const dashDest = path.join(outDir, 'dashboard');
  function copyDashboard(dir) {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, entry.name);
      const rel = path.relative(dashSrc, full).split(path.sep).join('/');
      if (entry.isDirectory()) {
        copyDashboard(full);
      } else if (entry.isFile()) {
        if (rel === 'data/config.js' || rel === 'data/config.public.js') continue;
        if (FORBIDDEN_RE.test(rel)) continue;
        copyFile(full, path.join(dashDest, rel));
      }
    }
  }
  copyDashboard(dashSrc);

  // 用公開版設定取代 dashboard/data/config.js
  copyFile(
    path.join(ROOT, 'dashboard/data/config.public.js'),
    path.join(outDir, 'dashboard/data/config.js')
  );

  // 2. 其他白名單程式檔
  for (const rel of ['content/cheer.js', 'engine/engine.js', 'engine/backtest.js']) {
    copyFile(path.join(ROOT, rel), path.join(outDir, rel));
  }

  // 3. GitHub Pages 根目錄檔：停用 Jekyll 與首頁導向
  writeFile(path.join(outDir, '.nojekyll'), '');
  writeFile(path.join(outDir, 'index.html'), ROOT_INDEX_HTML);

  // 4. 專欄：文章頁、列表、引用的圖片、最新清單與 RSS
  for (const page of articlePages) {
    writeFile(path.join(outDir, page.rel), page.html);
  }
  writeFile(path.join(outDir, 'dashboard/columns/index.html'), columnIndexHtml);
  for (const src of imageSet) {
    copyFile(path.join(columnsDir, src), path.join(outDir, 'dashboard/columns', src));
  }
  writeFile(path.join(outDir, 'dashboard/data/columns.json'), columnsJsonText);
  writeFile(path.join(outDir, 'feed.xml'), feedXml);

  // 5. 首頁與遊戲專區
  writeFile(path.join(outDir, 'dashboard/index.html'), homeHtml);
  writeFile(path.join(outDir, 'dashboard/games.html'), gamesHtml);
  writeFile(path.join(outDir, 'dashboard/about.html'), aboutHtml);

  return count;
}

module.exports = { build };

if (require.main === module) {
  const count = build(DEFAULT_OUT);
  console.log('已建置 ' + path.relative(ROOT, DEFAULT_OUT) + '/（共 ' + count + ' 個檔案）');
}
