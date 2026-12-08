# 交接：切片 9 專欄建置：文章頁、專欄列表、RSS、分享預覽（給 Antigravity）

2026-12-08 · 交接方：Claude Code · 做完後交回 Claude Code 驗收

**不要執行任何終端機指令**（包含 npm、node、git）。測試、建置、推送都由 Claude Code 做。只能新增或修改下表的檔案：

| 工作 | 檔案 | 可以做什麼 |
| --- | --- | --- |
| A. 產生頁面的純函數 | `tools/column-pages.js` | 新增 |
| B. 建置接上專欄 | `tools/build-site.js` | 改 |
| C. 文章版面樣式 | `dashboard/shared/column.css` | 新增 |

規格來源（只讀專案內的檔案，不要讀專案外的路徑）：`專欄規格書.md`（W06、W10、W12、W13、失效條件、DoD 3、4）與 `GLOSSARY.md`。切片 8 的 `tools/column.js` 已完成，直接用它的 `loadColumns`，**不要改它**。

已寫好的測試：`tests/column-pages.test.js`（新）與 `tests/build-site.test.js`（改，新增 4 個並調整 2 個）。目前失敗，請讓它們全部通過，既有測試不能壞。**測試是最終依據**，說明與測試不一致時以測試為準，並在交付時指出。

只用 Node 內建模組，CommonJS，`'use strict'`，不加任何套件。

本切片**不改** `dashboard/shared/site.js`、導覽列與任何既有頁面；導覽列的「專欄」分頁、頁面裡 `data-base` 的處理、連結頁讀 `columns.json` 都是切片 10。

---

## A. `tools/column-pages.js`

```js
module.exports = { renderArticle, renderIndex, renderFeed, columnsIndexJson, articleUrl, rfc822 };
```

`col` 是 `loadColumns` 回傳的一項：`{ title, date, author, tags, summary, slug, draft, html, images, file }`。
`ctx` 是 `{ siteUrl, facebook, columnsTitle, columnsDescription, platforms }`。`siteUrl` 以 `/` 結尾，`platforms` 是「平台名稱 → 網址」的物件，依物件順序輸出。

全部是純函數，不讀檔、不改輸入、不取現在時間。

### 共用規則

- **HTML 轉義**（標題、摘要、作者、標籤、網址、平台名稱，所有放進 HTML 的文字與屬性值）：`&`、`<`、`>`、`"` → `&amp;`、`&lt;`、`&gt;`、`&quot;`。`col.html` 已是安全的 HTML，原樣放入，不再轉義。
- **XML 轉義**（feed.xml）：同上四個，再加 `'` → `&apos;`。
- `articleUrl(slug, siteUrl)` = `siteUrl + 'dashboard/columns/' + slug + '.html'`。
- `rfc822(date)` = `new Date(date + 'T00:00:00+08:00').toUTCString()`（文章日期當天台北 00:00）。
- 預設分享圖：`siteUrl + 'dashboard/shared/og-default.png'`（圖檔之後才會補，本切片不檢查它存在）。
- 列表網址：`siteUrl + 'dashboard/columns/'`；RSS 網址：`siteUrl + 'feed.xml'`。

### `renderArticle(col, ctx)`

頁面骨架如下（`{}` 內為要代入的值，皆已轉義；行內細節可以調整，但測試檢查的字串必須完全一致）：

```html
<!doctype html>
<html lang="zh-Hant">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{title}｜{columnsTitle}</title>
<meta name="description" content="{summary}">
<link rel="canonical" href="{文章網址}">
<meta property="og:type" content="article">
<meta property="og:site_name" content="VBG｜中職生態系">
<meta property="og:title" content="{title}">
<meta property="og:description" content="{summary}">
<meta property="og:url" content="{文章網址}">
<meta property="og:image" content="{分享圖}">
<meta property="article:published_time" content="{date}">
<link rel="alternate" type="application/rss+xml" title="{columnsTitle}" href="{RSS 網址}">
<link rel="stylesheet" href="../shared/vbg.css?v=2">
<link rel="stylesheet" href="../shared/column.css?v=1">
</head>
<body data-base="../">
<nav id="sitenav"></nav>
<main class="article">
<header class="article-head">
<p class="caption"><a href="index.html">{columnsTitle}</a></p>
<h1>{title}</h1>
<p class="caption">{date} · {author}</p>
<ul class="tags"><li>{tag}</li>…</ul>
</header>
<div class="article-body">
{col.html}
</div>
<section class="article-end" aria-label="延伸閱聽">
<h2>聽我們聊這題</h2>
<div class="btn-row">{每個平台一個 <a class="btn" href="{網址}">{平台名稱}</a>，第一個加 primary}</div>
<div class="btn-row"><a class="btn" href="../index.html">看這份數據</a> <a class="btn" href="{facebook}">到 FB 粉專討論</a></div>
</section>
<section class="subscribe" id="subscribe" aria-label="訂閱">
<h2>追蹤 {columnsTitle}</h2>
<p>用 RSS 閱讀器訂閱，新文章上線就會收到：<a href="{RSS 網址}">{RSS 網址}</a></p>
</section>
</main>
<footer class="site" id="sitefooter"></footer>
<script src="../shared/site.js?v=2"></script>
</body>
</html>
```

- 分享圖：`col.images[0]` 存在時為 `siteUrl + 'dashboard/columns/' + images[0]`，否則用預設分享圖。
- `<div class="article-body">`、`{col.html}`、`</div>` 各佔一行（測試檢查 `'<div class="article-body">\n' + html + '\n</div>'`）。
- 整頁只有一個 `<script`。

### `renderIndex(cols, ctx)`

