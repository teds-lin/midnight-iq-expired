(() => {
  const root = document.documentElement;
  const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const set = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
  const $ = (s) => document.querySelector(s);

  // 字級與深淺色
  const tools = $('.tools');
  if (tools) tools.hidden = false;
  const act = {
    smaller: () => size(-1),
    larger: () => size(1),
    theme: () => {
      const dark = root.dataset.theme ? root.dataset.theme === 'dark' : matchMedia('(prefers-color-scheme: dark)').matches;
      root.dataset.theme = dark ? 'light' : 'dark';
      set('mi-theme', root.dataset.theme);
    },
    'mark-toggle': () => { choose(get('mi-mark') === 'yes' ? 'no' : 'yes'); setting(); },
  };
  function size(d) {
    const at = topBlock();
    root.dataset.size = Math.min(3, Math.max(0, Number(root.dataset.size ?? 1) + d));
    set('mi-size', root.dataset.size);
    if (at > 0) blocks[at].scrollIntoView();
  }
  document.addEventListener('click', (e) => {
    const b = e.target.closest('[data-act]');
    if (b && act[b.dataset.act]) act[b.dataset.act]();
  });

  // 書籤：問過才記。mi-mark = yes / no；mi-place = 篇名與段落
  const text = $('#text[data-id]');
  const blocks = text ? [...text.querySelectorAll('.body > :not(.plate)'), ...text.querySelectorAll('.body > .plate')] : []; // 插圖編在最後，和翻頁書一致
  function topBlock() {
    if (scrollY < 40) return 0;
    const i = blocks.findIndex((b) => b.getBoundingClientRect().bottom > 8);
    return i < 0 ? blocks.length - 1 : i;
  }
  let old = null;
  try { old = JSON.parse(get('mi-place')); } catch {}
  // 只是點進來看一眼，不要蓋掉別章的位置：同一章，或捲過兩個畫面以上，才算換地方讀
  const save = (sure) => {
    if (text && get('mi-mark') === 'yes' && (sure === true || !old?.id || old.id === text.dataset.id || (begin !== null && Math.abs(scrollY - begin) > innerHeight * 2))) {
      old = { id: text.dataset.id, name: text.dataset.name, at: topBlock() };
      set('mi-place', JSON.stringify(old));
    }
  };
  function choose(v) {
    set('mi-mark', v);
    if (v === 'yes') save(true); else set('mi-place', null);
  }
  function setting() {
    const box = $('.mark-setting');
    if (!box) return;
    const yes = get('mi-mark') === 'yes';
    box.hidden = false;
    box.querySelector('span').textContent = yes ? '現在：幫你記著。' : '現在：沒有幫你記。';
    box.querySelector('button').textContent = yes ? '不用了，我自己記' : '幫我記';
  }
  setting();

  if (!text) return;

  // 從翻頁書過來：先捲到同一段
  const from = /^#p(\d+)$/.exec(location.hash), target = from && blocks[from[1]];
  if (target) {
    history.scrollRestoration = 'manual';
    target.scrollIntoView();
    document.fonts?.ready.then(() => { if (!touched) target.scrollIntoView(); });
  }
  let touched = false, begin = null;
  for (const e of ['wheel', 'touchstart', 'keydown', 'pointerdown']) addEventListener(e, () => { touched = true; }, { passive: true });
  // 回翻頁書時帶著現在這一段
  const home = $('.home');
  home.addEventListener('click', () => { const at = topBlock(); home.href = `index.html#${text.dataset.id}${at ? `.${at}` : ''}`; });

  let timer;
  const half = () => scrollY + innerHeight > text.offsetTop + text.offsetHeight * 0.6;
  const onScroll = () => {
    clearTimeout(timer);
    begin ??= scrollY;
    timer = setTimeout(save, 300);
    if (get('mi-mark') === null && !$('.ask') && half()) ask();
  };
  addEventListener('scroll', onScroll, { passive: true });
  addEventListener('pagehide', () => save());

  function ask() {
    const box = document.createElement('section');
    box.className = 'ask';
    box.setAttribute('aria-label', '書籤');
    box.innerHTML = '<div><p>要幫你記下讀到哪裡嗎？</p><button type="button">幫我記</button><button type="button">不用，我自己記</button></div>';
    const [yes, no] = box.querySelectorAll('button');
    const done = (v, words) => { choose(v); box.firstChild.innerHTML = ''; const p = document.createElement('p'); p.setAttribute('role', 'status'); p.textContent = words; box.firstChild.append(p); };
    yes.onclick = () => done('yes', '記下了。下次從首頁接著讀。');
    no.onclick = () => done('no', '好。');
    text.after(box);
  }
})();
