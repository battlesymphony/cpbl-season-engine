/*
 * 八頁共用：導覽列、頁尾導流入口、資料更新時間、最新文章合併。
 * 瀏覽器（<script>，掛在 globalThis.VBGSite，載入後自動畫導覽列與頁尾）與 Node（require，只用純函數）共用。
 *
 * 頁面用法：
 *   <nav id="sitenav"></nav> ……內容…… <footer class="site" id="sitefooter"></footer>
 *   <script src="shared/site.js?v=9"></script>
 *   子資料夾頁面（例如 dashboard/columns/）在 <body> 加 data-base="../"，導覽列與頁尾連結會自動加上前綴。
 *   需要顯示資料更新時間的頁面呼叫 VBGSite.setUpdated('2026-12-01T03:00:00Z')。
 */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else {
    root.VBGSite = api;
    if (typeof document !== 'undefined') {
      if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', api.mount);
      else api.mount();
    }
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const PAGES = [
    { file: 'index.html', label: '首頁' },
    { file: 'playoff.html', label: '季後賽機率' },
    { file: 'projection.html', label: '成績預測' },
    { file: 'cheer.html', label: '啦啦隊影片排行' },
    { file: 'listen.html', label: 'Podcast' },
    { file: 'columns/index.html', label: '專欄' },
    { file: 'games.html', label: '遊戲' },
    { file: 'about.html', label: '關於我們' },
  ];
  // 導流入口：每頁頁尾都有，指向 Podcast 連結頁與本站專欄
  const GATEWAY = [
    { href: 'listen.html#podcast', label: '聽 VBG Podcast', primary: true },
    { href: 'columns/index.html', label: '讀 VBG 專欄' },
  ];
  // VBG 標誌（取自 VBG Podcast 的 vbg-mark-color.svg）：線條改用 currentColor，深色模式自動變白。
  // 三組圖形各帶 class（v、b、g），載入動畫讓它們輪流跳動。
  const MARK_SVG = '<svg class="vbg-mark" xmlns="http://www.w3.org/2000/svg" viewBox="16 47 262 152" aria-hidden="true" focusable="false">' +
    '<g class="v" stroke="currentColor" stroke-width="4.2" stroke-linejoin="round" stroke-linecap="round" fill="#F8CBAD">' +
    '<polygon points="21.7,63.3 31.7,59.7 65,137.5 54.2,140.8"/><polygon points="56.7,141.7 65,139 77,167 69.2,170"/>' +
    '<polygon points="115,59.7 125,63.3 93.3,140.8 82.5,137.5"/><polygon points="84.2,140 91.7,141.7 82,170 74.2,164"/>' +
    '<polygon points="68.5,168 77,165 87.5,189 79.5,191.5"/><polygon points="82.5,168 74,165 63.5,189 71.5,191.5"/>' +
    '<path d="M60,188.5 L72.5,192.5 M87.5,188.5 L75,192.5" fill="none" stroke-width="4.5"/></g>' +
    '<g class="b" fill="none" stroke="currentColor" stroke-width="4.2" stroke-linejoin="miter">' +
    '<polygon points="130,52.5 165,52.5 201,88 165,123 130,123"/><polygon points="130,123 165,123 201,158 165,194 130,194"/></g>' +
    '<g class="g"><path d="M269,89.3 A35.8,71.5 0 1 0 258,182" fill="none" stroke="currentColor" stroke-width="4.2"/>' +
    '<g fill="none" stroke="#FF0000" stroke-width="3.2" stroke-linecap="round"><path d="M207,155 Q238,144 266,155"/>' +
    '<path d="M211.8,147 L214.8,158M220.2,145.3 L223.2,156.3M227.7,144.3 L230.7,155.3M236,143.8 L239,154.8M244.3,144.1 L247.3,155.1M251.8,145.1 L254.8,156.1"/></g>' +
    '<rect x="262.5" y="155" width="7.5" height="22" rx="3.7" fill="currentColor"/>' +
    '<path d="M258.5,171.5 Q258.5,183 266.2,183 Q274,183 274,171.5 M266.2,183 L266.2,190" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/>' +
    '<rect x="258" y="190" width="15" height="4.5" fill="currentColor"/></g></svg>';
  const OWN_URL_RE = /^columns\/[a-z0-9-]+\.html$/;
  // 匿名瀏覽統計（GoatCounter，不用 cookie）。只在正式網域計數，本機預覽不算；換網域時改 host 與 base。
  // 程式固定用 v5 並驗證雜湊：檔案被改過，瀏覽器會拒絕執行。
  const STATS = {
    host: 'battlesymphony.github.io',
    base: '/cpbl-season-engine',
    endpoint: 'https://vbg-baseball.goatcounter.com/count',
    src: 'https://gc.zgo.at/count.v5.js',
    integrity: 'sha384-atnOLvQb9t+jTSipvd75X2yginT4PjVbqDdlJAmxMm+wYElFmeR6EmLP5bYeoRVQ',
  };
  const STALE_DAYS = 3;
  const DAY = 864e5;

  /** 目前頁面對應的導覽項目；專欄資料夾底下都對應專欄分頁，其餘不認得的檔名視為第一頁。 */
  function currentPage(pathname) {
    const p = String(pathname || '');
    if (p.includes('/columns/')) return 'columns/index.html';
    const file = p.split('/').pop() || 'index.html';
    return PAGES.some((page) => page.file === file) ? file : 'index.html';
  }

  /** 依 data-base 前綴與目前路徑產生導覽列項目清單。 */
  function navItems(base, pathname) {
    const prefix = base || '';
    const cur = currentPage(pathname);
    return PAGES.map((p) => ({ href: prefix + p.file, label: p.label, current: p.file === cur }));
  }

  /** 依 data-base 前綴產生頁尾導流按鈕清單（不修改 GATEWAY）。 */
  function gatewayItems(base) {
    const prefix = base || '';
    return GATEWAY.map((g) => Object.assign({}, g, { href: prefix + g.href }));
  }

  /** 合併本站專欄與運動視界舊文：依日期新到舊、同日本站在前、同日同來源維持原順序，取前 n 筆。 */
  function mergeLatest(own, legacy, n) {
    const limit = Number.isFinite(n) && n >= 0 ? n : 5;
    const list = [];
    (Array.isArray(own) ? own : []).forEach((item, idx) => {
      if (!item || typeof item.url !== 'string' || !OWN_URL_RE.test(item.url)) return;
      list.push({ title: String(item.title ?? ''), date: String(item.date ?? ''), url: item.url, own: true, _i: idx });
    });
    (Array.isArray(legacy) ? legacy : []).forEach((item, idx) => {
      if (!item || typeof item.url !== 'string' || !item.url.startsWith('https://')) return;
      list.push({ title: String(item.title ?? ''), date: String(item.date ?? ''), url: item.url, own: false, _i: idx });
    });
    list.sort((a, b) => {
      if (a.date !== b.date) return a.date > b.date ? -1 : 1;
      if (a.own !== b.own) return a.own ? -1 : 1;
      return a._i - b._i;
    });
    return list.slice(0, limit).map(({ title, date, url, own: isOwn }) => ({ title, date, url, own: isOwn }));
  }

  /** 資料更新時間的顯示文字與是否過期（超過 3 天未成功更新 → stale，畫面改紅字）。 */
  function freshness(updatedIso, now) {
    if (!updatedIso) return { text: '資料更新時間：尚未成功更新', stale: true };
    const t = Date.parse(updatedIso);
    if (Number.isNaN(t)) return { text: '資料更新時間：格式無法辨識', stale: true };
    const nowMs = now instanceof Date ? now.getTime() : Number(now);
    const stale = nowMs - t > STALE_DAYS * DAY;
    // 一律以台北時間顯示
    const d = new Date(t + 8 * 3600e3);
    const p2 = (n) => String(n).padStart(2, '0');
    const text = '資料更新時間：' + d.getUTCFullYear() + '-' + p2(d.getUTCMonth() + 1) + '-' + p2(d.getUTCDate()) + ' ' + p2(d.getUTCHours()) + ':' + p2(d.getUTCMinutes()) + '（台北）' + (stale ? '，已超過 ' + STALE_DAYS + ' 天未更新' : '');
    return { text, stale };
  }

  function h(tag, attrs, text) {
    const n = document.createElement(tag);
    for (const k in attrs || {}) n.setAttribute(k, attrs[k]);
    if (text !== undefined) n.textContent = text;
    return n;
  }

  function gatewayLinks(base) {
    const box = h('div', { class: 'gateway' });
    gatewayItems(base || '').forEach((g) => box.appendChild(h('a', { class: 'btn' + (g.primary ? ' primary' : ''), href: g.href }, g.label)));
    return box;
  }

  function mount() {
    const base = (document.body && document.body.getAttribute('data-base')) || '';
    const nav = document.getElementById('sitenav');
    if (nav) {
      nav.className = 'sitenav';
      nav.setAttribute('aria-label', '網站導覽');
      const inner = h('div', { class: 'in' });
      // 常見網站版型：左上標誌（點了回首頁），分頁在右
      const brand = h('a', { class: 'brand', href: homeHref(base), 'aria-label': 'VBG｜中職生態系 首頁' });
      brand.innerHTML = MARK_SVG;
      brand.appendChild(h('span', { class: 'brand-name' }, '中職生態系'));
      inner.appendChild(brand);
      const tabs = h('div', { class: 'tabs' });
      navItems(base, location.pathname).forEach((item) => {
        const a = h('a', { class: 'tab', href: item.href }, item.label);
        if (item.current) a.setAttribute('aria-current', 'page');
        tabs.appendChild(a);
      });
      inner.appendChild(tabs);
      nav.replaceChildren(inner);
      // 手機選單可橫向捲動：把目前分頁捲進畫面（只捲選單，不動頁面）
      const cur = tabs.querySelector('[aria-current]');
      if (cur) tabs.scrollLeft = cur.offsetLeft - tabs.offsetLeft - (tabs.clientWidth - cur.offsetWidth) / 2;
    }
    document.querySelectorAll('.vbg-loader').forEach(fillLoader);
    wirePast();
    wireBack();
    addToTop();
    addStats();
    const foot = document.getElementById('sitefooter');
    if (foot && !foot.querySelector('.gateway')) {
      const top = document.createDocumentFragment();
      top.appendChild(h('p', { class: 'pitch' }, '數據聊完了，來聽我們怎麼看'));
      top.appendChild(gatewayLinks(base));
      foot.prepend(top);
      foot.appendChild(h('p', { class: 'caption' }, '本站用 GoatCounter 做匿名瀏覽統計，不使用 cookie。'));
      if (!foot.querySelector('#updated')) foot.appendChild(h('p', { class: 'caption', id: 'updated' }));
    }
  }

  /** 首頁網址（左上標誌連到這裡）。 */
  function homeHref(base) {
    return (base || '') + 'index.html';
  }

  /** 載入畫面：VBG 三個字輪流跳動。放一個空的 <div class="vbg-loader"></div> 就會自動填入。 */
  function fillLoader(box) {
    if (box.firstChild) return;
    box.setAttribute('role', 'status');
    box.innerHTML = MARK_SVG;
    box.appendChild(h('span', { class: 'vbg-loader-text' }, box.getAttribute('data-text') || '載入中…'));
  }

  /** 專欄頁「過往文章」：一次只展開一季；「全部展開」鈕切換全開／收回到最新一季。 */
  function wirePast() {
    const btn = document.getElementById('past-expand');
    if (!btn) return;
    const years = Array.from(document.querySelectorAll('details.past-year'));
    btn.addEventListener('click', () => {
      const expand = btn.getAttribute('aria-expanded') !== 'true';
      years.forEach((d, i) => {
        if (expand) { d.removeAttribute('name'); d.open = true; }
        else { d.open = i === 0; d.setAttribute('name', 'past-year'); }
      });
      btn.setAttribute('aria-expanded', String(expand));
      btn.textContent = expand ? '全部收合' : '全部展開';
    });
  }

  /** 右下角「回到最上面」：捲超過一個畫面才出現。 */
  function addToTop() {
    if (document.querySelector('.to-top')) return;
    const btn = h('button', { class: 'to-top', type: 'button', 'aria-label': '回到最上面', title: '回到最上面', hidden: '' }, '↑');
    const sync = () => { btn.hidden = window.scrollY < window.innerHeight * 0.8; };
    btn.addEventListener('click', () => {
      const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      window.scrollTo({ top: 0, behavior: calm ? 'auto' : 'smooth' });
    });
    window.addEventListener('scroll', sync, { passive: true });
    window.addEventListener('resize', sync);
    document.body.appendChild(btn);
    sync();
  }

  /** 統計用的頁面路徑：去掉網站前綴與查詢字串，資料夾網址補上 index.html，同一頁才不會拆成好幾筆。 */
  function statsPath(pathname) {
    let p = String(pathname || '/');
    if (p === STATS.base || p.startsWith(STATS.base + '/')) p = p.slice(STATS.base.length) || '/';
    return p.endsWith('/') ? p + 'index.html' : p;
  }

  function addStats() {
    if (location.hostname !== STATS.host || document.querySelector('script[data-goatcounter]')) return;
    window.goatcounter = Object.assign(window.goatcounter || {}, { path: () => statsPath(location.pathname) });
    const s = h('script', { src: STATS.src, 'data-goatcounter': STATS.endpoint, integrity: STATS.integrity, crossorigin: 'anonymous' });
    s.async = true;
    document.body.appendChild(s);
  }

  /** 是否能用瀏覽器的上一頁：要從本站點進來的才算；從外部或直接開啟時走連結本身（專欄列表）。 */
  function canGoBack(referrer, origin, historyLength) {
    return historyLength > 1 && String(referrer || '').startsWith(origin + '/');
  }

  function wireBack() {
    document.querySelectorAll('.back-link').forEach((a) => a.addEventListener('click', (e) => {
      if (e.ctrlKey || e.metaKey || e.shiftKey || !canGoBack(document.referrer, location.origin, history.length)) return;
      e.preventDefault();
      history.back();
    }));
  }

  /** 頁面拿到資料後呼叫，標示最後一次成功抓取的時間。 */
  function setUpdated(updatedIso) {
    const n = document.getElementById('updated');
    if (!n) return;
    const f = freshness(updatedIso, Date.now());
    n.textContent = f.text;
    n.classList.toggle('stale', f.stale);
  }

  return { PAGES, GATEWAY, STALE_DAYS, MARK_SVG, STATS, statsPath, homeHref, canGoBack, currentPage, freshness, mount, setUpdated, gatewayLinks, navItems, gatewayItems, mergeLatest };
});
