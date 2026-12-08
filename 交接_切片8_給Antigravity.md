# 交接：切片 8 專欄原稿轉網頁與檢查（給 Antigravity）

2026-12-08 · 交接方：Claude Code · 做完後交回 Claude Code 驗收

**不要執行任何終端機指令**（包含 npm、node、git）。測試、建置、推送都由 Claude Code 做。只能新增下表的檔案：

| 工作 | 檔案 | 可以做什麼 |
| --- | --- | --- |
| 專欄原稿模組 | `tools/column.js` | 新增 |

規格來源：`專欄規格書.md` 的 W09、W10、「Markdown 支援範圍」與失效條件；詞彙見 `GLOSSARY.md`。本切片只做模組，不改建置、不改任何頁面。

`tests/column.test.js` 已寫好，目前全部失敗。請讓它們全部通過，既有測試不能壞。**測試是最終依據**，下面的說明與測試不一致時以測試為準，並在交付時指出。

只用 Node 內建模組（`fs`、`path`），CommonJS，`'use strict'`。不加任何套件。

---

## 匯出

```js
module.exports = { parseFrontMatter, validateMeta, markdownToHtml, loadColumns };
```

所有錯誤都 `throw new Error(中文訊息)`。訊息必須帶位置：

- 跟某一行有關：`<檔名>:<行號> <原因>`，例如 `a.md:11 不支援一級標題，請用 ## 或 ###`。
- 跟整個檔有關：訊息開頭是檔名，例如 `a.md 缺少欄位 summary`。

## `parseFrontMatter(text, file)`

- 先去掉開頭 BOM，`\r\n` 一律換成 `\n`。
- 第一行必須是 `---`，之後找到下一個單獨一行的 `---` 為止，中間每行是 `key: value`（以第一個 `:` 切開，key 與 value 前後去空白；空行略過）。找不到開頭或結尾的 `---`、或某行沒有 `:`，就失敗。
- 回傳 `{ meta, body, lineOffset }`：
  - `meta`：key → 字串值的物件，不做檢查。
  - `body`：結尾 `---` 那一行之後的所有內容（`lines.slice(結尾行索引 + 1).join('\n')`）。
  - `lineOffset`：結尾 `---` 所在的行號（從 1 起算）。內文第 n 行就是原稿第 `n + lineOffset` 行。

## `validateMeta(meta, file)`

回傳正規化後的物件，key 順序固定為：

```js
{ title, date, author, tags, summary, slug, draft }
```

- 允許的 key 只有 `title, date, author, tags, summary, slug, draft`；出現其他 key 就失敗（擋打錯字）。
- `title`、`date`、`summary`、`slug`、`tags` 必填，空字串視同缺少；訊息要包含檔名與欄位名。
- `date`：`YYYY-MM-DD`，且必須是真實存在的日期（`2026-02-30` 失敗）。
- `author`：沒填就是 `'Michael'`。
- `tags`：以半形逗號、全形逗號或頓號（`,`、`，`、`、`）切開，去空白、去掉空項目，必須 2～4 個。
- `slug`：符合 `/^\d{4}-\d{2}-\d{2}-[a-z0-9]+(-[a-z0-9]+)*$/`，且前 10 個字元等於 `date`。
- `draft`：沒填是 `false`；只接受字串 `'true'` 或 `'false'`，其他值失敗。

## `markdownToHtml(src, { file, lineOffset })`

回傳 `{ html, images }`。`images` 是文中圖片的 `src`，依出現順序。錯誤行號是 `內文行號 + lineOffset`。

### 區塊（逐行處理，空行分隔區塊）

依序判斷：

1. **縮排**：非空白行以空白或 Tab 開頭 → 失敗（不支援縮排與巢狀清單）。
2. **程式碼區塊**：以 ```` ``` ```` 開頭 → 失敗。
3. **標題**：`## 文字` → `<h2>文字</h2>`，`### 文字` → `<h3>文字</h3>`。以 `#` 開頭的其他情形（`# `、`####` 以上、`#` 後沒有空白）→ 失敗。
4. **分隔線**：整行是 `---` → `<hr>`。
5. **圖片**：整行是 `![alt](src)` → `<figure><img src="src" alt="alt" loading="lazy"></figure>`。
   - 下一行（中間沒有空行）若整行是 `*文字*`，當作圖說：`<figure><img …><figcaption>文字</figcaption></figure>`，這行被圖片吃掉。
   - `src` 只接受站內相對路徑：不得含 `:`、不得以 `/` 開頭、不得含 `..` 路徑段，否則失敗。
6. **表格**：以 `|` 開頭的連續行。第 2 行必須是分隔列（每格只含 `-`、`:`、空白），對齊符號忽略。每行去掉頭尾的 `|` 後以 `|` 切格、去空白。任何一行格數與表頭不同 → 在那一行失敗。輸出（中間沒有換行）：
   `<div class="table-wrap"><table><thead><tr><th>…</th></tr></thead><tbody><tr><td>…</td></tr></tbody></table></div>`
7. **無序清單**：連續以 `- ` 開頭的行 → `<ul><li>…</li></ul>`。
8. **有序清單**：連續符合 `/^\d+\. /` 的行 → `<ol><li>…</li></ol>`。
9. **引用**：連續以 `>` 開頭的行，去掉 `>` 與其後一個空白 → `<blockquote><p>行1<br>行2</p></blockquote>`。
10. **段落**：其餘連續非空白行，各行套行內規則後以 `<br>` 相接 → `<p>…</p>`。

區塊之間以 `\n` 相接；整份輸出前後沒有多餘換行。

### 行內（標題、段落、清單項目、引用、表格格子、圖說都套用）

1. 先轉義：`&` → `&amp;`、`<` → `&lt;`、`>` → `&gt;`、`"` → `&quot;`。
2. 含反引號 `` ` `` → 失敗（不支援行內程式碼）。
3. 含 `![` → 失敗（圖片要單獨一行）。
4. 連結 `[文字](網址)` → `<a href="網址">文字</a>`。網址以 `https://` 開頭，或不含 `:` 的相對路徑，才接受；其他（`http:`、`javascript:`、`mailto:` 等）→ 失敗。網址在第 1 步已轉義，所以 `&` 會變成 `&amp;`，這是正確的。
5. `**文字**` → `<strong>文字</strong>`，之後 `*文字*` → `<em>文字</em>`。

## `loadColumns(dir)`

- `dir` 不存在 → 回傳 `[]`。只讀 `dir` 第一層的 `*.md`，依檔名排序後處理；子資料夾與其他副檔名略過。
- 每個檔：`parseFrontMatter` → `validateMeta` → `markdownToHtml(body, { file: 檔名, lineOffset })`。**草稿也要完整檢查**，檢查完再略過。
- 每張圖片：`path.join(dir, src)` 不存在 → 失敗，訊息含檔名與 `src`。
- 代稱重複（草稿也算）→ 失敗，訊息含兩個檔名。
- 回傳非草稿文章的陣列，每項是 `validateMeta` 的結果再加上 `html`、`images`、`file`（檔名，不含路徑），依 `date` 新到舊排序，同一天依 `slug` 升冪。

## 交付時請附

1. `tools/column.js` 全文。
2. 逐一對照測試檔，說明每個測試靠哪段程式通過；推不出會通過的，標明「未實測、可能失敗」。
3. 你做了、但這份說明沒寫到的決定。
