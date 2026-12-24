/* Ghép Mảnh — luật & bộ sinh màn (thuần, chạy được cả trên trình duyệt lẫn Node).
 * Mỗi màn được sinh từ một lời giải có thật nên luôn giải được.
 */
(function (root) {
  'use strict';

  // ---------- Cấu hình màn ----------
  // n: cạnh bảng · min/max: cỡ mảnh · holes: ô bị khoá · cut: số mảnh dư ô cần cắt · gap: thiếu mảnh, lấp bằng phần thừa của màn cắt gần nhất
  const DEFS = [
    { n: 4, min: 2, max: 4 },
    { n: 4, min: 3, max: 4 },
    { n: 5, min: 3, max: 4 },
    { n: 5, min: 3, max: 4, cut: 1 },
    { n: 5, min: 3, max: 4, gap: true },
    { n: 5, min: 3, max: 5 },
    { n: 5, min: 4, max: 5, cut: 1 },
    { n: 5, min: 4, max: 5, gap: true, holes: 1 },
    { n: 5, min: 3, max: 5, cut: 2, holes: 2 },
    { n: 5, min: 4, max: 5, gap: true, cut: 1 },
    { n: 5, min: 3, max: 5, gap: true, holes: 2 },
    { n: 5, min: 5, max: 5 },
    { n: 6, min: 4, max: 6 },
    { n: 6, min: 4, max: 6, cut: 2 },
    { n: 6, min: 5, max: 6, gap: true, holes: 1 },
    { n: 5, min: 5, max: 6, cut: 1, holes: 1 },
    { n: 6, min: 4, max: 6, gap: true, cut: 1 },
    { n: 6, min: 5, max: 6, gap: true, holes: 2 },
    { n: 6, min: 5, max: 6, cut: 2, holes: 1 },
    { n: 6, min: 4, max: 6, gap: true, holes: 3 },
    { n: 6, min: 5, max: 7 },
    { n: 6, min: 5, max: 7, cut: 2 },
    { n: 6, min: 5, max: 7, gap: true, holes: 2 },
    { n: 6, min: 6, max: 7, cut: 1, holes: 1 },
    { n: 6, min: 5, max: 7, gap: true, cut: 2 },
    { n: 6, min: 5, max: 7, gap: true, holes: 3 },
    { n: 7, min: 5, max: 7, cut: 2, holes: 1 },
    { n: 7, min: 5, max: 7, gap: true, cut: 1, holes: 2 },
    { n: 7, min: 6, max: 7, gap: true, cut: 1, holes: 3 },
    { n: 7, min: 5, max: 7, gap: true, cut: 2, holes: 2 },
  ];
  // Hình mới mở khoá sau khi qua màn `after` (đếm từ 1)
  const TIERS = [
    { size: 5, after: 5, name: 'Hình 5 ô' },
    { size: 6, after: 12, name: 'Hình 6 ô' },
    { size: 7, after: 20, name: 'Hình 7 ô' },
  ];

  // ---------- Tiện ích hình ----------
  function rng(seed) {
    let a = seed >>> 0;
    return function () {
      a = (a + 0x6d2b79f5) >>> 0;
      let t = a;
      t = Math.imul(t ^ (t >>> 15), t | 1);
      t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }
  const K = (x, y) => x + ',' + y;
  const unK = (k) => k.split(',').map(Number);
  function normalize(cells) {
    let mx = Infinity, my = Infinity;
    for (const [x, y] of cells) { if (x < mx) mx = x; if (y < my) my = y; }
    return cells.map(([x, y]) => [x - mx, y - my]).sort((a, b) => a[1] - b[1] || a[0] - b[0]);
  }
  function size(cells) {
    let w = 0, h = 0;
    for (const [x, y] of cells) { if (x + 1 > w) w = x + 1; if (y + 1 > h) h = y + 1; }
    return { w, h };
  }
  function rotate(cells) { const h = size(cells).h - 1; return normalize(cells.map(([x, y]) => [h - y, x])); }
  function flip(cells) { const w = size(cells).w - 1; return normalize(cells.map(([x, y]) => [w - x, y])); }
  const str = (cells) => cells.map((c) => c[0] + ',' + c[1]).join(';');
  function orientations(cells) {
    const out = []; let c = normalize(cells);
    for (let f = 0; f < 2; f++) { for (let r = 0; r < 4; r++) { out.push(c); c = rotate(c); } c = flip(c); }
    return out;
  }
  function canon(cells) { let best = null; for (const o of orientations(cells)) { const s = str(o); if (best === null || s < best) best = s; } return best; }
  function components(cells) {
    const left = new Map(cells.map((c) => [K(c[0], c[1]), c]));
    const out = [];
    while (left.size) {
      const first = left.values().next().value;
      const comp = [], stack = [first];
      left.delete(K(first[0], first[1]));
      while (stack.length) {
        const [x, y] = stack.pop(); comp.push([x, y]);
        for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const k = K(x + dx, y + dy);
          if (left.has(k)) { stack.push(left.get(k)); left.delete(k); }
        }
      }
      out.push(comp);
    }
    return out;
  }
  // Cắt thẳng: axis 'v' tách cột < k và ≥ k; 'h' tách hàng. Trả về các mảnh mới (đã chuẩn hoá) hoặc null.
  function cutPiece(cells, axis, k) {
    const i = axis === 'v' ? 0 : 1;
    const a = cells.filter((c) => c[i] < k), b = cells.filter((c) => c[i] >= k);
    if (!a.length || !b.length) return null;
    return components(a).concat(components(b)).map(normalize);
  }
  function cutLines(cells) {
    const { w, h } = size(cells), out = [];
    for (let k = 1; k < w; k++) out.push({ axis: 'v', k });
    for (let k = 1; k < h; k++) out.push({ axis: 'h', k });
    return out;
  }
  function randomPoly(k, rand) {
    const cells = [[0, 0]], set = new Set(['0,0']);
    while (cells.length < k) {
      const [x, y] = cells[Math.floor(rand() * cells.length)];
      const [dx, dy] = [[1, 0], [-1, 0], [0, 1], [0, -1]][Math.floor(rand() * 4)];
      if (!set.has(K(x + dx, y + dy))) { set.add(K(x + dx, y + dy)); cells.push([x + dx, y + dy]); }
    }
    return normalize(cells);
  }
  function randomOrient(cells, rand) { const o = orientations(cells); return o[Math.floor(rand() * o.length)]; }

  // ---------- Chia bảng thành các mảnh (lời giải) ----------
  const NB = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  function compOf(start, empty) {
    const seen = new Set([start]), stack = [start];
    while (stack.length) {
      const [x, y] = unK(stack.pop());
      for (const [dx, dy] of NB) { const k = K(x + dx, y + dy); if (empty.has(k) && !seen.has(k)) { seen.add(k); stack.push(k); } }
    }
    return seen;
  }
  function partition(openKeys, min, max, rand, forced, attempts) {
    for (let at = 0; at < attempts; at++) {
      const empty = new Set(openKeys);
      const forcedPlaced = [];
      let ok = true;
      for (const shape of forced) {
        let placed = null;
        for (let t = 0; t < 80 && !placed; t++) {
          const o = randomOrient(shape, rand);
          const list = [...empty];
          const [ax, ay] = unK(list[Math.floor(rand() * list.length)]);
          const abs = o.map(([x, y]) => [x + ax - o[0][0], y + ay - o[0][1]]);
          if (abs.every(([x, y]) => empty.has(K(x, y)))) placed = abs;
        }
        if (!placed) { ok = false; break; }
        placed.forEach(([x, y]) => empty.delete(K(x, y)));
        forcedPlaced.push(placed);
      }
      const pieces = [];
      while (ok && empty.size) {
        let start = null, best = 9;
        for (const k of empty) {
          const [x, y] = unK(k); let c = 0;
          for (const [dx, dy] of NB) if (empty.has(K(x + dx, y + dy))) c++;
          if (c < best) { best = c; start = k; }
        }
        const comp = compOf(start, empty);
        if (comp.size < min) { ok = false; break; }
        let target;
        if (comp.size <= max) target = comp.size;
        else {
          const opts = [];
          for (let t = min; t <= max; t++) if (comp.size - t >= min) opts.push(t);
          if (!opts.length) { ok = false; break; }
          target = opts[Math.floor(rand() * opts.length)];
        }
        const piece = [start], pset = new Set([start]);
        while (piece.length < target) {
          const cand = [];
          for (const k of piece) { const [x, y] = unK(k); for (const [dx, dy] of NB) { const q = K(x + dx, y + dy); if (empty.has(q) && !pset.has(q)) cand.push(q); } }
          if (!cand.length) break;
          const pick = cand[Math.floor(rand() * cand.length)];
          piece.push(pick); pset.add(pick);
        }
        if (piece.length < min) { ok = false; break; }
        piece.forEach((k) => empty.delete(k));
        pieces.push(piece.map(unK));
      }
      if (ok) return { pieces, forcedPlaced };
    }
    return null;
  }

  // ---------- Sinh màn ----------
  const cache = {};
  function lastCut(idx) { for (let i = idx - 1; i >= 0; i--) if (DEFS[i].cut) return i; return -1; }
  function genLevel(idx) {
    if (cache[idx]) return cache[idx];
    const d = DEFS[idx];
    const rand = rng(4201 + idx * 7919);
    const n = d.n;
    // Bảng + ô khoá (giữ bảng liền một khối)
    let open = [];
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) open.push(K(x, y));
    let holes = d.holes || 0, guard = 0;
    while (holes > 0 && guard++ < 200) {
      const k = open[Math.floor(rand() * open.length)];
      const rest = open.filter((o) => o !== k);
      if (compOf(rest[0], new Set(rest)).size === rest.length) { open = rest; holes--; }
    }
    const forced = d.gap && lastCut(idx) >= 0 ? genLevel(lastCut(idx)).offcuts : [];
    let part = null, min = d.min;
    while (!part && min >= 1) { part = partition(open, min, d.max, rand, forced, 6000); if (!part) min--; }
    const solution = [];
    const tray = [];
    const offcuts = [];
    const cutIdx = new Set();
    const order = part.pieces.map((_, i) => i);
    for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
    order.slice(0, Math.min(d.cut || 0, order.length)).forEach((i) => cutIdx.add(i));
    part.pieces.forEach((abs, i) => {
      const P = normalize(abs);
      solution.push({ cells: abs, forced: false });
      if (!cutIdx.has(i)) { tray.push(randomOrient(P, rand)); return; }
      // Mảnh dư ô: gắn thêm phần thừa E hẳn về bên phải P ⇒ một nhát cắt dọc tách đúng P và E
      const E = randomOrient(randomPoly(1 + Math.floor(rand() * (d.max >= 6 ? 3 : 2)), rand), rand);
      const maxX = size(P).w - 1;
      const right = P.filter((c) => c[0] === maxX);
      const c = right[Math.floor(rand() * right.length)];
      const eLeft = E.filter((e) => e[0] === 0);
      const e = eLeft[Math.floor(rand() * eLeft.length)];
      const Q = P.concat(E.map(([x, y]) => [x + maxX + 1, y + c[1] - e[1]]));
      offcuts.push(normalize(E));
      tray.push(randomOrient(Q, rand));
    });
    part.forcedPlaced.forEach((abs) => solution.push({ cells: abs, forced: true }));
    for (let i = tray.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [tray[i], tray[j]] = [tray[j], tray[i]]; }
    const lvl = { idx, n, open, tray, offcuts, par: offcuts.length, gapShapes: forced.map(normalize), solution, maxSize: d.max };
    cache[idx] = lvl;
    return lvl;
  }

  function starsFor(par, cuts, fillers) { return Math.max(1, 3 - Math.max(0, cuts - par) - fillers); }

  const api = { DEFS, TIERS, LEVELS: DEFS.length, rng, K, unK, normalize, size, rotate, flip, orientations, canon, components, cutPiece, cutLines, randomPoly, genLevel, starsFor, str };
  root.GM = Object.assign(root.GM || {}, api);
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})(typeof globalThis !== 'undefined' ? globalThis : this);