`cols` 已排好序（新到舊），照傳入順序輸出。骨架與文章頁相同（同樣的 viewport、樣式、`<body data-base="../">`、導覽列、頁尾、唯一一支 site.js、RSS alternate），差異：

- `<title>{columnsTitle}</title>`、`<h1>{columnsTitle}</h1>`，下方一行 `<p class="lead">{columnsDescription}</p>`。
- `description`、`og:description` 用 `columnsDescription`；`og:type` 為 `website`；`og:url` 與 `canonical` 為列表網址；`og:image` 用預設分享圖；不放 `article:published_time`。
- `<main class="column-index">`，文章清單：

```html
<ul class="column-list">
<li><a href="{slug}.html">{title}</a><span class="caption">{date}</span><p>{summary}</p></li>
…
</ul>
```

- 沒有文章時不輸出清單，改為 `<p class="status-box">第一篇即將上線，先用 RSS 訂閱吧。</p>`。
- 清單之後放與文章頁相同的訂閱區塊（`id="subscribe"`）。
- 列表頁沒有文末區塊。

### `renderFeed(cols, ctx)`

```xml
<?xml version="1.0" encoding="UTF-8"?>
<rss version="2.0" xmlns:atom="http://www.w3.org/2005/Atom">
<channel>
<title>{columnsTitle}</title>
<link>{列表網址}</link>
<description>{columnsDescription}</description>
<language>zh-TW</language>
<atom:link href="{RSS 網址}" rel="self" type="application/rss+xml"/>
<lastBuildDate>{rfc822(cols[0].date)}</lastBuildDate>
<item>
<title>{title}</title>
<link>{文章網址}</link>
<guid isPermaLink="true">{文章網址}</guid>
<pubDate>{rfc822(date)}</pubDate>
<description>{summary}</description>
<category>{tag}</category>…
</item>
…
</channel>
</rss>
```

- 沒有文章時不輸出 `<item>` 與 `<lastBuildDate>`。
- 檔案結尾為 `</channel>\n</rss>\n`。

### `columnsIndexJson(cols)`

回傳 `{ version: 1, columns: [{ title, date, summary, tags, url }] }`，`url` 為 `'columns/' + slug + '.html'`（相對於 `dashboard/`），`tags` 複製一份新陣列。

## B. `tools/build-site.js`

- 簽名改為 `build(outDir = DEFAULT_OUT, opts = {})`，`opts.columnsDir` 預設 `path.join(ROOT, 'columns')`。直接執行時照舊 `build(DEFAULT_OUT)`。
- **先讀再清**：在 `fs.rmSync(outDir…)` **之前**，先完成所有可能失敗的事：
  1. `loadColumns(columnsDir)`（`require('./column.js')`）。
  2. 讀 `config/site.json`（`url`、`facebook`、`columnsTitle`、`columnsDescription`）與 `config/content.json` 的 `podcast.platforms`，組成 `ctx`（`siteUrl` 用 `site.url`）。
  3. 用 A 的函數把所有要寫出的頁面字串先產生好。
  任何一步失敗就丟出錯誤，`outDir` 完全不動（測試：原稿有錯時，輸出資料夾裡的舊檔要還在）。
- 清空 `outDir` 並照舊複製 dashboard 等白名單檔之後，再寫出：
  - `dashboard/columns/<slug>.html`：每篇非草稿文章。
  - `dashboard/columns/index.html`：專欄列表。
  - `dashboard/columns/<images 路徑>`：只複製非草稿文章 `images` 裡列到的圖片（來源 `path.join(columnsDir, src)`），同一張圖只複製一次。草稿的圖與沒被引用的圖不複製。
  - `dashboard/data/columns.json`：`JSON.stringify(columnsIndexJson(cols), null, 1)`。
  - 根目錄 `feed.xml`。
- 檔案計數照舊累加。
- `columnsDir` 不存在時正常建置（列表顯示「第一篇即將上線」、RSS 沒有項目、清單為空）。

## C. `dashboard/shared/column.css`

沿用現有 `dashboard/shared/vbg.css` 的變數（`--ink`、`--hairline`、`--surface-tint`、`--s1`～`--s6`、`--sans`、`--display` 等），直角線稿、不用陰影與漸層，自動支援深色模式（只用變數，不寫死顏色）。

- `main.article`、`main.column-index`：內文最大寬度約 720px、置中。
- `.article-body`：易讀的字級與行高（約 17px／1.8）；`h2`、`h3` 上方留白；`blockquote` 左側一條粗線；`hr` 用 `--hairline`。
- `figure`：不留預設外距；`img` 寬度 100%、高度自動、加 `--hairline` 細框；`figcaption` 用 `.caption` 的字級與顏色。
- `.table-wrap`：`overflow-x: auto`，讓寬表格只在表格內橫向捲動；`table` 用細線格線、數字可讀。
- `.tags`：橫排小標籤（細框、無底色），不換成按鈕樣式。
- `.article-end`、`.subscribe`：上方分隔線；`.btn-row` 按鈕可換行、間距 `--s1`。
- `.column-list`：無項目符號，每篇之間細線分隔；標題用較大字級、日期與摘要在下。
- **手機 360px 寬度下整頁不能有橫向捲動**（長網址要能斷行：`overflow-wrap: anywhere`）。

## 交付時請附

1. 新增／修改的檔案清單；`tools/column-pages.js` 請貼全文，`build-site.js` 請說明改了哪裡。
2. 逐一對照兩個測試檔，說明每個測試靠哪段程式通過；推不出會通過的，標明「未實測、可能失敗」。
3. 你做了、但這份說明沒寫到的決定。
