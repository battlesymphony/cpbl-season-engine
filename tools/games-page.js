'use strict';

const VALID_STATUS = new Set(['可以玩', '製作中']);
const LEAD_TEXT = 'VBG 的中職小遊戲：可以直接玩的放在前面，還在做的先讓你知道。';

function escHtml(value) {
  return String(value ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function trimOpt(value) {
  return value === undefined || value === null ? '' : String(value).trim();
}

function validateGames(cfg) {
  if (!cfg || typeof cfg !== 'object' || !Array.isArray(cfg.games) || cfg.games.length === 0) {
    throw new Error('games 必須是非空陣列');
  }
  return cfg.games.map((row, idx) => {
    if (!row || typeof row !== 'object') {
      throw new Error(`第 ${idx + 1} 款遊戲格式錯誤`);
    }
    const title = trimOpt(row.title);
    const label = title || `第 ${idx + 1} 款`;
    if (!title) {
      throw new Error(`${label}缺少標題（title）`);
    }
    const summary = trimOpt(row.summary);
    if (!summary) {
      throw new Error(`遊戲「${label}」缺少介紹（summary）`);
    }
    const playTime = trimOpt(row.playTime);
    const status = trimOpt(row.status);
    if (!VALID_STATUS.has(status)) {
      throw new Error(`遊戲「${label}」的狀態（status）只能是「可以玩」或「製作中」`);
    }
    const url = trimOpt(row.url);
    if (status === '可以玩') {
      if (!url.startsWith('https://') || url.length <= 'https://'.length) {
        throw new Error(`遊戲「${label}」狀態為「可以玩」，url 必須以 https:// 開頭`);
      }
    } else if (url !== '') {
      throw new Error(`遊戲「${label}」狀態為「製作中」，url 必須是空字串`);
    }
    return { title, summary, playTime, status, url };
  });
}

function renderCard(game) {
  const lines = [
    '<article class="game-card">',
    `<h2>${escHtml(game.title)}</h2>`,
    `<p>${escHtml(game.summary)}</p>`,
  ];
  if (game.playTime) {
    lines.push(`<p class="caption">遊玩時間：${escHtml(game.playTime)}</p>`);
  }
  if (game.status === '可以玩') {
    lines.push(`<a class="btn primary" href="${escHtml(game.url)}">開始玩</a>`);
  } else {
    lines.push('<span class="game-status">製作中</span>');
  }
  lines.push('</article>');
  return lines.join('\n');
}

function renderGames(games) {
  const cards = games.map(renderCard).join('\n');
  const lead = escHtml(LEAD_TEXT);
  return [
    '<!doctype html>',
    '<html lang="zh-Hant">',
    '<head>',
    '<meta charset="utf-8">',
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    '<title>遊戲｜VBG 中職生態系</title>',
    `<meta name="description" content="${lead}">`,
    '<link rel="stylesheet" href="shared/vbg.css?v=6">',
    '<link rel="stylesheet" href="shared/column.css?v=3">',
    '</head>',
    '<body>',
    '<nav id="sitenav"></nav>',
    '<main class="games">',
    '<header class="page">',
    '<h1>遊戲</h1>',
    `<p class="lead">${lead}</p>`,
    '</header>',
    '<div class="game-grid">',
    cards,
    '</div>',
    '</main>',
    '<footer class="site" id="sitefooter"></footer>',
    '<script src="shared/site.js?v=10"></script>',
    '</body>',
    '</html>',
    '',
  ].join('\n');
}

module.exports = { validateGames, renderGames };
