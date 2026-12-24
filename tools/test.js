// Kiểm tra bộ sinh màn: mọi màn đều có lời giải hợp lệ, dùng đúng số nhát cắt chuẩn, phần thừa khớp với màn sau.
//   node tools/test.js
const GM = require('../src/logic.js');
let bad = 0;
const t0 = Date.now();

// Tìm cách gán mảnh khay -> mảnh lời giải (trực tiếp hoặc cắt 1 nhát thành đúng 2 phần). Trả về {cuts, spare} tốt nhất.
function assign(tray, need) {
  let best = null;
  (function go(i, left, cuts, spare) {
    if (best && cuts >= best.cuts) return;
    if (i === tray.length) { if (!left.length) best = { cuts, spare: spare.slice() }; return; }
    const c = tray[i], cn = GM.canon(c);
    const j = left.indexOf(cn);
    if (j >= 0) { const l2 = left.slice(); l2.splice(j, 1); go(i + 1, l2, cuts, spare); }
    const tried = new Set();
    for (const ln of GM.cutLines(c)) {
      const parts = GM.cutPiece(c, ln.axis, ln.k);
      if (!parts || parts.length !== 2) continue;
      for (let a = 0; a < 2; a++) {
        const pa = GM.canon(parts[a]), pb = GM.canon(parts[1 - a]);
        if (tried.has(pa + '|' + pb)) continue;
        tried.add(pa + '|' + pb);
        const j2 = left.indexOf(pa);
        if (j2 >= 0) { const l2 = left.slice(); l2.splice(j2, 1); spare.push(pb); go(i + 1, l2, cuts + 1, spare); spare.pop(); }
      }
    }
  })(0, need, 0, []);
  return best;
}

for (let i = 0; i < GM.LEVELS; i++) {
  const L = GM.genLevel(i), d = GM.DEFS[i];
  const err = (m) => { bad++; console.log(`  LỖI màn ${i + 1}: ${m}`); };
  const seen = new Set();
  for (const s of L.solution) for (const [x, y] of s.cells) { const k = GM.K(x, y); if (seen.has(k)) err('chồng ô ' + k); seen.add(k); }
  if (seen.size !== L.open.length || L.open.some((k) => !seen.has(k))) err('không phủ kín bảng');
  for (const s of L.solution) if (GM.components(s.cells).length !== 1) err('mảnh lời giải không liền');
  for (const c of L.tray) if (GM.components(c).length !== 1) err('mảnh khay không liền');
  const need = L.solution.filter((s) => !s.forced).map((s) => GM.canon(s.cells));
  const res = assign(L.tray, need);
  if (!res) err('khay không ghép được lời giải');
  else if (res.cuts > L.par) err(`cần ${res.cuts} nhát cắt > chuẩn ${L.par}`);
  if (L.offcuts.length !== (d.cut || 0)) err('số phần thừa sai');
  const forced = L.solution.filter((s) => s.forced).map((s) => GM.canon(s.cells)).sort().join('|');
  if (forced !== L.gapShapes.map(GM.canon).sort().join('|')) err('mảnh thiếu không khớp');
  if (d.gap && !L.gapShapes.length) err('màn thiếu mảnh nhưng không có mảnh thiếu');
  const area = L.tray.reduce((a, c) => a + c.length, 0);
  const expect = L.open.length - L.gapShapes.reduce((a, c) => a + c.length, 0) + L.offcuts.reduce((a, c) => a + c.length, 0);
  if (area !== expect) err(`diện tích khay ${area} ≠ ${expect}`);
  const sizes = L.tray.map((c) => c.length);
  console.log(`màn ${String(i + 1).padStart(2)}: ${L.n}x${L.n} ô mở ${String(L.open.length).padStart(2)} · ${L.tray.length} mảnh (cỡ ${Math.min(...sizes)}–${Math.max(...sizes)}) · cắt ${L.par} · thiếu ${L.gapShapes.length}`);
}
const T = [[0, 0], [1, 0], [2, 0], [1, 1]];
if (GM.canon(GM.rotate(T)) !== GM.canon(T) || GM.canon(GM.flip(T)) !== GM.canon(T)) { bad++; console.log('LỖI canon'); }
if (GM.cutPiece([[0, 0], [1, 0], [2, 0]], 'v', 1).length !== 2) { bad++; console.log('LỖI cutPiece'); }
if (GM.starsFor(1, 1, 0) !== 3 || GM.starsFor(1, 2, 0) !== 2 || GM.starsFor(0, 0, 5) !== 1) { bad++; console.log('LỖI starsFor'); }
console.log(`\n${GM.LEVELS} màn, ${bad} lỗi, ${Date.now() - t0} ms`);
process.exit(bad ? 1 : 0);
