# 交接：切片 10 導覽列五分頁、遊戲專區、過往文章索引、連結頁最新 5 篇（給 Antigravity）

2026-12-09 · 交接方：Claude Code · 做完後交回 Claude Code 驗收

**不要執行任何終端機指令**（包含 npm、node、git）。測試、建置、推送都由 Claude Code 做。**只讀專案資料夾內的檔案**，不要讀專案外的路徑。只能新增或修改下表的檔案：

| 工作 | 檔案 | 可以做什麼 |
| --- | --- | --- |
| A. 導覽列與最新 5 篇 | `dashboard/shared/site.js` | 改 |
| A. 導覽列可換行 | `dashboard/shared/vbg.css` | 只改「共用導覽列」那段與 `.gateway` 上方的註解 |
| B. 遊戲專區 | `tools/games-page.js` | 新增 |
| B. 遊戲卡片樣式 | `dashboard/shared/column.css` | 只在檔尾新增 |
| C. 過往文章索引 | `tools/column-pages.js` | 改 |
| D. 建置 | `tools/build-site.js` | 改 |
| E. 連結頁 | `dashboard/listen.html` | 改 |
| F. 快取版本 | `dashboard/index.html`、`dashboard/cheer.html` | 只改 `vbg.css?v=` 與 `site.js?v=` 兩處 |

規格來源：`專欄規格書.md`（W05、W06、W15～W17、失效條件、DoD 6、7）與 `GLOSSARY.md`。設定檔已由 Claude Code 準備好，**不要改**：`config/games.json`、`config/past-columns.json`、`config/site.json`。`tools/column.js` 也不要改。

已寫好的測試：`tests/site.test.js`（改）、`tests/games-page.test.js`（新）、`tests/column-pages.test.js`（改）、`tests/build-site.test.js`（加 4 個）。請讓全部測試通過，既有測試不能壞。**測試是最終依據**，說明與測試不一致時以測試為準，並在交付時指出。

只用 Node 內建模組，不加套件。

---

## A. `dashboard/shared/site.js`

匯出改為：

```js
return { PAGES, GATEWAY, STALE_DAYS, currentPage, freshness, mount, setUpdated, gatewayLinks, navItems, gatewayItems, mergeLatest };
```

- `PAGES`（順序固定）：
  `index.html` 季後賽機率、`cheer.html` 啦啦隊影片排行、`listen.html` **Podcast**、`columns/index.html` 專欄、`games.html` 遊戲。
- `GATEWAY`：`{ href: 'listen.html#podcast', label: '聽 VBG Podcast', primary: true }`、`{ href: 'columns/index.html', label: '讀 VBG 專欄' }`。
- `currentPage(pathname)`：路徑中含 `/columns/` → `'columns/index.html'`；否則取最後一段檔名（空字串視為 `index.html`），是 `PAGES` 裡的檔名就回傳它，不是就回傳 `'index.html'`。
- `navItems(base, pathname)` → `PAGES.map((p) => ({ href: base + p.file, label: p.label, current: p.file === currentPage(pathname) }))`。
- `gatewayItems(base)` → `GATEWAY` 每項複製一份，`href` 前面加 `base`，其他欄位保留。
- `mergeLatest(own, legacy, n)`：
  - `own`、`legacy` 可能是 `null`／`undefined`，視為空陣列。
  - 本站項目只接受 `url` 符合 `/^columns\/[a-z0-9-]+\.html$/` 的；舊文只接受 `url` 以 `https://` 開頭的；其餘略過。
  - 每項輸出 `{ title, date, url, own }`（本站 `own: true`，舊文 `false`），不帶其他欄位。
  - 依 `date` 新到舊排序；同一天本站在前；同一天同來源維持原順序。取前 `n` 筆。
- `mount()`：
  - `const base = document.body.getAttribute('data-base') || '';`
  - 導覽列用 `navItems(base, location.pathname)` 畫，`current` 的加 `aria-current="page"`。
  - 頁尾導流按鈕改用 `gatewayItems(base)`（`gatewayLinks` 可改成接受 `base` 參數，預設 `''`）。
