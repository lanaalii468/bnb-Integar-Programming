// ---------- Problem data ----------
const OBJ = [8, 11];
const CONS = [{ a: [5, 7], b: 40 }, { a: [4, 2], b: 24 }];
const EPS = 1e-7;
const f = v => (Math.abs(v - Math.round(v)) < 1e-9 ? String(Math.round(v)) : v.toFixed(3));
const isInt = v => Math.abs(v - Math.round(v)) < 1e-6;

// ---------- LP solver (vertex enumeration; fine for 2 variables) ----------
// bd = {lb:[l1,l2], ub:[u1,u2]}. Returns all feasible vertices of the node's region.
function vertices(bd) {
  const L = CONS.map(c => ({ a: c.a, b: c.b }));
  for (let j = 0; j < 2; j++) {
    const a = [0, 0]; a[j] = -1; L.push({ a, b: -bd.lb[j] });
    if (isFinite(bd.ub[j])) { const a2 = [0, 0]; a2[j] = 1; L.push({ a: a2, b: bd.ub[j] }); }
  }
  const pts = [];
  for (let i = 0; i < L.length; i++) for (let k = i + 1; k < L.length; k++) {
    const [p, q] = L[i].a, [r, s] = L[k].a, det = p * s - q * r;
    if (Math.abs(det) < 1e-12) continue;
    const x = (L[i].b * s - q * L[k].b) / det, y = (p * L[k].b - L[i].b * r) / det;
    if (L.every(c => c.a[0] * x + c.a[1] * y <= c.b + EPS) && !pts.some(t => Math.hypot(t[0] - x, t[1] - y) < 1e-9)) pts.push([x, y]);
  }
  return pts;
}
function solveLP(bd) {
  const pts = vertices(bd);
  if (!pts.length) return null;
  let best = pts[0];
  for (const p of pts) if (OBJ[0] * p[0] + OBJ[1] * p[1] > OBJ[0] * best[0] + OBJ[1] * best[1] + 1e-9) best = p;
  return { x: best, z: OBJ[0] * best[0] + OBJ[1] * best[1] };
}

// ---------- Branch-and-Bound ----------
let nodes, active, inc, explored, selected, msg;
function newNode(parent, bd, label) {
  const n = { id: nodes.length, parent, bd, label, status: 'pending', children: [], sol: null, note: '', parentZ: parent ? parent.sol.z : Infinity };
  nodes.push(n); if (parent) parent.children.push(n);
  return n;
}
function reset() {
  nodes = []; active = []; inc = null; explored = 0; selected = null;
  const root = newNode(null, { lb: [0, 0], ub: [Infinity, Infinity] }, 'Root');
  active.push(root); selected = root; msg = 'Press Step to solve the root LP relaxation.';
  const s = solveLP(root.bd);
  document.getElementById('root-info').innerHTML =
    `Optimal LP solution: x<sub>1</sub> = ${f(s.x[0])}, x<sub>2</sub> = ${f(s.x[1])}, z = ${f(s.z)}.<br>` +
    `Fractional, so this is only an upper bound (z ≤ ${f(s.z)}).`;
  render();
}
function pickNode() {
  const rule = document.getElementById('sel-rule').value;
  let idx = active.length - 1;
  if (rule === 'best') idx = active.reduce((bi, n, i) => (n.parentZ > active[bi].parentZ ? i : bi), 0);
  return active.splice(idx, 1)[0];
}
function step() {
  if (!active.length) return false;
  const n = pickNode(); explored++; selected = n;
  n.sol = solveLP(n.bd);
  if (!n.sol) { n.status = 'infeasible'; n.note = 'LP infeasible, prune.'; msg = `Node ${n.id}: infeasible, pruned.`; }
  else if (inc && n.sol.z <= inc.z + 1e-9) {
    n.status = 'pruned'; n.note = `LP bound ${f(n.sol.z)} ≤ incumbent ${f(inc.z)}, prune by bound.`;
    msg = `Node ${n.id}: z = ${f(n.sol.z)} cannot beat incumbent ${f(inc.z)}, pruned by bound.`;
  } else if (n.sol.x.every(isInt)) {
    n.status = 'integer'; inc = { z: n.sol.z, x: n.sol.x.map(Math.round), node: n };
    n.note = 'Integer solution, new incumbent.';
    msg = `Node ${n.id}: integer solution (${inc.x.join(', ')}) with z = ${f(inc.z)}. New incumbent.`;
  } else {
    n.status = 'branched';
    const j = [0, 1].reduce((b, k) => (Math.abs(n.sol.x[k] - Math.round(n.sol.x[k])) > Math.abs(n.sol.x[b] - Math.round(n.sol.x[b])) ? k : b));
    const v = n.sol.x[j], lo = Math.floor(v), hi = Math.ceil(v);
    const bdL = { lb: [...n.bd.lb], ub: [...n.bd.ub] }, bdR = { lb: [...n.bd.lb], ub: [...n.bd.ub] };
    bdL.ub[j] = lo; bdR.lb[j] = hi;
    const L = newNode(n, bdL, `x${j + 1} ≤ ${lo}`), R = newNode(n, bdR, `x${j + 1} ≥ ${hi}`);
    active.push(R, L); // L is popped first in depth-first mode
    n.note = `Branch on x${j + 1} = ${f(v)}: create x${j + 1} ≤ ${lo} and x${j + 1} ≥ ${hi}.`;
    msg = `Node ${n.id}: LP z = ${f(n.sol.z)}, x${j + 1} = ${f(v)} is fractional. Branching into nodes ${L.id} and ${R.id}.`;
  }
  // mark incumbent
  nodes.forEach(m => m.best = inc && m === inc.node);
  if (!active.length) finish();
  render();
  return active.length > 0;
}
function finish() {
  msg += ' No active nodes remain, so the search is complete.';
  document.getElementById('final').innerHTML = inc
    ? `<b>Optimal integer solution:</b> x<sub>1</sub> = ${inc.x[0]}, x<sub>2</sub> = ${inc.x[1]}<br><b>Optimal objective value:</b> z = ${f(inc.z)}<br><b>Nodes explored:</b> ${explored} (${nodes.length} created)`
    : 'The integer program is infeasible.';
}

