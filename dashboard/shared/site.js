/*
 * 五頁共用：導覽列、頁尾導流入口、資料更新時間、最新文章合併。
 * 瀏覽器（<script>，掛在 globalThis.VBGSite，載入後自動畫導覽列與頁尾）與 Node（require，只用純函數）共用。
 *
 * 頁面用法：
 *   <nav id="sitenav"></nav> ……內容…… <footer class="site" id="sitefooter"></footer>
 *   <script src="shared/site.js?v=3"></script>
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
    { file: 'index.html', label: '季後賽機率' },
    { file: 'cheer.html', label: '啦啦隊影片排行' },
    { file: 'listen.html', label: 'Podcast' },
    { file: 'columns/index.html', label: '專欄' },
    { file: 'games.html', label: '遊戲' },
  ];
  // 導流入口：每頁頁尾都有，指向 Podcast 連結頁與本站專欄
  const GATEWAY = [
    { href: 'listen.html#podcast', label: '聽 VBG Podcast', primary: true },
    { href: 'columns/index.html', label: '讀 VBG 專欄' },
  ];
  const OWN_URL_RE = /^columns\/[a-z0-9-]+\.html$/;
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
      inner.appendChild(h('span', { class: 'brand' }, 'VBG｜中職生態系'));
      navItems(base, location.pathname).forEach((item) => {
        const a = h('a', { class: 'tab', href: item.href }, item.label);
        if (item.current) a.setAttribute('aria-current', 'page');
        inner.appendChild(a);
      });
      nav.replaceChildren(inner);
    }
    const foot = document.getElementById('sitefooter');
    if (foot && !foot.querySelector('.gateway')) {
      const top = document.createDocumentFragment();
      top.appendChild(h('p', { class: 'pitch' }, '數據聊完了，來聽我們怎麼看'));
      top.appendChild(gatewayLinks(base));
      foot.prepend(top);
      if (!foot.querySelector('#updated')) foot.appendChild(h('p', { class: 'caption', id: 'updated' }));
    }
  }

  /** 頁面拿到資料後呼叫，標示最後一次成功抓取的時間。 */
  function setUpdated(updatedIso) {
    const n = document.getElementById('updated');
    if (!n) return;
    const f = freshness(updatedIso, Date.now());
    n.textContent = f.text;
    n.classList.toggle('stale', f.stale);
  }

  return { PAGES, GATEWAY, STALE_DAYS, currentPage, freshness, mount, setUpdated, gatewayLinks, navItems, gatewayItems, mergeLatest };
});