- 檔頭註解的「三頁共用」更新成五頁，並說明 `data-base`。

## A. `dashboard/shared/vbg.css`（共用導覽列）

- `.sitenav .in`：拿掉 `overflow-x: auto`、`scrollbar-width` 與 `::-webkit-scrollbar` 那行，改成 `flex-wrap: wrap`，並加 `row-gap: 0`。五個分頁在 360px 寬度下可以換成兩行，但整頁不能橫向捲動。
- 手機（`max-width: 480px`）時 `a.tab` 行高改為 40px、`gap` 改為 `var(--s2)`，讓換行後不會太高。
- 「導流入口：指向 VBG Podcast 與運動視界專欄」註解改成「指向 VBG Podcast 與專欄」。

## B. `tools/games-page.js`

```js
module.exports = { validateGames, renderGames };
```

**`validateGames(cfg)`**：
- `cfg.games` 必須是非空陣列，否則丟錯（訊息含 `games`）。
- 每款只取 `title, summary, playTime, status, url` 五個欄位，依此順序輸出；`playTime`、`url` 沒寫視為 `''`；字串前後去空白。
- 錯誤訊息要指出是哪一款：有標題用標題，標題空白用「第 N 款」（從 1 起算）。
- `title`、`summary` 必填；`status` 只能是 `'可以玩'` 或 `'製作中'`；可以玩時 `url` 必須以 `https://` 開頭；製作中時 `url` 必須是空字串。

**`renderGames(games)`**：頁面骨架比照 `column-pages.js` 的列表頁，但頁面在 `dashboard/` 根層：

- `<title>遊戲｜VBG 中職生態系</title>`、`<meta name="description">`、viewport、`<link rel="stylesheet" href="shared/vbg.css?v=3">`、`<link rel="stylesheet" href="shared/column.css?v=1">`。
- `<body>`（**沒有** `data-base`）、`<nav id="sitenav"></nav>`、`<main class="games">`、`<header class="page"><h1>遊戲</h1><p class="lead">VBG 的中職小遊戲：可以直接玩的放在前面，還在做的先讓你知道。</p></header>`。
- 卡片包在 `<div class="game-grid">` 裡，每款：

```html
<article class="game-card">
<h2>{title}</h2>
<p>{summary}</p>
<p class="caption">遊玩時間：{playTime}</p>          ← playTime 是空字串就整行不輸出
<a class="btn primary" href="{url}">開始玩</a>      ← 可以玩
<span class="game-status">製作中</span>             ← 製作中（卡片裡不能有任何 <a）
</article>
```

- `</main>`、`<footer class="site" id="sitefooter"></footer>`、`<script src="shared/site.js?v=3"></script>`，整頁只有一個 `<script`。
- 所有文字與網址做 HTML 轉義（`&`、`<`、`>`、`"`）。不修改輸入。

## B. `dashboard/shared/column.css`（檔尾新增）

- `main.games`：最大寬度約 960px、置中，`main.games + footer.site` 比照文章頁的頁尾對齊寫法。
- `.game-grid`：CSS grid，寬螢幕兩欄、480px 以下一欄，間距 `var(--s3)`。
- `.game-card`：`1.5px solid var(--ink)` 直角細框、內距 `var(--s3)`，不用陰影與漸層。
- `.game-status`：虛線框小標記，文字用 `--ink-muted`。
- 只用 `vbg.css` 的變數，不寫死顏色。

## C. `tools/column-pages.js`

1. **快取版本**：所有頁面的 `vbg.css?v=2` 與 `site.js?v=2` 改成 `?v=3`（`column.css?v=1` 不變）。
2. 新增匯出 **`validatePast(cfg)`**：
   - `cfg.columns` 必須是陣列，否則丟錯（訊息含 `columns`）。
   - 每篇只取 `date, title, venue, url` 四個欄位（依此順序），字串去空白，`url` 沒寫視為 `''`。
   - 錯誤訊息指出是哪一篇：有標題用標題，否則「第 N 篇」。
   - `title` 必填；`date` 為 `YYYY-MM-DD` 且是真實日期；`url` 是空字串或以 `https://` 開頭；`url` 含 `docs.google.com` → 丟錯，訊息含「Google」（草稿是私人檔案）。
   - 回傳依 `date` 新到舊排序的新陣列（同一天維持原順序）。