// ---------- Rendering ----------
const NS = 'http://www.w3.org/2000/svg';
const el = (t, a = {}, p) => { const e = document.createElementNS(NS, t); for (const k in a) e.setAttribute(k, a[k]); if (p) p.appendChild(e); return e; };
function layout() {
  let leaf = 0;
  (function go(n, d) {
    n.y = 40 + d * 95;
    if (!n.children.length) n.x = 70 + leaf++ * 130;
    else { n.children.forEach(c => go(c, d + 1)); n.x = (n.children[0].x + n.children[n.children.length - 1].x) / 2; }
  })(nodes[0], 0);
  return Math.max(leaf, 1);
}
function render() {
  const leaves = layout(), svg = document.getElementById('tree');
  const W = Math.max(leaves * 130 + 10, 400), H = Math.max(...nodes.map(n => n.y)) + 50;
  svg.setAttribute('width', W); svg.setAttribute('height', H); svg.innerHTML = '';
  nodes.forEach(n => n.children.forEach(c => {
    el('line', { class: 'edge', x1: n.x, y1: n.y + 24, x2: c.x, y2: c.y - 24 }, svg);
    const t = el('text', { class: 'elabel', x: (n.x + c.x) / 2 + (c === n.children[0] ? -20 : 20), y: (n.y + c.y) / 2 }, svg); t.textContent = c.label;
  }));
  nodes.forEach(n => {
    const g = el('g', { class: 'node' + (n === selected ? ' sel' : '') }, svg);
    const fill = n.best ? 'var(--best)' : `var(--${n.status})`;
    el('rect', { x: n.x - 55, y: n.y - 24, width: 110, height: 48, rx: 6, fill }, g);
    el('text', { x: n.x, y: n.y - 5 }, g).textContent = `Node ${n.id}` + (n.best ? ' ★' : '');
    el('text', { x: n.x, y: n.y + 13 }, g).textContent = n.sol ? `z = ${f(n.sol.z)}` : n.status === 'infeasible' ? 'infeasible' : '?';
    g.addEventListener('click', () => { selected = n; render(); });
  });
  document.getElementById('msg').textContent = msg + `  [Explored: ${explored}, active: ${active.length}, incumbent: ${inc ? f(inc.z) : 'none'}]`;
  document.getElementById('btn-step').disabled = document.getElementById('btn-run').disabled = !active.length;
  detail(); plot();
}
function detail() {
  const n = selected, d = document.getElementById('detail');
  const cons = [];
  for (let j = 0; j < 2; j++) {
    if (n.bd.lb[j] > 0) cons.push(`x${j + 1} ≥ ${n.bd.lb[j]}`);
    if (isFinite(n.bd.ub[j])) cons.push(`x${j + 1} ≤ ${n.bd.ub[j]}`);
  }
  d.innerHTML = `<b>Node ${n.id}</b> (${n.parent ? 'child of ' + n.parent.id : 'root'})<br>` +
    `Added bounds: ${cons.join(', ') || 'none'}<br>` +
    (n.sol ? `LP solution: x<sub>1</sub> = ${f(n.sol.x[0])}, x<sub>2</sub> = ${f(n.sol.x[1])}<br>LP objective: ${f(n.sol.z)}<br>` : n.status === 'pending' ? 'Not solved yet.<br>' : '') +
    `Status: <b>${n.best ? 'incumbent (best integer)' : n.status}</b><br>${n.note}`;
}
function plot() {
  const s = document.getElementById('plot'); s.innerHTML = '';
  const S = 50, ox = 35, oy = 345, X = x => ox + x * S, Y = y => oy - y * S;
  for (let i = 0; i <= 6; i++) {
    el('line', { x1: X(i), y1: Y(0), x2: X(i), y2: Y(6.5), stroke: '#e5e5e5' }, s);
    el('line', { x1: X(0), y1: Y(i), x2: X(6.5), y2: Y(i), stroke: '#e5e5e5' }, s);
    el('text', { x: X(i), y: oy + 15, 'font-size': 11, 'text-anchor': 'middle' }, s).textContent = i;
    el('text', { x: ox - 8, y: Y(i) + 4, 'font-size': 11, 'text-anchor': 'end' }, s).textContent = i;
  }
  el('text', { x: 360, y: oy + 15, 'font-size': 12 }, s).textContent = 'x₁';
  el('text', { x: 8, y: 20, 'font-size': 12 }, s).textContent = 'x₂';
  // root region (light) and selected node region
  const poly = (bd, fill, stroke) => {
    const v = vertices(bd); if (v.length < 3) return;
    const c = [v.reduce((a, p) => a + p[0], 0) / v.length, v.reduce((a, p) => a + p[1], 0) / v.length];
    v.sort((p, q) => Math.atan2(p[1] - c[1], p[0] - c[0]) - Math.atan2(q[1] - c[1], q[0] - c[0]));
    el('polygon', { points: v.map(p => `${X(p[0])},${Y(p[1])}`).join(' '), fill, stroke, 'stroke-width': 2 }, s);
  };
  poly(nodes[0].bd, 'rgba(120,120,120,.10)', '#999');
  if (selected.id) poly(selected.bd, 'rgba(47,111,159,.30)', '#2f6f9f');
  const v = vertices(selected.bd);
  if (v.length === 2 || v.length === 1) v.forEach(p => el('circle', { cx: X(p[0]), cy: Y(p[1]), r: 3, fill: '#2f6f9f' }, s));
  for (let a = 0; a <= 6; a++) for (let b = 0; b <= 6; b++)
    if (CONS.every(c => c.a[0] * a + c.a[1] * b <= c.b) && a >= selected.bd.lb[0] && a <= selected.bd.ub[0] && b >= selected.bd.lb[1] && b <= selected.bd.ub[1])
      el('circle', { cx: X(a), cy: Y(b), r: 3, fill: '#444' }, s);
  if (selected.sol) {
    const p = selected.sol.x;
    el('circle', { cx: X(p[0]), cy: Y(p[1]), r: 7, fill: 'none', stroke: '#d33', 'stroke-width': 2.5 }, s);
  }
  if (inc) el('circle', { cx: X(inc.x[0]), cy: Y(inc.x[1]), r: 6, fill: 'var(--best)', stroke: '#145a1a', 'stroke-width': 2 }, s);
  el('text', { x: 200, y: 18, 'font-size': 11, fill: '#555' }, s).textContent = 'dots: integer points, red ring: LP optimum, green: incumbent';
}

document.getElementById('btn-step').onclick = step;
document.getElementById('btn-run').onclick = () => { let g = 0; while (step() && g++ < 1000); };
document.getElementById('btn-reset').onclick = reset;
document.getElementById('sel-rule').onchange = reset;
reset();
