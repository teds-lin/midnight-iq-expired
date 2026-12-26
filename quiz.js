// 每一篇讀完，小默問你一題。翻頁版和捲動版共用。
(() => {
  const Q = window.QUIZ;
  if (!Q || typeof HTMLDialogElement !== 'function') return;
  const get = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const can = (() => { try { localStorage.setItem('mi-try', '1'); localStorage.removeItem('mi-try'); return true; } catch { return false; } })();
  const set = (k, v) => { try { v === null ? localStorage.removeItem(k) : localStorage.setItem(k, v); } catch {} };
  const ids = Object.keys(Q.items), has = (id) => Object.hasOwn(Q.items, id);
  const el = (tag, words, cls) => { const e = document.createElement(tag); if (words) e.textContent = words; if (cls) e.className = cls; return e; };
  const btn = (words, fn, cls) => { const b = el('button', words, cls); b.type = 'button'; b.onclick = fn; return b; };

  // ---- 筆記本：讀者自己按了「幫我記下來」才存，只在這個瀏覽器 ----
  const notes = () => {
    try {
      const n = JSON.parse(get('mi-notes'));
      return Array.isArray(n) ? n.filter((x) => x && has(x.id) && Array.isArray(x.talk) && x.talk.length && x.talk.every((t) => typeof t === 'string')).sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id)) : [];
    } catch { return []; }
  };
  const keep = (id, talk) => { const n = notes().filter((x) => x.id !== id); if (talk) n.push({ id, talk }); set('mi-notes', n.length ? JSON.stringify(n) : null); };

  // ---- 視窗 ----
  const box = el('dialog', '', 'quiz-box'), book = el('dialog', '', 'quiz-box');
  box.id = 'quiz'; book.id = 'notes';
  box.setAttribute('aria-label', '小默'); book.setAttribute('aria-label', '筆記本');
  (document.getElementById('app') ?? document.body).append(box, book);
  for (const d of [box, book]) d.addEventListener('click', (e) => { // 點視窗外面就關
    const r = d.getBoundingClientRect();
    if (e.target === d && (e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom)) d.close();
  });
  const head = (words, ...extra) => { const h = el('div', '', 'head'), t = el('h2', words), s = el('span'); t.tabIndex = -1; s.append(...extra, btn('關閉', () => h.closest('dialog').close())); h.append(t, s); return h; };

  const talks = {}; // 這次打開網頁聊過的；關掉視窗再打開還在
  let now = null, cloud = null; // cloud：剩下的額度（百分比）
  const mode = () => (!Q.api ? 'local' : get('mi-cloud') ?? chosen);
  let chosen = null;
  let cut = 0; // 雲端額度用完了，到這個時間以前不再連線（台灣早上八點＝UTC 零點重算）

  function show(id) {
    now = id;
    talks[id] ??= { talk: notes().find((n) => n.id === id)?.talk.slice() ?? [], by: [], draft: '', wait: false };
    draw();
    if (!box.open) box.showModal();
    const t = box.querySelector('textarea');
    if (t && matchMedia('(pointer: fine)').matches) t.focus(); else box.querySelector('h2').focus();
  }

  const over = (t) => t.talk.length >= Q.turns * 2 || t.end;
  function draw() {
    const id = now, t = talks[id], it = Q.items[id], m = mode();
    const log = el('div', '', 'talk');
    log.setAttribute('role', 'log');
    const line = (who, words, why) => {
      if (why === Q.say.cut.why) { // 斷線的通知和真正的原因只在第一次出現，要緊跟著那一句，手機上才不會被擠到看不見
        if (log.querySelector('.notice')) why = '';
        else { const n = el('aside', '', 'notice'); n.setAttribute('aria-label', '系統通知'); n.append(...Q.say.cut.notice.map((x) => el('p', x))); log.append(n); }
      }
      const p = el('p', '', who); p.append(el('b', who === 'mo' ? '小默' : '你'), el('span', words)); if (why) p.append(el('small', why)); log.append(p); };
    line('mo', it.q);
    t.talk.forEach((s, i) => line(i % 2 ? 'mo' : 'me', s, t.by[i]));
    if (t.wait) line('mo', '……');
    const foot = el('div', '', 'reply');
    if (m === null) {
      foot.append(el('p', '我連上雲端比較會聊。你寫的字會送到 Cloudflare 的 AI 模型，請它回一句；你請我記下的話，之後也會一起送。網站不會留著。別寫真名、電話和地址。我是 AI，會說錯。', 'fine'));
      const pick = (v) => { chosen = v; set('mi-cloud', v); show(id); };
      const r = el('p', '', 'row');
      r.append(btn('好，連上雲端', () => pick('cloud'), 'main'), btn('不要送出去，用本地的', () => pick('local')));
      foot.append(r, el('p', '本地的我只會說寫好的那幾句。', 'small'));
    } else {
      if (!over(t)) {
        const f = el('form'), a = el('textarea');
        a.rows = 2; a.maxLength = 200; a.value = t.draft; a.disabled = t.wait;
        a.setAttribute('aria-label', '回答小默'); a.placeholder = '寫給小默';
        a.oninput = () => { t.draft = a.value; };
        // 注音選字的 Enter 不能當成送出
        a.onkeydown = (e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing && e.keyCode !== 229) { e.preventDefault(); f.requestSubmit(); } };
        const b = el('button', '送出', 'main'); b.disabled = t.wait;
        f.append(a, b);
        f.onsubmit = (e) => { e.preventDefault(); const s = a.value.trim(); if (s && !t.wait) send(id, s); };
        foot.append(f);
      }
      const r = el('p', '', 'row');
      if (can && t.talk.length > 1 && !t.wait) {
        const kept = notes().some((n) => n.id === id);
        r.append(kept ? el('span', '記在筆記本裡了。', 'small') : btn('幫我記下來', () => { keep(id, t.talk); draw(); box.querySelector('h2').focus(); }));
      }
      const next = ids[ids.indexOf(id) + 1];
      if (over(t) && next) r.append(btn('翻到下一篇', () => { box.close(); if (document.getElementById('app') && !document.getElementById('app').hidden) location.hash = `#${next}`; else location.href = `${next}.html`; }, 'main'));
      if (r.childNodes.length) foot.append(r);
      const s = el('p', '', 'small');
      if (!Q.api) s.textContent = '這是本地的小默，只會說寫好的那幾句。你寫的字不會送出去。';
      else {
        s.append(el('span', m === 'cloud' && Date.now() < cut ? '現在是本地的小默。' : m === 'cloud' ? `雲端的小默，由 AI 回覆。${cloud === null ? '' : `今天的雲端額度剩 ${cloud}%。`}` : '本地的小默。你寫的字不會送出去。'), btn(m === 'cloud' ? '改用本地的' : '連上雲端', () => { if (t.wait) return; if (m === 'cloud') { chosen = 'local'; set('mi-cloud', 'local'); } else { chosen = null; set('mi-cloud', null); } show(id); }));
      }
      foot.append(s);
    }
    const extra = notes().length ? [btn('筆記本', () => { box.close(); openNotes(); })] : [];
    box.replaceChildren(head('小默', ...extra), el('p', it.name, 'from'), log, foot);
    log.lastChild.scrollIntoView({ block: 'nearest' });
  }

  const pick = (list, n) => list[n % list.length];
  function local(id, t, off) { // 本地的小默：寫好的幾句。t.talk 的最後一句是讀者剛說的
    const said = t.talk.at(-1), turn = (t.talk.length + 1) / 2, it = Q.items[id];
    const mine = t.talk.filter((_, i) => i % 2), S = off ? Q.say.cut : Q.say, used = (s) => mine.some((m) => m.includes(s));
    if (/[？?]\s*$|是誰$|什麼意思$/.test(said) && !used(S.ask)) return S.ask;
    const rest = it.more.filter((s) => !used(s));
    if (turn < Q.turns && /^(沒有?|無|不知道|不記得|忘了|想不(到|起來|出來)|沒想過|不想說)[^，]{0,4}$/.test(said)) { const s = S.no.find((x) => !used(x)); if (s) return s; }
    if (turn < Q.turns && rest.length) return off && !t.by.includes(S.why) ? S.first + rest[0] : rest[0];
    t.end = true;
    return id === ids.at(-1) ? S.last : off ? S.end : pick(S.end, ids.indexOf(id));
  }
  const WHY = { quota: Q.say.cut.why, person: '你今天聊得夠多了，早上八點以後雲端再接給你。這句是本地的小默說的。' };

  async function send(id, words) {
    const t = talks[id];
    t.talk.push(words); t.draft = ''; t.wait = true;
    draw();
    const help = Q.crisis.find(([re]) => new RegExp(re).test(words))?.[1];
    let say = help, why = '';
    if (!say && mode() === 'cloud' && Date.now() < cut) why = Q.say.cut.why;
    else if (!say && mode() === 'cloud') {
      const stop = new AbortController(), timer = setTimeout(() => stop.abort(), 32000);
      try {
        const past = notes().filter((n) => ids.indexOf(n.id) < ids.indexOf(id)).slice(-3).map((n) => ({ id: n.id, me: n.talk[0] }));
        const r = await (await fetch(Q.api, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id, talk: t.talk, notes: past }), signal: stop.signal })).json();
        if (Number.isFinite(r.left)) cloud = r.left;
        if (typeof r.say === 'string' && r.say) say = r.say; else why = WHY[r.off] ?? '雲端沒有回應，這句是本地的小默說的。';
      } catch { why = '雲端沒有回應，這句是本地的小默說的。'; }
      clearTimeout(timer);
      if (why === Q.say.cut.why) cut = (Math.floor(Date.now() / 864e5) + 1) * 864e5;
    }
    say ??= local(id, t, why === Q.say.cut.why);
    t.talk.push(say); t.by[t.talk.length - 1] = why; t.wait = false;
    if (notes().some((n) => n.id === id)) keep(id, t.talk);
    if (now === id && box.open) { draw(); if (matchMedia('(pointer: fine)').matches) box.querySelector('textarea')?.focus(); }
  }

  function openNotes() {
    const all = notes(), list = el('div', '', 'list');
    for (const n of all) {
      const s = el('section');
      s.append(el('h3', Q.items[n.id].name), el('p', Q.items[n.id].q, 'mo'));
      n.talk.forEach((x, i) => s.append(el('p', x, i % 2 ? 'mo' : 'me')));
      let sure = false;
      s.append(btn('擦掉', (e) => { if (!sure) { sure = true; e.target.textContent = '真的擦掉？'; return; } keep(n.id, null); delete talks[n.id]; openNotes(); }));
      list.append(s);
    }
    if (!all.length) list.append(el('p', '還沒有寫東西。每一篇的最後面，小默會問你一題。', 'fine'));
    const copy = btn('全部複製', async () => {
      const text = all.map((n) => [Q.items[n.id].name, `小默：${Q.items[n.id].q}`, ...n.talk.map((x, i) => `${i % 2 ? '小默' : '我'}：${x}`)].join('\n')).join('\n\n');
      try { await navigator.clipboard.writeText(text); copy.textContent = '複製好了'; } catch { copy.textContent = '複製不了，請自己選取'; }
    });
    book.replaceChildren(head('筆記本', ...(all.length ? [copy] : [])), el('p', '這些只存在你的瀏覽器裡。', 'from'), list);
    if (!book.open) book.showModal();
    book.querySelector('h2').focus();
  }

  document.addEventListener('click', (e) => {
    const b = e.target.closest?.('[data-quiz], [data-notes]');
    if (!b) return;
    if ('notes' in b.dataset) { b.closest('dialog')?.close(); openNotes(); } else if (has(b.dataset.quiz)) show(b.dataset.quiz);
  });
})();
