/* Ghép Mảnh — giao diện: kéo thả, xoay/lật, cắt, túi mảnh thừa, chọn màn, bộ sưu tập. */
(function () {
  'use strict';
  const GM = window.GM;
  const $ = (s) => document.querySelector(s);
  const PAL = ['#f4b6a6', '#f7d489', '#bfe2b3', '#a8dbd0', '#b4cdf1', '#d2bef0', '#f3b9d1', '#e9c9a2', '#bfe0ea', '#d8e3a5'];
  const FILL = '#ddd5c7';
  const SAVE_KEY = 'ghepmanh.v1';

  // ---------- Biểu tượng (SVG nét mảnh) ----------
  const svg = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}${extra}</svg>`;
  const IC = {
    back: svg('<path d="M15 5l-7 7 7 7"/>'),
    rot: svg('<path d="M20 11a8 8 0 1 0-2.3 5.7"/><path d="M20 4v7h-7"/>'),
    flip: svg('<path d="M12 3v18"/><path d="M8 7l-5 5 5 5z"/><path d="M16 7l5 5-5 5z"/>'),
    cut: svg('<circle cx="6" cy="6" r="3"/><circle cx="6" cy="18" r="3"/><path d="M8.5 8l11.500 9M8.500 16L20 7"/>'),
    plus: svg('<rect x="4" y="4" width="16" height="16" rx="4"/><path d="M12 8v8M8 12h8"/>'),
    undo: svg('<path d="M9 7L4 12l5 5"/><path d="M4 12h10a6 6 0 0 1 0 12"/>'),
    reset: svg('<path d="M4 4v6h6"/><path d="M4 10a8 8 0 1 1 2 6"/>'),
    sound: svg('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M16.500 8.500a5 5 0 0 1 0 7"/>'),
    mute: svg('<path d="M4 9v6h4l5 4V5L8 9z"/><path d="M17 9l5 6M22 9l-5 6"/>'),
    lock: svg('<rect x="5" y="11" width="14" height="10" rx="3"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
    grid: svg('<rect x="3" y="3" width="7" height="7" rx="2"/><rect x="14" y="3" width="7" height="7" rx="2"/><rect x="3" y="14" width="7" height="7" rx="2"/><rect x="14" y="14" width="7" height="7" rx="2"/>'),
    help: svg('<circle cx="12" cy="12" r="9"/><path d="M9.500 9.500a2.500 2.500 0 1 1 3.500 2.300c-.7.4-1 1-1 1.700"/><path d="M12 17h.01"/>'),
    bag: svg('<path d="M5 8h14l-1 12H6z"/><path d="M9 8V6a3 3 0 0 1 6 0v2"/>'),
  };
  const STAR = (on) => `<svg class="star ${on ? 'on' : ''}" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.500l2.900 6 6.600.9-4.800 4.600 1.200 6.500L12 17.400l-5.900 3.100 1.200-6.500L2.500 9.400l6.600-.9z"/></svg>`;
  const stars = (n) => `<span class="stars">${STAR(n >= 1)}${STAR(n >= 2)}${STAR(n >= 3)}</span>`;

  // ---------- Lưu tiến độ ----------
  function loadSave() {
    try { const s = JSON.parse(localStorage.getItem(SAVE_KEY)); if (s && s.stars) return Object.assign({ stars: {}, bag: [], seen: [], mute: false }, s); } catch (e) { /* bỏ qua */ }
    return { stars: {}, bag: [], seen: [], mute: false };
  }
  let save = loadSave();
  const persist = () => { try { localStorage.setItem(SAVE_KEY, JSON.stringify(save)); } catch (e) { /* bỏ qua */ } };
  const done = (i) => !!save.stars[i];
  const unlocked = (i) => i === 0 || done(i - 1);
  const doneCount = () => Object.keys(save.stars).length;

  // ---------- Âm thanh nhẹ ----------
  let actx = null;
  function tone(freq, dur, delay = 0, vol = 0.05, type = 'sine') {
    if (save.mute) return;
    try {
      actx = actx || new (window.AudioContext || window.webkitAudioContext)();
      const o = actx.createOscillator(), g = actx.createGain(), t = actx.currentTime + delay;
      o.type = type; o.frequency.value = freq;
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.015); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
      o.connect(g); g.connect(actx.destination); o.start(t); o.stop(t + dur + 0.02);
    } catch (e) { /* không có âm thanh cũng không sao */ }
  }
  const sfx = {
    pick: () => tone(520, 0.08), place: () => { tone(440, 0.12); tone(660, 0.14, 0.05); }, back: () => tone(300, 0.1),
    bad: () => tone(190, 0.16, 0, 0.05, 'triangle'), turn: () => tone(600, 0.06), cut: () => { tone(880, 0.05); tone(700, 0.07, 0.06); },
    win: () => [523, 659, 784, 1047].forEach((f, i) => tone(f, 0.35, i * 0.11, 0.06)),
  };

  // ---------- Trạng thái ----------
  let S = null;        // màn đang chơi
  let CS = 56;         // cỡ ô trên bảng (px)
  let drag = null;
  let view = 'home';

  function show(v) {
    view = v;
    for (const id of ['home', 'play', 'gallery']) $('#' + id).classList.toggle('hidden', id !== v);
    $('#backBtn').classList.toggle('hidden', v === 'home');
    $('#starsNow').classList.toggle('hidden', v !== 'play');
    $('#title').textContent = v === 'play' ? `Màn ${S.idx + 1}` : v === 'gallery' ? 'Bộ sưu tập' : 'Ghép Mảnh';
    window.scrollTo(0, 0);
  }

  function startLevel(idx) {
    const L = GM.genLevel(idx);
    let id = 0;
    const pieces = [];
    L.tray.forEach((cells, i) => pieces.push({ id: ++id, cells, color: PAL[i % PAL.length], src: 'level', at: null }));
    save.bag.forEach((cells, i) => pieces.push({ id: ++id, cells, color: PAL[(i + 5) % PAL.length], src: 'bag', at: null }));
    S = { idx, L, open: new Set(L.open), pieces, nextId: id, cuts: 0, fillers: 0, undo: [], sel: null, scissor: false, won: false };
    show('play');
    render();
  }

  const snap = () => { S.undo.push(JSON.stringify({ pieces: S.pieces, cuts: S.cuts, fillers: S.fillers, nextId: S.nextId })); if (S.undo.length > 120) S.undo.shift(); };
  function undo() {
    if (!S || S.won || !S.undo.length) return;
    Object.assign(S, JSON.parse(S.undo.pop()));
    S.sel = null; sfx.back(); render();
  }
  const pieceById = (id) => S.pieces.find((p) => p.id === id);
  function occupied(exceptId) {
    const m = new Map();
    for (const p of S.pieces) if (p.at && p.id !== exceptId) for (const [x, y] of p.cells) m.set(GM.K(x + p.at.x, y + p.at.y), p.id);
    return m;
  }
  function fits(p, cx, cy) {
    const occ = occupied(p.id);
    return p.cells.every(([x, y]) => { const k = GM.K(x + cx, y + cy); return S.open.has(k) && !occ.has(k); });
  }
  const starsNow = () => GM.starsFor(S.L.par, S.cuts, S.fillers);

  // ---------- Vẽ ----------
  function pieceHtml(p, cs, cls = '', style = '') {
    const set = new Set(p.cells.map((c) => c[0] + ',' + c[1]));
    const has = (x, y) => set.has(x + ',' + y);
    const { w, h } = GM.size(p.cells);
    const r = Math.round(cs * 0.3);
    const cells = p.cells.map(([x, y]) => {
      const u = has(x, y - 1), d = has(x, y + 1), l = has(x - 1, y), ri = has(x + 1, y);
      const rad = [!u && !l, !u && !ri, !d && !ri, !d && !l].map((b) => (b ? r + 'px' : '0')).join(' ');
      return `<i style="left:${x * cs}px;top:${y * cs}px;width:${cs}px;height:${cs}px;border-radius:${rad}"></i>`;
    }).join('');
    return `<div class="piece ${cls} ${p.src}" data-id="${p.id}" data-cs="${cs}" style="width:${w * cs}px;height:${h * cs}px;--c:${p.color};${style}">${cells}</div>`;
  }

  function computeCS() {
    const n = S.L.n;
    const availW = Math.min(window.innerWidth - 28, 520);
    const availH = Math.max(220, window.innerHeight - 370);
    CS = Math.max(34, Math.floor(Math.min(availW / n, availH / n, 78)));
  }

  function render() {
    if (!S) return;
    computeCS();
    const n = S.L.n;
    const b = $('#board');
    b.style.width = b.style.height = n * CS + 'px';
    let html = '';
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      const k = GM.K(x, y);
      html += `<div class="cell ${S.open.has(k) ? '' : 'hole'}" data-k="${k}" style="left:${x * CS}px;top:${y * CS}px;width:${CS}px;height:${CS}px"></div>`;
    }
    for (const p of S.pieces) if (p.at) html += pieceHtml(p, CS, 'on-board' + (S.won ? ' won' : ''), `left:${p.at.x * CS}px;top:${p.at.y * CS}px;`);
    b.innerHTML = html;

    const ts = Math.max(22, Math.round(CS * 0.58));
    const slot = (p) => `<div class="slot ${S.sel === p.id ? 'sel' : ''} ${S.scissor && p.cells.length > 1 ? 'cuttable' : ''}">${pieceHtml(p, ts)}</div>`;
    const free = S.pieces.filter((p) => !p.at && !(drag && drag.moved && drag.piece.id === p.id));
    const lv = free.filter((p) => p.src !== 'bag'), bg = free.filter((p) => p.src === 'bag');
    $('#tray').innerHTML = lv.map(slot).join('') || '<div class="empty">Đã dùng hết mảnh.</div>';
    $('#bag').innerHTML = bg.map(slot).join('');
    const hasBag = S.pieces.some((p) => p.src === 'bag');
    $('#bagLabel').classList.toggle('hidden', !hasBag);
    $('#bag').classList.toggle('hidden', !hasBag);

    $('#cutBtn').classList.toggle('active', S.scissor);
    $('#cutBtn').innerHTML = `${IC.cut}<span>Cắt<small>${S.cuts}/${S.L.par} nhát</small></span>`;
    $('#fillBtn').innerHTML = `${IC.plus}<span>Mảnh vụn<small>−1 sao${S.fillers ? ' · ' + S.fillers : ''}</small></span>`;
    $('#undoBtn').disabled = !S.undo.length;
    $('#starsNow').innerHTML = stars(starsNow());
    $('#hint').innerHTML = hintText();
  }

  function hintText() {
    const L = S.L;
    if (S.scissor) return 'Đang cầm kéo: chạm vào một mảnh trong khay để chọn đường cắt.';
    if (S.idx === 0) return 'Kéo từng mảnh vào bảng cho kín hết các ô. Chạm vào mảnh để xoay.';
    if (S.idx === 1) return 'Mảnh nào chưa vừa thì xoay hoặc lật. Chạm mảnh trên bảng để lấy ra.';
    const parts = [];
    if (L.par) parts.push(`Có ${L.par} mảnh dư ô — bấm <b>Cắt</b> để xén bớt. Phần thừa sẽ vào <b>Túi</b> cho màn sau.`);
    if (L.gapShapes.length) parts.push(`Màn này thiếu ${L.gapShapes.length} mảnh — hãy dùng mảnh trong <b>Túi</b>.`);
    if (!parts.length) parts.push('Xếp kín bảng. Không cần cắt là đạt 3 sao.');
    return parts.join(' ');
  }

  // ---------- Kéo thả ----------
  function onDown(e) {
    if (!S || S.won || view !== 'play') return;
    const cellEl = e.target.closest && e.target.closest('.piece i');
    if (!cellEl) return;
    const el = cellEl.parentNode;
    const p = pieceById(+el.dataset.id);
    if (!p) return;
    e.preventDefault();
    const r = el.getBoundingClientRect();
    const k = CS / +el.dataset.cs;
    drag = { piece: p, sx: e.clientX, sy: e.clientY, moved: false, gx: (e.clientX - r.left) * k, gy: (e.clientY - r.top) * k, cell: null, valid: false };
  }
  function placeFloat(e) {
    const f = $('#float');
    const left = e.clientX - drag.gx, top = e.clientY - drag.gy - (e.pointerType === 'touch' ? CS * 0.9 : 0);
    f.style.transform = `translate(${left}px, ${top}px)`;
    const br = $('#board').getBoundingClientRect();
    const cx = Math.round((left - br.left) / CS), cy = Math.round((top - br.top) / CS);
    const { w, h } = GM.size(drag.piece.cells), n = S.L.n;
    const near = cx > -w && cy > -h && cx < n && cy < n;
    drag.cell = near ? { x: cx, y: cy } : null;
    drag.valid = near && fits(drag.piece, cx, cy);
    document.querySelectorAll('.cell.ok, .cell.no').forEach((c) => c.classList.remove('ok', 'no'));
    if (near) for (const [x, y] of drag.piece.cells) {
      const c = document.querySelector(`.cell[data-k="${x + cx},${y + cy}"]`);
      if (c) c.classList.add(drag.valid ? 'ok' : 'no');
    }
  }
  function onMove(e) {
    if (!drag) return;
    if (!drag.moved) {
      if (Math.hypot(e.clientX - drag.sx, e.clientY - drag.sy) < 7) return;
      drag.moved = true;
      snap();
      drag.piece.at = null;
      S.sel = drag.piece.id;
      sfx.pick();
      render();
      $('#float').innerHTML = pieceHtml(drag.piece, CS, 'lift');
    }
    drag.last = e;
    placeFloat(e);
  }
  function onUp() {
    if (!drag) return;
    const d = drag; drag = null;
    $('#float').innerHTML = '';
    document.querySelectorAll('.cell.ok, .cell.no').forEach((c) => c.classList.remove('ok', 'no'));
    if (!d.moved) return tap(d.piece);
    if (d.valid) { d.piece.at = { x: d.cell.x, y: d.cell.y }; sfx.place(); }
    else { d.piece.at = null; if (d.cell) sfx.bad(); else sfx.back(); }
    render();
    checkWin();
  }
  function tap(p) {
    if (S.scissor && !p.at) return openCut(p);
    if (p.at) { snap(); p.at = null; S.sel = p.id; sfx.back(); return render(); }
    S.sel = p.id; p.cells = GM.rotate(p.cells); sfx.turn(); render();
  }
  function turn(kind) {
    const p = drag && drag.moved ? drag.piece : S && pieceById(S.sel);
    if (!p || S.won) return toast('Chạm chọn một mảnh trong khay trước đã.');
    if (p.at) return;
    p.cells = kind === 'flip' ? GM.flip(p.cells) : GM.rotate(p.cells);
    sfx.turn();
    if (drag && drag.moved) {
      const { w, h } = GM.size(p.cells);
      drag.gx = (w * CS) / 2; drag.gy = (h * CS) / 2;
      $('#float').innerHTML = pieceHtml(p, CS, 'lift');
      if (drag.last) placeFloat(drag.last);
    } else render();
  }

  // ---------- Cắt ----------
  function openCut(p) {
    if (p.cells.length < 2) return toast('Mảnh 1 ô thì không cắt được nữa.');
    const cs = Math.min(52, Math.floor(Math.min(window.innerWidth - 90, 380) / Math.max(GM.size(p.cells).w, GM.size(p.cells).h)));
    const { w, h } = GM.size(p.cells);
    let lines = '';
    for (const ln of GM.cutLines(p.cells)) {
      lines += ln.axis === 'v'
        ? `<button class="cutline v" data-axis="v" data-k="${ln.k}" style="left:${ln.k * cs}px;height:${h * cs + 28}px" aria-label="Cắt dọc"></button>`
        : `<button class="cutline h" data-axis="h" data-k="${ln.k}" style="top:${ln.k * cs}px;width:${w * cs + 28}px" aria-label="Cắt ngang"></button>`;
    }
    const over = S.cuts >= S.L.par;
    modal(`<h2>Chọn đường cắt</h2>
      <p class="sub">Chạm vào một đường nét đứt để cắt thẳng theo đường đó.${over ? ' <b>Nhát này vượt số nhát chuẩn nên sẽ mất 1 sao.</b>' : ''}</p>
      <div class="cutstage"><div class="cutbox" style="width:${w * cs}px;height:${h * cs}px">${pieceHtml(p, cs, 'static')}${lines}</div></div>
      <div class="row"><button class="soft" id="cutCancel">Thôi, không cắt</button></div>`);
    $('#cutCancel').onclick = () => { closeModal(); S.scissor = false; render(); };
    document.querySelectorAll('.cutline').forEach((b) => {
      b.onclick = () => {
        const parts = GM.cutPiece(p.cells, b.dataset.axis, +b.dataset.k);
        if (!parts) return;
        snap();
        const i = S.pieces.indexOf(p);
        const fresh = parts.map((cells, j) => ({ id: ++S.nextId, cells, color: j === 0 ? p.color : PAL[(S.nextId + 3) % PAL.length], src: p.src === 'filler' ? 'filler' : p.src, at: null }));
        S.pieces.splice(i, 1, ...fresh);
        S.cuts++; S.scissor = false; S.sel = null;
        sfx.cut(); closeModal(); render();
      };
    });
  }

  // ---------- Thắng màn ----------
  function checkWin() {
    if (S.won) return;
    const occ = occupied(-1);
    for (const k of S.open) if (!occ.has(k)) return;
    S.won = true;
    const idx = S.idx, got = starsNow(), first = !done(idx);
    const left = S.pieces.filter((p) => !p.at && p.src !== 'filler').map((p) => GM.normalize(p.cells));
    save.stars[idx] = Math.max(save.stars[idx] || 0, got);
    save.bag = left.slice(-8);
    const seen = new Set(save.seen);
    let fresh = 0;
    for (const p of S.pieces) if (p.at && p.src !== 'filler') { const c = GM.canon(p.cells); if (!seen.has(c)) { seen.add(c); fresh++; } }
    save.seen = [...seen];
    persist();
    render();
    sfx.win();
    const tier = first ? GM.TIERS.find((t) => t.after === idx + 1) : null;
    const last = idx + 1 >= GM.LEVELS;
    setTimeout(() => {
      modal(`<div class="win">
        <div class="bigstars">${stars(got)}</div>
        <h2>${got === 3 ? 'Tuyệt đẹp!' : got === 2 ? 'Khéo lắm!' : 'Xong rồi!'}</h2>
        <p class="sub">Màn ${idx + 1} · ${S.cuts} nhát cắt (chuẩn ${S.L.par})${S.fillers ? ' · ' + S.fillers + ' mảnh vụn' : ''}</p>
        ${left.length ? `<div class="note">${IC.bag}<span><b>${left.length} mảnh thừa</b> đã vào Túi, dùng được ở màn sau.</span></div>` : ''}
        ${fresh ? `<div class="note">${IC.grid}<span>Bộ sưu tập thêm <b>${fresh} hình mới</b>.</span></div>` : ''}
        ${tier ? `<div class="note unlock"><span>Mở khoá: <b>${tier.name}</b> — các màn tới sẽ có hình to và rối hơn.</span></div>` : ''}
        ${last ? '<div class="note unlock"><span>Bạn đã qua hết 30 màn. Thử lấy đủ 3 sao mọi màn nhé!</span></div>' : ''}
        <div class="row">
          <button class="soft" id="wHome">Danh sách màn</button>
          <button class="soft" id="wAgain">Chơi lại</button>
          ${last ? '' : '<button class="primary" id="wNext">Màn tiếp</button>'}
        </div></div>`);
      $('#wHome').onclick = () => { closeModal(); goHome(); };
      $('#wAgain').onclick = () => { closeModal(); startLevel(idx); };
      if (!last) $('#wNext').onclick = () => { closeModal(); startLevel(idx + 1); };
    }, 650);
  }

  // ---------- Trang chủ & bộ sưu tập ----------
  function miniShape(cells, cs, color) { return pieceHtml({ id: 0, cells, color, src: 'level' }, cs, 'static'); }
  function goHome() {
    S = null;
    const n = doneCount(), total = Object.values(save.stars).reduce((a, b) => a + b, 0);
    $('#progText').innerHTML = `Đã qua <b>${n}/${GM.LEVELS}</b> màn · <b>${total}</b> sao${save.bag.length ? ` · Túi: <b>${save.bag.length}</b> mảnh` : ''}`;
    $('#progBar').style.width = (n / GM.LEVELS) * 100 + '%';
    let html = '';
    for (let i = 0; i < GM.LEVELS; i++) {
      const tier = GM.TIERS.find((t) => t.after === i);
      if (tier) html += `<div class="tier ${doneCount() >= tier.after ? 'open' : ''}">${doneCount() >= tier.after ? '' : IC.lock}<span>${tier.name}</span></div>`;
      const d = GM.DEFS[i], open = unlocked(i);
      const tag = d.cut && d.gap ? 'Cắt · Túi' : d.cut ? 'Cắt' : d.gap ? 'Túi' : '';
      html += `<button class="lv ${open ? '' : 'locked'} ${done(i) ? 'done' : ''} ${open && !done(i) ? 'next' : ''}" data-i="${i}" ${open ? '' : 'disabled'}>
        <b>${open ? i + 1 : IC.lock}</b>${open ? stars(save.stars[i] || 0) : ''}${tag && open ? `<small>${tag}</small>` : ''}</button>`;
    }
    $('#levels').innerHTML = html;
    document.querySelectorAll('.lv').forEach((b) => { b.onclick = () => startLevel(+b.dataset.i); });
    show('home');
  }
  function goGallery() {
    const bySize = {};
    for (const s of save.seen) { const cells = s.split(';').map((c) => c.split(',').map(Number)); (bySize[cells.length] = bySize[cells.length] || []).push(cells); }
    $('#galText').textContent = save.seen.length ? `Bạn đã gặp ${save.seen.length} hình khác nhau. Qua màn để gặp thêm.` : 'Chưa có hình nào. Qua màn đầu tiên để bắt đầu sưu tập.';
    let html = '';
    for (let k = 1; k <= 12; k++) {
      const tier = GM.TIERS.find((t) => t.size === k);
      const locked = tier && doneCount() < tier.after;
      if (!bySize[k] && !tier) continue;
      html += `<div class="gal-group"><h3>${k} ô ${locked ? `<small>${IC.lock} qua màn ${tier.after} để mở</small>` : `<small>${(bySize[k] || []).length} hình</small>`}</h3><div class="gal-row">`;
      html += (bySize[k] || []).map((cells, i) => `<div class="gal-item">${miniShape(cells, 18, PAL[(i + k) % PAL.length])}</div>`).join('');
      if (locked) html += '<div class="gal-item locked">?</div><div class="gal-item locked">?</div><div class="gal-item locked">?</div>';
      html += '</div></div>';
    }
    $('#galBody').innerHTML = html;
    show('gallery');
  }
  function showHow() {
    modal(`<h2>Cách chơi</h2>
      <ul class="how">
        <li><b>Xếp kín bảng:</b> kéo các mảnh vào cho kín hết ô trống. Ô sẫm là ô khoá, không đặt được.</li>
        <li><b>Xoay / lật:</b> chạm vào mảnh trong khay để xoay, hoặc dùng nút Xoay, Lật (phím R, F).</li>
        <li><b>Cắt:</b> có màn cho mảnh dư ô. Bấm Cắt, chọn mảnh rồi chọn đường cắt thẳng. Cắt đúng số nhát chuẩn thì vẫn 3 sao.</li>
        <li><b>Túi mảnh thừa:</b> mảnh không dùng tới sẽ vào Túi và theo bạn sang màn sau. Có màn cố tình thiếu mảnh để bạn dùng đồ trong Túi.</li>
        <li><b>Mảnh vụn:</b> bí quá thì xin mảnh 1 ô, mỗi mảnh trừ 1 sao.</li>
        <li><b>Mở khoá:</b> qua màn 5, 12 và 20 sẽ mở hình 5, 6 và 7 ô.</li>
      </ul>
      <div class="row"><button class="primary" id="howOk">Đã hiểu</button></div>`);
    $('#howOk').onclick = closeModal;
  }

  // ---------- Hộp thoại, thông báo ----------
  function modal(html) { const m = $('#modal'); m.innerHTML = `<div class="sheet">${html}</div>`; m.classList.remove('hidden'); }
  function closeModal() { $('#modal').classList.add('hidden'); $('#modal').innerHTML = ''; }
  let toastT;
  function toast(msg) { const t = $('#toast'); t.textContent = msg; t.classList.add('show'); clearTimeout(toastT); toastT = setTimeout(() => t.classList.remove('show'), 2200); }

  // ---------- Khởi động ----------
  function init() {
    $('#backBtn').innerHTML = IC.back;
    $('#rotBtn').innerHTML = `${IC.rot}<span>Xoay</span>`;
    $('#flipBtn').innerHTML = `${IC.flip}<span>Lật</span>`;
    $('#undoBtn').innerHTML = `${IC.undo}<span>Hoàn tác</span>`;
    $('#resetBtn').innerHTML = `${IC.reset}<span>Làm lại</span>`;
    $('#galleryBtn').innerHTML = `${IC.grid}<span>Bộ sưu tập hình</span>`;
    $('#howBtn').innerHTML = `${IC.help}<span>Cách chơi</span>`;
    const setMute = () => { $('#muteBtn').innerHTML = save.mute ? IC.mute : IC.sound; };
    setMute();
    $('#muteBtn').onclick = () => { save.mute = !save.mute; persist(); setMute(); };
    $('#backBtn').onclick = goHome;
    $('#galleryBtn').onclick = goGallery;
    $('#howBtn').onclick = showHow;
    $('#rotBtn').onclick = () => turn('rot');
    $('#flipBtn').onclick = () => turn('flip');
    $('#undoBtn').onclick = undo;
    $('#resetBtn').onclick = () => { if (S) startLevel(S.idx); };
    $('#cutBtn').onclick = () => { if (S.won) return; S.scissor = !S.scissor; render(); };
    $('#fillBtn').onclick = () => {
      if (S.won) return;
      snap();
      S.pieces.push({ id: ++S.nextId, cells: [[0, 0]], color: FILL, src: 'filler', at: null });
      S.fillers++; sfx.pick(); render();
    };
    $('#heroArt').innerHTML = [[[0, 0], [1, 0], [1, 1], [2, 1]], [[0, 0], [0, 1], [1, 1]], [[0, 0], [1, 0], [2, 0], [1, 1]], [[0, 0], [0, 1], [0, 2], [1, 2]]]
      .map((c, i) => `<div class="hp hp${i}">${miniShape(c, 22, PAL[[0, 2, 4, 1][i]])}</div>`).join('');
    document.addEventListener('pointerdown', onDown);
    document.addEventListener('pointermove', onMove);
    document.addEventListener('pointerup', onUp);
    document.addEventListener('pointercancel', onUp);
    document.addEventListener('keydown', (e) => {
      if (view !== 'play' || !S) return;
      const k = e.key.toLowerCase();
      if (k === 'r') turn('rot'); else if (k === 'f') turn('flip'); else if (k === 'z') undo();
      else if (k === 'escape') { if (!$('#modal').classList.contains('hidden')) closeModal(); S.scissor = false; render(); }
    });
    document.addEventListener('wheel', (e) => { if (drag && drag.moved) { e.preventDefault(); turn('rot'); } }, { passive: false });
    window.addEventListener('resize', () => { if (S && !drag) render(); });
    goHome();
    if (!doneCount() && !localStorage.getItem(SAVE_KEY)) showHow();
  }

  // Cửa hậu cho kiểm thử tự động: giải màn hiện tại bằng đúng các thao tác của người chơi.
  window.__gm = {
    state: () => S, save: () => save, start: startLevel,
    solve() {
      const occupiedNow = () => occupied(-1);
      const orientTo = (p, target) => { for (const o of GM.orientations(p.cells)) if (GM.str(o) === GM.str(target)) { p.cells = o; return true; } return false; };
      // 1) Tìm cách gán ít nhát cắt nhất: mảnh của màn -> mảnh lời giải (trực tiếp hoặc cắt 1 nhát)
      const lvl = S.pieces.filter((q) => q.src === 'level');
      const needs = S.L.solution.filter((s) => !s.forced).map((s) => GM.canon(s.cells));
      let best = null;
      (function go(i, left, cuts, plan) {
        if (best && cuts >= best.cuts) return;
        if (i === lvl.length) { if (!left.length) best = { cuts, plan: plan.slice() }; return; }
        const c = lvl[i].cells, j = left.indexOf(GM.canon(c));
        if (j >= 0) { const l2 = left.slice(); l2.splice(j, 1); plan.push(null); go(i + 1, l2, cuts, plan); plan.pop(); }
        for (const ln of GM.cutLines(c)) {
          const parts = GM.cutPiece(c, ln.axis, ln.k);
          if (!parts || parts.length !== 2) continue;
          for (const part of parts) {
            const j2 = left.indexOf(GM.canon(part));
            if (j2 >= 0) { const l2 = left.slice(); l2.splice(j2, 1); plan.push(ln); go(i + 1, l2, cuts + 1, plan); plan.pop(); }
          }
        }
      })(0, needs, 0, []);
      if (best) best.plan.forEach((ln, i) => {
        if (!ln) return;
        const q = lvl[i], at = S.pieces.indexOf(q);
        S.pieces.splice(at, 1, ...GM.cutPiece(q.cells, ln.axis, ln.k).map((cells) => ({ id: ++S.nextId, cells, color: q.color, src: 'level', at: null })));
        S.cuts++;
      });
      // 2) Đặt: mảnh của màn trước, mảnh thiếu thì lấy trong Túi, hết cách mới dùng mảnh vụn
      const sol = S.L.solution.slice().sort((a, b2) => (a.forced ? 1 : 0) - (b2.forced ? 1 : 0));
      for (const s of sol) {
        const target = GM.normalize(s.cells), cn = GM.canon(target);
        const ox = Math.min(...s.cells.map((c) => c[0])), oy = Math.min(...s.cells.map((c) => c[1]));
        const pool = S.pieces.filter((q) => !q.at && q.src !== 'filler' && GM.canon(q.cells) === cn);
        const p = s.forced ? (pool.find((q) => q.src === 'bag') || pool[0]) : (pool.find((q) => q.src === 'level') || pool[0]);
        if (p) { orientTo(p, target); p.at = { x: ox, y: oy }; continue; }
        for (const [x, y] of s.cells) { if (occupiedNow().has(GM.K(x, y))) continue; S.pieces.push({ id: ++S.nextId, cells: [[0, 0]], color: FILL, src: 'filler', at: { x, y } }); S.fillers++; }
      }
      render(); checkWin();
      return { won: S.won, cuts: S.cuts, fillers: S.fillers, stars: starsNow() };
    },
  };

  window.addEventListener('DOMContentLoaded', init);
})();
