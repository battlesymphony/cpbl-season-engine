'use strict';

const fs = require('fs');
const path = require('path');

const ALLOWED_META_KEYS = new Set([
  'title',
  'date',
  'author',
  'tags',
  'summary',
  'slug',
  'draft',
]);

const REQUIRED_META_KEYS = ['title', 'date', 'summary', 'slug', 'tags'];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const SLUG_RE = /^\d{4}-\d{2}-\d{2}-[a-z0-9]+(-[a-z0-9]+)*$/;
const IMAGE_LINE_RE = /^!\[([^\]]*)\]\(([^)]*)\)$/;
const CAPTION_LINE_RE = /^\*([^*]+)\*$/;
const ORDERED_LIST_RE = /^\d+\. /;
const LINK_RE = /\[([^\]]+)\]\(([^)]+)\)/g;
const BOLD_RE = /\*\*(?!\*)((?:[^*]|\*(?!\*))+?)\*\*/g;
const ITALIC_RE = /\*([^*]+?)\*/g;

function normalizeNewlines(text) {
  return text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
}

function escapeHtml(text) {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function isValidDate(dateStr) {
  if (!DATE_RE.test(dateStr)) return false;
  const year = Number(dateStr.slice(0, 4));
  const month = Number(dateStr.slice(5, 7));
  const day = Number(dateStr.slice(8, 10));
  if (month < 1 || month > 12 || day < 1 || day > 31) return false;
  const d = new Date(Date.UTC(year, month - 1, day));
  return (
    d.getUTCFullYear() === year &&
    d.getUTCMonth() === month - 1 &&
    d.getUTCDate() === day
  );
}

function isValidImageSrc(src) {
  if (!src) return false;
  if (src.includes(':')) return false;
  if (src.startsWith('/') || src.startsWith('\\')) return false;
  if (src.split(/[/\\]/).includes('..')) return false;
  return true;
}

function isValidLinkUrl(url) {
  if (!url) return false;
  if (url.startsWith('https://')) return url.length > 'https://'.length;
  if (url.includes(':')) return false;
  // 不寫協定的 //網域 會連到外站，不算站內相對路徑
  if (url.startsWith('//') || url.startsWith('\\')) return false;
  return true;
}

function parseFrontMatter(text, file) {
  const clean = normalizeNewlines(text);
  const lines = clean.split('\n');

  if (lines[0] !== '---') {
    throw new Error(`${file}:1 缺少文章資訊開頭 ---`);
  }

  let endIndex = -1;
  for (let i = 1; i < lines.length; i++) {
    if (lines[i] === '---') {
      endIndex = i;
      break;
    }
  }

  if (endIndex === -1) {
    throw new Error(`${file} 找不到文章資訊結尾 ---`);
  }

  const meta = {};
  for (let i = 1; i < endIndex; i++) {
    const line = lines[i];
    if (line.trim() === '') continue;
    const colon = line.indexOf(':');
    if (colon === -1) {
      throw new Error(`${file}:${i + 1} 文章資訊格式錯誤，缺少冒號`);
    }
    const key = line.slice(0, colon).trim();
    const value = line.slice(colon + 1).trim();
    if (!key) {
      throw new Error(`${file}:${i + 1} 文章資訊欄位名稱不可為空`);
    }
    meta[key] = value;
  }

  const body = lines.slice(endIndex + 1).join('\n');
  const lineOffset = endIndex + 1;

  return { meta, body, lineOffset };
}

function validateMeta(meta, file) {
  if (!meta || typeof meta !== 'object') {
    throw new Error(`${file} 文章資訊格式錯誤`);
  }

  for (const key of Object.keys(meta)) {
    if (!ALLOWED_META_KEYS.has(key)) {
      throw new Error(`${file} 出現未知欄位 ${key}`);
    }
  }

  for (const key of REQUIRED_META_KEYS) {
    if (meta[key] === undefined || meta[key] === null || String(meta[key]).trim() === '') {
      throw new Error(`${file} 缺少必填欄位 ${key}`);
    }
  }

  const title = String(meta.title).trim();
  const date = String(meta.date).trim();
  const summary = String(meta.summary).trim();
  const slug = String(meta.slug).trim();

  if (!isValidDate(date)) {
    throw new Error(`${file} 欄位 date 格式錯誤或不是有效日期：${date}`);
  }

  const author =
    meta.author !== undefined && meta.author !== null && String(meta.author).trim() !== ''
      ? String(meta.author).trim()
      : 'Michael';

  const tags = String(meta.tags)
    .split(/[,，、]/)
    .map((t) => t.trim())
    .filter(Boolean);

  if (tags.length < 2 || tags.length > 4) {
    throw new Error(`${file} 欄位 tags 必須為 2～4 個標籤（目前 ${tags.length} 個）`);
  }

  if (!SLUG_RE.test(slug)) {
    throw new Error(`${file} 欄位 slug 格式錯誤：${slug}`);
  }

  if (slug.slice(0, 10) !== date) {
    throw new Error(`${file} 欄位 slug 前綴日期必須與 date 一致（${date}）`);
  }

  let draft = false;
  if (meta.draft !== undefined && meta.draft !== '') {
    if (meta.draft === 'true') {
      draft = true;
    } else if (meta.draft === 'false') {
      draft = false;
    } else {
      throw new Error(`${file} 欄位 draft 只接受 true 或 false`);
    }
  }

  return { title, date, author, tags, summary, slug, draft };
}

function renderInline(text, file, lineNo) {
  const escaped = escapeHtml(text);

  if (escaped.includes('`')) {
    throw new Error(`${file}:${lineNo} 不支援行內程式碼`);
  }

  if (escaped.includes('![')) {
    throw new Error(`${file}:${lineNo} 圖片必須單獨一行`);
  }

  const urls = [];
  let out = escaped.replace(LINK_RE, (_, label, rawUrl) => {
    const url = rawUrl.trim();
    if (!isValidLinkUrl(url)) {
      throw new Error(`${file}:${lineNo} 不支援的連結網址：${url}`);
    }
    const idx = urls.length;
    urls.push(url);
    return `<a href="${idx}">${label}</a>`;
  });

  out = out.replace(BOLD_RE, '<strong>$1</strong>');
  out = out.replace(ITALIC_RE, '<em>$1</em>');

  if (urls.length > 0) {
    out = out.replace(/<a href="(\d+)">/g, (_, idx) => `<a href="${urls[Number(idx)]}">`);
  }

  return out;
}

function parseTableRow(line) {
  let s = line.trim();
  if (s.startsWith('|')) s = s.slice(1);
  if (s.endsWith('|')) s = s.slice(0, -1);
  return s.split('|').map((cell) => cell.trim());
}

function isSeparatorCell(cell) {
  return cell.length > 0 && /^[-:]+$/.test(cell) && cell.includes('-');
}

function isSpecialBlockStart(line) {
  if (line.trim() === '') return true;
  if (/^[ \t]/.test(line)) return true;
  if (line.startsWith('```')) return true;
  if (line.startsWith('#')) return true;
  if (line === '---') return true;
  if (IMAGE_LINE_RE.test(line)) return true;
  if (line.startsWith('|')) return true;
  if (line.startsWith('- ')) return true;
  if (ORDERED_LIST_RE.test(line)) return true;
  if (line.startsWith('>')) return true;
  return false;
}

function markdownToHtml(src, { file = '<input>', lineOffset = 0 } = {}) {
  const clean = normalizeNewlines(src);
  const lines = clean.split('\n');
  const blocks = [];
  const images = [];
  const lineNo = (idx) => idx + 1 + lineOffset;

  let i = 0;
  while (i < lines.length) {
    const line = lines[i];

    if (line.trim() === '') {
      i++;
      continue;
    }

    if (/^[ \t]/.test(line)) {
      throw new Error(`${file}:${lineNo(i)} 不支援縮排與巢狀清單`);
    }

    if (line.startsWith('```')) {
      throw new Error(`${file}:${lineNo(i)} 不支援程式碼區塊`);
    }

    if (line.startsWith('#')) {
      if (line.startsWith('## ')) {
        const headingText = line.slice(3).trim();
        if (!headingText) {
          throw new Error(`${file}:${lineNo(i)} 標題內容不可為空`);
        }
        blocks.push(`<h2>${renderInline(headingText, file, lineNo(i))}</h2>`);
        i++;
        continue;
      }
      if (line.startsWith('### ')) {
        const headingText = line.slice(4).trim();
        if (!headingText) {
          throw new Error(`${file}:${lineNo(i)} 標題內容不可為空`);
        }
        blocks.push(`<h3>${renderInline(headingText, file, lineNo(i))}</h3>`);
        i++;
        continue;
      }
      if (line === '#' || line.startsWith('# ')) {
        throw new Error(`${file}:${lineNo(i)} 不支援一級標題，請用 ## 或 ###`);
      }
      throw new Error(`${file}:${lineNo(i)} 不支援的標題格式，只支援 ## 或 ###`);
    }

    if (line === '---') {
      blocks.push('<hr>');
      i++;
      continue;
    }

    const imgMatch = line.match(IMAGE_LINE_RE);
    if (imgMatch) {
      const alt = imgMatch[1];
      const imgSrc = imgMatch[2].trim();
      if (!isValidImageSrc(imgSrc)) {
        throw new Error(`${file}:${lineNo(i)} 圖片路徑只接受站內相對路徑：${imgSrc}`);
      }
      images.push(imgSrc);
      const imgTag = `<img src="${escapeHtml(imgSrc)}" alt="${escapeHtml(alt)}" loading="lazy">`;

      if (i + 1 < lines.length) {
        const capMatch = lines[i + 1].match(CAPTION_LINE_RE);
        if (capMatch) {
          const capHtml = renderInline(capMatch[1], file, lineNo(i + 1));
          blocks.push(`<figure>${imgTag}<figcaption>${capHtml}</figcaption></figure>`);
          i += 2;
          continue;
        }
      }

      blocks.push(`<figure>${imgTag}</figure>`);
      i++;
      continue;
    }

    if (line.startsWith('|')) {
      const startIdx = i;
      const tableLines = [];
      while (i < lines.length && lines[i].startsWith('|')) {
        tableLines.push(lines[i]);
        i++;
      }

      if (tableLines.length < 2) {
        throw new Error(`${file}:${lineNo(startIdx)} 表格缺少分隔列`);
      }

      const headerCells = parseTableRow(tableLines[0]);
      const sepCells = parseTableRow(tableLines[1]);

      if (sepCells.length !== headerCells.length) {
        throw new Error(`${file}:${lineNo(startIdx + 1)} 表格欄數與表頭不符`);
      }
      if (!sepCells.every(isSeparatorCell)) {
        throw new Error(`${file}:${lineNo(startIdx + 1)} 表格第 2 行必須是分隔列`);
      }

      const headerHtml = headerCells
        .map((cell) => `<th>${renderInline(cell, file, lineNo(startIdx))}</th>`)
        .join('');

      const bodyRowsHtml = [];
      for (let r = 2; r < tableLines.length; r++) {
        const rowCells = parseTableRow(tableLines[r]);
        if (rowCells.length !== headerCells.length) {
          throw new Error(`${file}:${lineNo(startIdx + r)} 表格欄數與表頭不符`);
        }
        const cellsHtml = rowCells
          .map((cell) => `<td>${renderInline(cell, file, lineNo(startIdx + r))}</td>`)
          .join('');
        bodyRowsHtml.push(`<tr>${cellsHtml}</tr>`);
      }

      blocks.push(
        `<div class="table-wrap"><table><thead><tr>${headerHtml}</tr></thead><tbody>${bodyRowsHtml.join('')}</tbody></table></div>`
      );
      continue;
    }

    if (line.startsWith('- ')) {
      const items = [];
      while (i < lines.length && lines[i].startsWith('- ')) {
        items.push(`<li>${renderInline(lines[i].slice(2), file, lineNo(i))}</li>`);
        i++;
      }
      blocks.push(`<ul>${items.join('')}</ul>`);
      continue;
    }

    if (ORDERED_LIST_RE.test(line)) {
      const items = [];
      while (i < lines.length && ORDERED_LIST_RE.test(lines[i])) {
        items.push(`<li>${renderInline(lines[i].replace(ORDERED_LIST_RE, ''), file, lineNo(i))}</li>`);
        i++;
      }
      blocks.push(`<ol>${items.join('')}</ol>`);
      continue;
    }

    if (line.startsWith('>')) {
      const quoteLines = [];
      while (i < lines.length && lines[i].startsWith('>')) {
        const content = lines[i].replace(/^> ?/, '');
        quoteLines.push(renderInline(content, file, lineNo(i)));
        i++;
      }
      blocks.push(`<blockquote><p>${quoteLines.join('<br>')}</p></blockquote>`);
      continue;
    }

    const paraLines = [];
    while (i < lines.length && !isSpecialBlockStart(lines[i])) {
      paraLines.push(renderInline(lines[i], file, lineNo(i)));
      i++;
    }
    blocks.push(`<p>${paraLines.join('<br>')}</p>`);
  }

  return { html: blocks.join('\n'), images };
}

function loadColumns(dir) {
  if (!fs.existsSync(dir)) {
    return [];
  }

  const files = fs
    .readdirSync(dir, { withFileTypes: true })
    .filter((entry) => entry.isFile() && entry.name.endsWith('.md'))
    .map((entry) => entry.name)
    .sort((a, b) => (a < b ? -1 : a > b ? 1 : 0));

  const slugToFile = new Map();
  const columns = [];

  for (const file of files) {
    const raw = fs.readFileSync(path.join(dir, file), 'utf8');
    const { meta: rawMeta, body, lineOffset } = parseFrontMatter(raw, file);
    const meta = validateMeta(rawMeta, file);

    if (slugToFile.has(meta.slug)) {
      const prevFile = slugToFile.get(meta.slug);
      throw new Error(`${file} 代稱 ${meta.slug} 與 ${prevFile} 重複`);
    }
    slugToFile.set(meta.slug, file);

    const { html, images } = markdownToHtml(body, { file, lineOffset });

    for (const src of images) {
      const imgPath = path.join(dir, src);
      if (!fs.existsSync(imgPath) || !fs.statSync(imgPath).isFile()) {
        throw new Error(`${file} 引用的圖片不存在：${src}`);
      }
    }

    if (meta.draft) {
      continue;
    }

    columns.push({ ...meta, html, images, file });
  }

  columns.sort((a, b) => {
    if (a.date !== b.date) return a.date > b.date ? -1 : 1;
    return a.slug < b.slug ? -1 : a.slug > b.slug ? 1 : 0;
  });

  return columns;
}

module.exports = { parseFrontMatter, validateMeta, markdownToHtml, loadColumns };
