// GIF picker: category grid, trending, search with endless scrolling, and saved favourites (stored on the server).
window.Gifs = (() => {
  const PAGE = 24;
  const STAR = '<svg viewBox="0 0 24 24"><path d="M12 2.8l2.8 5.7 6.3.9-4.6 4.4 1.1 6.3L12 17.1l-5.6 3 1.1-6.3L2.9 9.4l6.3-.9z"/></svg>';
  const BACK = '<svg viewBox="0 0 24 24" fill="currentColor"><path d="M15.7 5.3a1 1 0 0 1 0 1.4L10.4 12l5.3 5.3a1 1 0 0 1-1.4 1.4l-6-6a1 1 0 0 1 0-1.4l6-6a1 1 0 0 1 1.4 0"/></svg>';
  // Fallback categories (used if the GIPHY categories call fails); previews fill in from cache.
  const FALLBACK = ['Happy', 'Sad', 'Love', 'LOL', 'Wow', 'Yes', 'No', 'Dance', 'Thank You', 'Hello', 'Bye', 'Angry', 'Facepalm', 'Celebrate', 'Sleepy', 'Hungry', 'Gaming', 'Football', 'Cat', 'Dog'];
  let view = null, el = null;

  const key = () => S.config.giphy;
  const isFav = url => (S.favs || []).some(f => f.url === url);
  const toItem = g => ({
    url: g.images.downsized_medium?.url || g.images.original.url,
    preview: g.images.fixed_width.webp || g.images.fixed_width.url,
    w: +g.images.fixed_width.width, h: +g.images.fixed_width.height,
  });

  async function giphy(path, params) {
    const q = new URLSearchParams({ api_key: key(), rating: 'pg-13', ...params });
    const r = await fetch(`https://api.giphy.com/v1/gifs/${path}?${q}`);
    if (r.status === 429) throw new Error('GIF search is resting for a bit (hourly limit). Try again soon.');
    if (!r.ok) throw new Error("Couldn't load GIFs");
    return r.json();
  }

  async function categories() {
    const cached = JSON.parse(localStorage.gifCats || 'null');
    if (cached && Date.now() - cached.t < 24 * 3600e3) return cached.list;
    try {
      const j = await giphy('categories', {});
      const list = j.data.slice(0, 24).map(c => ({ name: c.name, q: c.name, preview: c.gif?.images?.fixed_width?.webp || c.gif?.images?.fixed_width?.url || '' }));
      localStorage.gifCats = JSON.stringify({ t: Date.now(), list });
      return list;
    } catch { return FALLBACK.map(n => ({ name: n, q: n, preview: '' })); }
  }

  function sendGif(item) {
    send({ t: 'send', channel: S.cid, text: '', gif: item.url, reply: S.replyTo?.id || 0 });
    setReply(null); closePop();
  }
  function toggleFav(item, btn) {
    send({ t: 'fav_gif', ...item });
    btn?.classList.toggle('on'); // optimistic; the server answer re-syncs
  }

  function gifCell(item) {
    const c = h('div', 'gcell');
    c.style.aspectRatio = `${item.w || 200}/${item.h || 150}`;
    const img = h('img'); img.loading = 'lazy'; img.src = item.preview || item.url; img.alt = 'GIF';
    const fav = h('button', 'gstar' + (isFav(item.url) ? ' on' : ''), STAR);
    fav.title = 'Favorite'; fav.onclick = e => { e.stopPropagation(); toggleFav(item, fav); };
    c.append(img, fav);
    c.onclick = () => sendGif(item);
    return c;
  }

  // ---------- views ----------
  async function home() {
    view = { kind: 'home' };
    const body = el.querySelector('.gbody'); body.innerHTML = ''; body.onscroll = null;
    setHeader(null);
    const grid = h('div', 'cat-grid'); body.append(grid);
    const tile = (label, preview, onClick, cls = '') => {
      const t = h('button', 'cat-tile ' + cls, `${preview ? `<img loading="lazy" src="${esc(preview)}" alt="">` : ''}<span>${label}</span>`);
      t.onclick = onClick; grid.append(t); return t;
    };
    const favs = S.favs || [];
    tile(`${STAR}Favorites`, favs[0]?.preview, () => favorites(), 'fav');
    const trendTile = tile('📈 Trending GIFs', '', () => results('Trending GIFs', null), 'trend');
    for (const c of await categories()) tile(esc(c.name), c.preview, () => results(c.name, c.q));
    if (!localStorage.gifTrendPrev) {
      giphy('trending', { limit: 1 }).then(j => { const p = j.data[0] && toItem(j.data[0]).preview; if (p) { localStorage.gifTrendPrev = p; trendTile.insertAdjacentHTML('afterbegin', `<img src="${esc(p)}" alt="">`); } }).catch(() => { });
    } else trendTile.insertAdjacentHTML('afterbegin', `<img src="${esc(localStorage.gifTrendPrev)}" alt="">`);
  }

  function favorites() {
    view = { kind: 'favs' };
    setHeader('Favorites');
    const body = el.querySelector('.gbody'); body.innerHTML = ''; body.onscroll = null;
    const favs = S.favs || [];
    if (!favs.length) {
      body.innerHTML = `<div class="g-empty">${STAR}<b>No favorites yet</b><span>Hover any GIF and tap the star to save it here. Favorites follow your account to every device.</span></div>`;
      return;
    }
    const cols = masonry(body);
    favs.forEach(f => cols.add(gifCell(f)));
  }

  function results(title, q) {
    view = { kind: 'results', q, offset: 0, loading: false, done: false };
    setHeader(title);
    const body = el.querySelector('.gbody'); body.innerHTML = '';
    const cols = masonry(body);
    const more = h('div', 'g-more', '<i class="spin"></i>'); body.append(more);
    const v = view;
    const load = async () => {
      if (v.loading || v.done || view !== v) return;
      v.loading = true;
      try {
        const j = await giphy(q ? 'search' : 'trending', { limit: PAGE, offset: v.offset, ...(q ? { q } : {}) });
        if (view !== v) return;
        j.data.forEach(g => cols.add(gifCell(toItem(g))));
        v.offset += j.data.length;
        if (!j.data.length || v.offset >= (j.pagination?.total_count ?? Infinity) || v.offset >= 4900) { v.done = true; more.innerHTML = v.offset ? "That's all of them" : 'No GIFs found'; }
      } catch (err) { more.textContent = err.message; v.done = true; }
      v.loading = false;
      if (!v.done && body.scrollHeight <= body.clientHeight + 300) load(); // fill the first screen
    };
    body.onscroll = () => { if (body.scrollTop + body.clientHeight > body.scrollHeight - 500) load(); };
    load();
  }

  // two-column masonry that keeps columns balanced as items stream in
  function masonry(body) {
    const wrap = h('div', 'masonry'), a = h('div', 'mcol'), b = h('div', 'mcol'); wrap.append(a, b); body.append(wrap);
    const hgt = [0, 0];
    return { add(cell) { const r = parseFloat(cell.style.aspectRatio.split('/')[1]) / parseFloat(cell.style.aspectRatio.split('/')[0]) || .75; const i = hgt[0] <= hgt[1] ? 0 : 1; (i ? b : a).append(cell); hgt[i] += r; } };
  }

  function setHeader(title) {
    const head = el.querySelector('.ghead'), input = head.querySelector('input'), back = head.querySelector('.gback'), t = head.querySelector('.gtitle');
    back.hidden = !title; t.hidden = !title; input.hidden = !!title && view.kind !== 'results' ? true : false;
    if (title) { t.textContent = title; input.hidden = true; } else { input.hidden = false; input.focus(); }
  }

  function open(anchor) {
    if (S.popAnchor === anchor) return closePop();
    el = h('div', 'gif-pop2');
    if (!key()) {
      el.innerHTML = `<div class="ghead"><input placeholder="Paste a GIF link (https://…gif)"></div><div class="gbody"><div class="g-empty"><b>GIF search is off</b><span>This server has no GIPHY key yet. You can still paste any GIF link and press Enter.</span></div></div>`;
      const q = el.querySelector('input');
      q.onkeydown = ev => { if (ev.key === 'Enter' && /^https:\/\//.test(q.value.trim())) sendGif({ url: q.value.trim() }); };
      openPop(anchor, el); q.focus(); return;
    }
    el.innerHTML = `<div class="ghead"><button class="gback" hidden title="Back">${BACK}</button><span class="gtitle" hidden></span><input placeholder="Search GIPHY"></div><div class="gbody"></div><div class="gfoot">Powered by GIPHY</div>`;
    const input = el.querySelector('input');
    let tm;
    input.oninput = () => {
      clearTimeout(tm);
      tm = setTimeout(() => {
        const q = input.value.trim();
        if (!q) return home();
        results(null, q); el.querySelector('.ghead input').hidden = false; el.querySelector('.gback').hidden = false;
      }, 350);
    };
    el.querySelector('.gback').onclick = () => { input.value = ''; home(); };
    openPop(anchor, el);
    home();
  }

  $('#gif-btn').onclick = e => open(e.currentTarget);

  return {
    favsChanged() {
      if (!el || $('#pop').hidden || !el.isConnected) return;
      if (view?.kind === 'favs') favorites();
      el.querySelectorAll('.gcell').forEach(c => { const img = c.querySelector('img'); const fav = c.querySelector('.gstar'); const item = (S.favs || []).find(f => f.preview === img.getAttribute('src') || f.url === img.getAttribute('src')); fav.classList.toggle('on', !!item); });
    },
  };
})();

// add a favourite straight from a GIF already in the chat (right-click it)
document.addEventListener('contextmenu', e => {
  const img = e.target.closest?.('.msg img.gif');
  if (!img || !S.config.giphy && !img.src.startsWith('https://')) return;
  e.preventDefault();
  const saved = (S.favs || []).some(f => f.url === img.src);
  const box = h('div', 'menu-pop');
  const b = h('button', '', saved ? '★ Remove from Favorites' : '☆ Add to Favorites');
  b.onclick = () => { send({ t: 'fav_gif', url: img.src, preview: img.src, w: img.naturalWidth, h: img.naturalHeight }); closePop(); toast(saved ? 'Removed from favorites' : 'Saved to favorites'); };
  box.append(b);
  openPop(img, box, 'right');
});