3. **`renderIndex(cols, ctx, past = [])`**：`past` 非空時，在訂閱區塊**之後**、`</main>` 之前加：

```html
<section class="past" id="past" aria-labelledby="past-title">
<h2 id="past-title">過往文章</h2>
<p class="caption">{最早年份} 至 {最晚年份} 年發表在運動視界等平台的舊文，共 {past.length} 篇；有網址的可以點進原文。</p>
<h3>{年份}</h3>
<ul class="past-list">
<li><span class="caption">{date}</span> <a href="{url}">{title}</a></li>     ← 有網址
<li><span class="caption">{date}</span> <span>{title}</span></li>         ← 沒有網址
</ul>
…（下一個年份）
</section>
```

   - 年份由新到舊分組，每組照 `past` 的順序（`past` 已排好序）。
   - `venue` 不是「運動視界」時，在標題（`</a>` 或 `</span>`）後面加 ` <span class="tag">{venue}</span>`。
   - `past` 是空陣列或沒傳時，不輸出這個區塊。
   - 文字轉義同其他部分。
4. `column.css` 檔尾可補 `.past-list` 樣式（無項目符號、每項一行、日期固定寬度、手機時日期在上一行），這個檔案在表格 B 已列為可改。

## D. `tools/build-site.js`

- 在清空 `outDir` **之前**（「先讀再清」那段）再多做：
  - 讀 `config/games.json` → `validateGames` → `renderGames`。
  - 讀 `config/past-columns.json` → `validatePast`，傳給 `renderIndex(cols, ctx, past)`。
- 清空後多寫出 `dashboard/games.html`。
- 其餘不變。

## E. `dashboard/listen.html`

- 共用檔改為 `shared/vbg.css?v=3`、`shared/site.js?v=3`。
- `#columns` 區塊：
  - 說明文字「運動視界專欄文章」改成「VBG 專欄新文章，以及運動視界時期的舊文」。
  - 空狀態文字改成「專欄清單整理中，先到專欄頁看看」，按鈕改為 `<a class="btn" href="columns/index.html">前往專欄頁</a>`（不開新分頁）。
  - 區塊最下方加一個 `<a class="btn" href="columns/index.html">看全部專欄</a>`（放在清單之後、空狀態之外，兩種狀態都顯示）。
- `main()`：
  - 讀完 `data/listen.json` 後，再 `fetch('data/columns.json', { cache: 'no-cache' })`。這一步失敗（HTTP 錯誤、JSON 錯誤、沒有 `columns` 陣列）**不算錯**，視為本站沒有文章（本機直接開 `dashboard/` 時就沒有這個檔）。
  - `const latest = VBGSite.mergeLatest(own, data.columns, 5)`，用它畫最新 5 篇。
- `renderEntries` 畫專欄時：
  - `own: true` 的項目：`href` 直接用 `item.url`（已由 `mergeLatest` 檢查過），**不加** `target="_blank"`，標題後面加 ` <span class="tag">本站</span>`。
  - 舊文照現在的方式（`safeHttpUrl`、新分頁開啟）。
  - Podcast 集數的畫法不變。
- 檔案開頭用 `file://` 開啟時的提示、錯誤處理維持現狀。

## F. `dashboard/index.html`、`dashboard/cheer.html`

只把 `shared/vbg.css?v=2` 改成 `?v=3`、`shared/site.js?v=1` 改成 `?v=3`，其他一個字都不要動。

## 交付時請附

1. 新增／修改的檔案清單；`games-page.js` 請貼全文，其他檔案說明改了哪些函式或段落。
2. 逐一對照四個測試檔，說明每個新測試靠哪段程式通過；推不出會通過的，標明「未實測、可能失敗」。
3. 需要在瀏覽器確認的項目（導覽列換行、連結頁最新 5 篇），寫出預期畫面並標明「未實測」。
4. 你做了、但這份說明沒寫到的決定。
