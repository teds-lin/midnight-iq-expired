// 翻頁書：把每一篇用多欄排版切成頁，再一頁一頁顯示。
(() => {
  const BOOK = window.BOOK, app = document.getElementById('app'), root = document.documentElement;
  const booting = root.classList.contains('booting');
  // 太舊的瀏覽器、或等太久已經露出目錄了，就留在封面加目錄
  if (!BOOK || !app || !booting || !CSS.supports('width', '1cqw')) { root.classList.remove('booting'); return; }
  // Safari 偶爾會在樣式檔載完之前就執行到這裡，那時量出來的頁數是錯的，要等
  const styled = () => getComputedStyle(root).getPropertyValue('--cloth').trim() !== '';
  if (styled()) return main();
  const css = document.querySelector('link[href^="book.css"]');
  const wait = () => { if (styled() && root.classList.contains('booting')) { css.removeEventListener('load', wait); removeEventListener('load', wait); main(); } };
  css.addEventListener('load', wait);
  addEventListener('load', wait);

  function main() {
  const $ = (s, el = app) => el.querySelector(s);
  const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const can = (() => { try { localStorage.setItem('mi-try', '1'); localStorage.removeItem('mi-try'); return true; } catch { return false; } })(); // 瀏覽器可能禁止儲存
  const set = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
  const parse = (k) => {
    try {
      const p = JSON.parse(get(k));
      return p && Object.hasOwn(names, p.id) && Number.isInteger(p.at) && p.at >= 0 ? { id: p.id, at: p.at, off: Number.isInteger(p.off) && p.off > 0 ? p.off : 0 } : null;
    } catch { return null; }
  };
  const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');

  const items = BOOK.items;
  const names = Object.fromEntries(items.map((c) => [c.id, `${c.label}　${c.title}`]));
  const calm = matchMedia('(prefers-reduced-motion: reduce)');
  const stage = $('#stage'), book = $('#book'), spread = $('#spread'), leaf = $('#leaf'), range = $('.rail input'), tip = $('.rail output'), slip = $('#slip');

  // ---- 外觀 ----
  root.dataset.paper = ['ivory', 'white', 'night'].includes(get('mi-paper')) ? get('mi-paper') : get('mi-theme') === 'dark' ? 'night' : 'ivory';
  root.dataset.size ??= '1';
  root.classList.remove('booting');
  app.hidden = false;
  document.getElementById('plain').hidden = true;
  document.body.classList.add('reading');

  // ---- 排版 ----
  const gauge = document.createElement('div');
  gauge.id = 'gauge';
  gauge.setAttribute('aria-hidden', 'true');
  const row = (c, pg = '') => `<a href="#${c.id}" tabindex="-1"><span class="no">${esc(c.label)}</span><span class="nm">${esc(c.title)}</span><i></i><span class="pg">${pg}</span></a>`;
  const flows = [
    { id: 'toc', name: '目錄', cls: 'flow list', html: `<header><h1>目錄</h1><p class="fine">${esc(BOOK.guide)}</p></header>${[...items, { id: 'about', label: '', title: '關於本書' }].map((c) => row(c)).join('')}` },
    ...items.map((c) => ({ id: c.id, name: names[c.id], cls: 'flow', html: `<header><p class="no">${esc(c.label)}</p><h1>${esc(c.title)}</h1></header><div class="body">${c.html}</div>` })),
    { id: 'about', name: '關於本書', cls: 'flow', html: `<header><h1>關於本書</h1></header><div class="body">${BOOK.about}</div>` },
  ];
  gauge.innerHTML = flows.map((f) => `<div class="${f.cls}" data-flow="${f.id}">${f.html}</div>`).join('');
  gauge.querySelectorAll('a').forEach((a) => { a.tabIndex = -1; });
  app.append(gauge);
  // 插圖不跟著內文排，自己占一頁，夾在對應段落那頁的後面。編號接在所有段落之後，讀者以前存的位置才不會跑掉
  flows.forEach((f, i) => {
    f.el = gauge.children[i];
    const all = [...f.el.querySelectorAll('.body > *')];
    f.blocks = all.filter((b) => !b.matches('.plate'));
    f.plates = all.filter((b) => b.matches('.plate')).map((el) => ({ el, after: f.blocks.indexOf(el.previousElementSibling), alt: el.querySelector('img').alt }));
    f.plates.forEach((g) => g.el.remove());
  });
  const flow = Object.fromEntries(flows.map((f) => [f.id, f]));

  let two = true, step = 0, pages = [], now = 0, pin = null; // pin：現在讀到的字。跳頁時是目的地，翻頁時是這一頁的開頭

  function layout() {
    const W = stage.clientWidth, H = stage.clientHeight;
    const sizes = [16, 18, 21, 24], fs = sizes[root.dataset.size], lh = Math.round(fs * 1.85);
    two = W >= 860 && H >= 480 && W > H * 1.15;
    const low = H < 480; // 手機橫放：邊距縮小，多留幾行
    let h, w;
    if (two) {
      h = Math.min(H - 44, 880);
      w = Math.min(Math.round(h * 0.82), Math.floor((W - 176) / 2), 640);
      h = Math.min(h, Math.round(w * 1.42));
    } else {
      const phone = W < 752;
      w = phone ? W - 28 : Math.min(W - 150, 640);
      h = Math.min(H - (low ? 14 : phone ? 20 : 44), Math.round(w * (phone ? 2 : 1.42)));
    }
    const mx = Math.round(Math.max(22, w * (two ? 0.105 : 0.075)));
    const mt = low ? 30 : Math.round(Math.max(38, h * 0.075)), mb = low ? 26 : Math.round(Math.max(36, h * 0.07));
    const tw = Math.floor((w - mx * 2) / fs) * fs; // 剛好是整數個字，右邊才會齊
    const lines = Math.max(4, Math.floor((h - mt - mb) / lh));
    const gap = 40;
    step = tw + gap;
    const v = { w, h, mx: (w - tw) / 2, mt, mb, tw, th: lines * lh, fs, lh, gap };
    for (const [k, n] of Object.entries(v)) app.style.setProperty(`--${k}`, `${n}px`);
    app.style.setProperty('--sides', two ? 2 : 1);
    app.classList.toggle('single', !two);
    app.classList.toggle('low', low);

    pages = [{ kind: 'cover', name: '封面' }, { kind: 'title', name: '書名頁' }];
    for (const f of flows) {
      f.first = pages.length;
      f.count = Math.max(1, Math.round((f.el.scrollWidth + gap) / step));
      f.pages = []; // 內文第 i 頁是全書第幾頁
      for (const g of f.plates) g.col = Math.min(f.count - 1, col(f, last(f.blocks[g.after].getClientRects())));
      for (let i = 0; i < f.count; i++) {
        f.pages.push(pages.length);
        pages.push({ kind: 'text', f, i, name: f.name });
        f.plates.forEach((g, k) => { if (g.col === i) { g.page = pages.length; pages.push({ kind: 'plate', f, i, k, name: f.name }); } });
      }
    }
    if (two && pages.length % 2 === 0) pages.push({ kind: 'blank', name: '' });
    pages.push({ kind: 'back', name: '封底' });
    flow.toc.el.querySelectorAll('a').forEach((a) => { $('.pg', a).textContent = flow[a.hash.slice(1)].first + 1; });
    range.max = pages.length;
    contents();
  }

  // ---- 位置：篇名＋第幾段＋第幾個字，換字級或轉螢幕都回得來 ----
  const col = (f, rect) => Math.floor((rect.left - f.el.getBoundingClientRect().left + 2) / step);
  const last = (r) => r[r.length - 1];
  function spot(el, off) { // 第 off 個字的位置
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
    let n, left = off;
    while ((n = walk.nextNode())) {
      if (left < n.length) { const r = document.createRange(); r.setStart(n, left); r.setEnd(n, left + 1); return r.getClientRects()[0]; }
      left -= n.length;
    }
    return null;
  }
  function pageOf({ id, at, off }) {
    const f = flow[id];
    if (!f) return 0;
    if (f.plates[at - f.blocks.length]) return f.plates[at - f.blocks.length].page;
    const el = f.blocks[Math.min(at, f.blocks.length - 1)];
    if (!el || (at === 0 && !off)) return f.first;
    const r = (off && spot(el, off)) || el.getClientRects()[0];
    return f.pages[Math.min(f.count - 1, Math.max(0, r ? col(f, r) : 0))];
  }
  function place(n = now) { // 這一頁的第一個字
    const p = pages[n];
    if (p?.kind === 'plate') return { id: p.f.id, at: p.f.blocks.length + p.k, off: 0 };
    if (p?.kind !== 'text' || !names[p.f.id]) return null;
    const { f, i } = p;
    if (i === 0) return { id: f.id, at: 0, off: 0 };
    const at = f.blocks.findIndex((b) => col(f, last(b.getClientRects())) >= i);
    if (at < 0) return { id: f.id, at: f.blocks.length - 1, off: 0 };
    const el = f.blocks[at];
    if (col(f, el.getClientRects()[0]) >= i) return { id: f.id, at, off: 0 };
    let lo = 0, hi = el.textContent.length - 1;
    while (lo < hi) {
      const mid = (lo + hi) >> 1, r = spot(el, mid);
      if (r && col(f, r) >= i) hi = mid; else lo = mid + 1;
    }
    return { id: f.id, at, off: lo };
  }

  const here = () => (pin && pair(now).includes(pageOf(pin)) ? pin : place() ?? place(now + 1));

  // ---- 畫面 ----
  const HEAD = BOOK.title.match(/^(.+，)(.+)$/), titleHTML = `<h1><span>${HEAD[1].slice(0, -1)}<i>，</i></span><span>${HEAD[2]}</span></h1>`;
  function sheet(n, side) {
    const p = pages[n], el = document.createElement('div');
    el.className = `sheet ${side}`;
    if (!p) return null;
    if (p.kind === 'cover') {
      el.classList.add('jacket');
      el.innerHTML = `<div>${titleHTML}<img src="cover.webp?v=33127d23f3" width="860" height="1020" alt="" draggable="false"><p class="by">${BOOK.author} 著</p></div>`;
    } else if (p.kind === 'title') {
      el.classList.add('title');
      el.innerHTML = `<div>${titleHTML}<p class="by">${BOOK.author} 著</p><div class="intro">${BOOK.intro.map((s) => `<p>${esc(s)}</p>`).join('')}</div><p class="fine">${BOOK.note.map(esc).join('<br>')}</p></div>`;
    } else if (p.kind === 'back') {
      el.classList.add('back');
      el.innerHTML = '<svg viewBox="0 0 24 24"><path d="M15.4 4.6a8.2 8.2 0 1 1-6.8 0"/></svg>';
    }
    if (p.kind === 'text') {
      const first = p.i === 0;
      el.innerHTML = `<div class="running">${first ? '' : esc(side === 'l' && two ? BOOK.title : p.name)}</div><div class="win"></div><div class="folio">${n + 1}</div>`;
      const c = p.f.el.cloneNode(true);
      c.removeAttribute('data-flow');
      if (p.i) c.style.transform = `translateX(${-p.i * step}px)`;
      $('.win', el).append(c);
    } else if (p.kind === 'plate') {
      const c = p.f.plates[p.k].el.cloneNode(true);
      $('img', c).loading = 'eager';
      el.append(c);
    }
    const k = p.f && clip();
    if (k && pageOf(k) === n) el.insertAdjacentHTML('beforeend', '<div class="ribbon"></div>');
    return el;
  }
  const pair = (n) => (!two ? [n] : n === 0 ? [null, 0] : n % 2 ? [n, n + 1] : [n - 1, n]);
  const start = (n) => { n = Math.max(0, Math.min(pages.length - 1, n)); return two && n > 0 && n % 2 === 0 ? n - 1 : n; };
  const fill = (el, list) => el.replaceChildren(...list.filter(Boolean));
  const sides = (n) => { const p = pair(n); return two ? [p[0] === null ? null : sheet(p[0], 'l'), sheet(p[1], 'r')] : [sheet(p[0], 'r')]; };

  function chrome() {
    const p = pages[now], end = pair(now).filter((n) => n !== null && pages[n]).at(-1);
    const at = here(), main = at ? pages[pageOf(at)] : pages[end].kind === 'text' ? pages[end] : p;
    app.classList.toggle('pic', pair(now).some((n) => pages[n]?.kind === 'plate'));
    book.classList.toggle('shut-front', two && now === 0);
    book.classList.toggle('shut-back', two && p.kind === 'back');
    const done = now / Math.max(1, pages.length - 1);
    app.style.setProperty('--read', now === 0 ? 0 : 1 + Math.round(done * 7));
    app.style.setProperty('--left', now === 0 || p.kind === 'back' ? 0 : 1 + Math.round((1 - done) * 7));
    range.value = now + 1;
    range.style.setProperty('--done', `${done * 100}%`);
    range.setAttribute('aria-valuetext', `第 ${now + 1} 頁，${main.name}`);
    $('.where').textContent = main.name || '目錄';
    $('.count').textContent = `${now + 1}${end > now ? `–${end + 1}` : ''} / ${pages.length}`;
    $('[data-turn="-1"]').disabled = now === 0;
    $('[data-turn="1"]').disabled = end === pages.length - 1;
    const id = names[main.f?.id] ? main.f.id : null;
    app.querySelectorAll('.scroll').forEach((a) => { a.href = `${id ?? (main.f?.id === 'about' ? 'about' : 'ch01')}.html${id && at?.at ? `#p${at.at}` : ''}`; });
    document.title = id ? `${main.name}｜${BOOK.title}` : BOOK.title;
    const k = clip(), b = $('[data-do="clip"]'), on = !!k && pair(now).includes(pageOf(k));
    b.setAttribute('aria-pressed', on);
    b.disabled = !names[at?.id] && !on;
    $('#contents').querySelectorAll('[data-to]').forEach((el) => el.toggleAttribute('aria-current', el.dataset.to === main.f?.id));
  }
  function show() {
    fill(spread, sides(now));
    for (const g of pages[now].f?.plates ?? []) if (!g.ready) { g.ready = new Image(); g.ready.src = $('img', g.el).src; } // 讀到這一章就先載好，翻到時不會空白
    chrome();
    entrance();
    paint();
  }
  function settle(turned, jumped) { // 位置變了之後才做：網址、書籤、詢問
    const at = pin = here();
    const hash = at ? `#${at.id}${at.at || at.off ? `.${at.at}${at.off ? `.${at.off}` : ''}` : ''}` : pages[now].f?.id === 'toc' || pages[now + 1]?.f?.id === 'toc' ? '#toc' : '';
    // 跳頁留一筆瀏覽紀錄，按「上一頁」回得來；翻頁只更新網址
    if (location.hash !== hash) history[jumped ? 'pushState' : 'replaceState'](null, '', location.pathname + location.search + hash);
    $('#spoken').textContent = `第 ${now + 1} 頁，共 ${pages.length} 頁。${pages[now].name}${pair(now).map((n) => (pages[n]?.kind === 'plate' ? `。插圖：${pages[n].f.plates[pages[n].k].alt}` : '')).join('')}`;
    save();
    const p = pages[now];
    if (slip.dataset.kind === 'ask' && !p.f) { slip.dataset.kind = ''; slip.hidden = true; entrance(); }
    if (can && turned && get('mi-mark') === null && p.kind === 'text' && names[p.f.id] && p.i + 1 > p.f.count * 0.6 && !app.classList.contains('pic')) ask();
  }
  let stride = 0; // 跳到別處之後，連續翻了幾頁
  const goTo = (to, jumped = true) => goto(pageOf(to), to, jumped);
  function goto(n, to, jumped = true) {
    finish();
    stride = 0;
    now = start(n);
    pin = to && flow[to.id] ? to : null;
    show();
    settle(false, jumped);
  }

  // ---- 翻頁 ----
  let running = null;
  const finish = () => { if (running) { const r = running; running = null; r.cancel(); leaf.hidden = true; leaf.replaceChildren(); show(); settle(true); } };
  function turn(d) {
    finish();
    const from = now, to = two ? (d > 0 ? (from === 0 ? 1 : from + 2) : from <= 1 ? 0 : from - 2) : from + d;
    if (to < 0 || to >= pages.length) return;
    if (slip.dataset.kind !== 'ask') slip.hidden = true;
    stride = names[pages[from].f?.id] ? stride + 1 : 0;
    if (calm.matches) { now = to; pin = null; show(); settle(true); return; }
    const a = pair(from), b = pair(to);
    if (two) {
      // 底下先放好翻完會露出來的兩頁，翻的那一張正反面各一頁
      const [low, high] = d > 0 ? [a[0], b[1]] : [b[0], a[1]];
      fill(spread, [low === null ? null : sheet(low, 'l'), sheet(high, 'r')]);
      fill(leaf, d > 0 ? [sheet(a[1], 'r'), sheet(b[0], 'l')] : [sheet(b[1], 'r'), sheet(a[0], 'l')]);
    } else {
      fill(spread, [sheet(Math.max(from, to), 'r')]);
      fill(leaf, [sheet(Math.min(from, to), 'r')]);
    }
    now = to;
    pin = null;
    chrome();
    leaf.hidden = false;
    const open = 'rotateY(0deg)', shut = two ? 'rotateY(-180deg)' : 'rotateY(-105deg)';
    const m = running = leaf.animate({ transform: d > 0 ? [open, shut] : [shut, open] }, { duration: two ? 620 : 420, easing: 'cubic-bezier(.4, .05, .3, 1)', fill: 'both' });
    m.onfinish = () => { if (running === m) finish(); };
  }

  // ---- 書籤：自動記位置要先問過（mi-mark）；自己夾的只有一張（mi-clip） ----
  const clip = () => parse('mi-clip');
  // 只是翻翻目錄、跳去看一眼，不要蓋掉原來的位置：同一章，或連翻三頁以上，才算換地方讀
  const save = (sure) => {
    const p = here(), old = parse('mi-place');
    if (names[p?.id] && get('mi-mark') === 'yes' && (sure === true || !old || old.id === p.id || stride >= 3)) set('mi-place', JSON.stringify({ ...p, name: names[p.id] }));
  };
  function choose(v) { set('mi-mark', v); if (v === 'yes') save(true); else set('mi-place', null); }
  function toggleClip() {
    const k = clip(), p = here();
    if (k && pair(now).includes(pageOf(k))) set('mi-clip', null);
    else if (names[p?.id]) set('mi-clip', JSON.stringify(p));
    finish(); show(); contents();
  }
  const link = (words, fn) => { const b = document.createElement('button'); b.type = 'button'; b.textContent = words; b.onclick = fn; return b; };
  function entrance() { // 封面下方：接著讀
    if (slip.dataset.kind === 'ask' && now !== 0) return;
    slip.dataset.kind = '';
    const auto = parse('mi-place'), k = clip();
    slip.hidden = now !== 0 || !(auto || k);
    if (slip.hidden) return;
    slip.replaceChildren();
    if (auto) slip.append(link(`從上次的地方繼續：${names[auto.id]}`, () => goTo(auto)));
    if (k) slip.append(link('翻到書籤那一頁', () => goTo(k)));
  }
  function ask() {
    if (slip.dataset.kind === 'ask' && !slip.hidden) return;
    slip.dataset.kind = 'ask';
    const words = document.createElement('p');
    words.setAttribute('role', 'status');
    words.textContent = '要幫你記下讀到哪裡嗎？';
    const done = (v, said) => {
      choose(v);
      slip.replaceChildren(words);
      words.textContent = said;
      setTimeout(() => { if (slip.dataset.kind === 'ask') { slip.dataset.kind = ''; slip.hidden = true; entrance(); } }, 2600);
    };
    slip.replaceChildren(words, link('幫我記', () => done('yes', '記下了。下次從封面接著讀。')), link('不用，我自己記', () => done('no', '好。')));
    slip.hidden = false;
  }

  // ---- 目錄、搜尋、版面 ----
  function contents() {
    const k = clip();
    const wrote = get('mi-notes') !== null;
    $('#contents .list').innerHTML = (wrote ? '<button type="button" data-notes><span class="no">筆記本</span><span>你寫給小默的話</span><span class="pg"></span></button>' : '') + (k ? `<button type="button" data-clip><span class="no">書籤</span><span>${esc(names[k.id])}</span><span class="pg">${pageOf(k) + 1}</span></button>` : '')
      + [...items, { id: 'about', label: '', title: '關於本書' }].map((c) => `<button type="button" data-to="${c.id}"><span class="no">${esc(c.label)}</span><span>${esc(c.title)}</span><span class="pg">${flow[c.id].first + 1}</span></button>`).join('');
  }
  let word = '';
  function paint() { // 把找到的字標出來
    if (!window.Highlight || !CSS.highlights) return;
    CSS.highlights.delete('found');
    if (!word) return;
    const hl = new Highlight(), walk = document.createTreeWalker(spread, NodeFilter.SHOW_TEXT), parts = [];
    let n, all = '', was;
    while ((n = walk.nextNode())) { // 人名有自己的標籤，一個詞可能跨過好幾段文字，所以整段接起來找
      const box = n.parentElement.closest('p, li, h1, h2, div');
      if (box !== was) all += '\n';
      was = box;
      parts.push([all.length, n]);
      all += n.data;
    }
    const at = (i) => { const [s, t] = parts.findLast(([from]) => from <= i); return [t, i - s]; };
    for (let i = all.indexOf(word); i >= 0; i = all.indexOf(word, i + word.length)) {
      const r = document.createRange(), [e, k] = at(i + word.length - 1);
      r.setStart(...at(i)); r.setEnd(e, k + 1); hl.add(r);
    }
    CSS.highlights.set('found', hl);
  }
  const MAX = 80;
  function find() {
    const own = (b) => !b.classList.contains('quiz'); // 小默的題目不算書裡的字
    word = $('#search input').value.trim();
    const hits = [];
    let total = 0;
    if (word) for (const c of items) flow[c.id].blocks.forEach((b, at) => {
      if (!own(b)) return;
      const t = b.textContent;
      for (let i = t.indexOf(word); i >= 0; i = t.indexOf(word, i + word.length)) { if (total++ < MAX) hits.push({ id: c.id, at, off: i, t }); }
    });
    $('#search .found').textContent = !word ? '' : !total ? '書裡沒有這個詞。' : total > MAX ? `找到 ${total} 處，先列出前 ${MAX} 處。` : `找到 ${total} 處。`;
    $('#search .list').replaceChildren(...hits.map((h) => {
      const b = link('', () => { $('#search').close(); goTo(h); });
      const s = Math.max(0, h.off - 12), e = h.off + word.length;
      b.innerHTML = `<span>${s ? '…' : ''}${esc(h.t.slice(s, h.off))}<mark>${esc(word)}</mark>${esc(h.t.slice(e, e + 22))}${h.t.length > e + 22 ? '…' : ''}<span class="in">${esc(names[h.id])}</span></span><span class="pg">${pageOf(h) + 1}</span>`;
      return b;
    }));
    paint();
  }
  // Enter 直接去第一個結果。注音選字的 Enter 不算；也不能讓它傳到關掉視窗後拿到焦點的按鈕
  $('#search input').addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || e.isComposing || e.keyCode === 229) return;
    e.preventDefault();
    clearTimeout(wait);
    find();
    $('#search .list button')?.click();
  });
  let wait;
  $('#search input').addEventListener('input', () => { clearTimeout(wait); wait = setTimeout(find, 180); });

  function refit(change) { // 重排之後回到同一個字
    finish();
    const at = here(), was = pages[now];
    change?.();
    layout();
    now = start(at ? pageOf(at) : was?.f ? was.f.pages[Math.min(was.i, was.f.count - 1)] : was?.kind === 'back' ? pages.length - 1 : now);
    show();
  }
  function open(id) {
    const d = $(`#${id}`);
    if (id === 'settings') {
      for (const [n, v] of [['size', root.dataset.size], ['paper', root.dataset.paper], ['mark', get('mi-mark')]]) d.querySelectorAll(`[name=${n}]`).forEach((r) => { r.checked = r.value === v; });
    }
    if (id === 'contents') contents();
    d.showModal();
    if (id === 'contents') d.querySelector('[aria-current]')?.scrollIntoView({ block: 'center' });
  }
  $('#settings').addEventListener('change', ({ target: t }) => {
    if (t.name === 'size') refit(() => { root.dataset.size = t.value; set('mi-size', t.value); });
    if (t.name === 'paper') { root.dataset.paper = t.value; set('mi-paper', t.value); root.dataset.theme = t.value === 'night' ? 'dark' : 'light'; set('mi-theme', root.dataset.theme); }
    if (t.name === 'mark') { choose(t.value); if (slip.dataset.kind === 'ask') { slip.dataset.kind = ''; slip.hidden = true; } entrance(); }
  });

  // ---- 操作 ----
  const acts = {
    close: (b) => b.closest('dialog').close(),
    clip: toggleClip,
    full: () => (document.fullscreenElement ? document.exitFullscreen() : root.requestFullscreen()).catch(() => {}),
  };
  if (!can) { $('[data-do="clip"]').hidden = true; $('#settings [name=mark]').closest('fieldset').hidden = true; }
  if (!document.fullscreenEnabled) $('[data-do="full"]').hidden = true;
  let dragged = false;
  app.addEventListener('click', (e) => {
    const b = e.target.closest('button, a, dialog');
    if (b?.matches('dialog')) { // 點對話框外面就關
      const r = b.getBoundingClientRect();
      if (e.target === b && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) b.close();
      return;
    }
    if (b) {
      const { turn: t, open: o, do: act, go, to } = b.dataset;
      if (t) turn(Number(t));
      else if (o) open(o);
      else if (act) acts[act](b);
      else if (go === 'cover') goto(0);
      else if (to) { $('#contents').close(); goTo({ id: to, at: 0, off: 0 }); }
      else if ('clip' in b.dataset) { $('#contents').close(); goTo(clip()); }
      else if (b.closest('.sheet') && b.hash && flow[b.hash.slice(1)]) { e.preventDefault(); goTo({ id: b.hash.slice(1), at: 0, off: 0 }); }
      return;
    }
    // 點頁面外側翻頁；選字的時候不翻
    if (dragged || !e.target.closest('#book') || String(getSelection())) return;
    const r = book.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, edge = two ? 0.13 : 0.3;
    if (now === 0) turn(1); else if (x > 1 - edge) turn(1); else if (x < edge) turn(-1);
  });
  let from = null;
  stage.addEventListener('pointerdown', () => { dragged = false; });
  stage.addEventListener('touchstart', (e) => { dragged = false; from = e.touches.length === 1 ? e.touches[0] : null; }, { passive: true });
  stage.addEventListener('touchend', (e) => {
    if (!from || String(getSelection())) return;
    const t = e.changedTouches[0], dx = t.clientX - from.clientX, dy = t.clientY - from.clientY;
    from = null;
    if (Math.abs(dx) > 40 && Math.abs(dx) > Math.abs(dy) * 1.5) { dragged = true; turn(dx < 0 ? 1 : -1); }
  });
  addEventListener('keydown', (e) => {
    if (e.ctrlKey || e.metaKey || e.altKey || $('dialog[open]')) return;
    const d = { ArrowRight: 1, PageDown: 1, ArrowLeft: -1, PageUp: -1, ...(e.target === range && { ArrowUp: 1, ArrowDown: -1 }) }[e.key] ?? (e.key === ' ' && !e.target.closest('button, a') ? (e.shiftKey ? -1 : 1) : 0);
    if (d) { e.preventDefault(); turn(d); }
    else if (e.key === 'Home') goto(0);
    else if (e.key === 'End') goto(pages.length - 1);
    else if (e.key === '/') { e.preventDefault(); open('search'); }
  });
  range.addEventListener('input', () => {
    const n = start(range.value - 1);
    range.style.setProperty('--done', `${(n / (pages.length - 1)) * 100}%`);
    tip.hidden = false;
    tip.textContent = `${n + 1}　${pages[n].name}`;
    const x = (range.value - 1) / (pages.length - 1), W = range.clientWidth;
    tip.style.left = `${Math.max(0, Math.min(W - tip.offsetWidth, x * W - tip.offsetWidth / 2))}px`;
  });
  range.addEventListener('change', () => { tip.hidden = true; goto(range.value - 1); });
  range.addEventListener('blur', () => { tip.hidden = true; });

  const fromHash = () => {
    const m = /^#(ch\d\d|x\d\d|toc|about)(?:\.(\d+))?(?:\.(\d+))?$/.exec(location.hash);
    return m && flow[m[1]] ? { id: m[1], at: Number(m[2] ?? 0), off: Number(m[3] ?? 0) } : null;
  };
  addEventListener('hashchange', () => { const to = fromHash(); if (to) goTo(to, false); else if (!location.hash) goto(0, null, false); });
  addEventListener('pagehide', () => save());
  let sized, was = '';
  new ResizeObserver(() => {
    const s = `${stage.clientWidth}x${stage.clientHeight}`;
    if (!was || s === was) { was = s; return; }
    was = s;
    clearTimeout(sized);
    sized = setTimeout(() => refit(), 120);
  }).observe(stage);

  // 先用系統字型排一次，字型到了再排一次
  const first = fromHash();
  layout();
  now = start(first ? pageOf(first) : 0);
  pin = first;
  show();
  const face = getComputedStyle(gauge).fontFamily;
  Promise.all([document.fonts.load(`18px ${face}`, '零'), document.fonts.load(`700 18px ${face}`, '零')]).then(() => {
    refit();
    settle();
    app.dataset.ready = '1';
    document.fonts.addEventListener?.('loadingdone', () => refit());
  });
  }
})();
