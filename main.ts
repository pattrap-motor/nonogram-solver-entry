import { mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const I = process.env.MAKEFUN_INPUT_DIR ?? '/input';
const O = process.env.MAKEFUN_OUTPUT_DIR ?? '/output';
const STATS = process.env.STATS === '1';
const MAXS = 160;
const FB = new Uint8Array(80 * MAXS), BB = new Uint8Array(80 * MAXS);
const FF = new Float64Array(80 * MAXS), BF = new Float64Array(80 * MAXS);
let WORK = 0;

function compile(clue) {
  const k = clue.length; let S = k + 1; const off = new Int32Array(k);
  for (let j = 0; j < k; j++) { off[j] = S; S += clue[j]; }
  const t0 = new Int32Array(S).fill(-1), t1 = new Int32Array(S).fill(-1), acc = new Uint8Array(S);
  for (let j = 0; j <= k; j++) { t0[j] = j; if (j < k) t1[j] = off[j]; }
  for (let j = 0; j < k; j++) for (let t = 1; t <= clue[j]; t++) {
    const s = off[j] + t - 1;
    if (t < clue[j]) t1[s] = s + 1; else t0[s] = j + 1;
  }
  acc[k] = 1;
  if (k > 0) acc[off[k - 1] + clue[k - 1] - 1] = 1;
  return { S, t0, t1, acc };
}

function lineForced(cells, n, A, out) {
  WORK++;
  const { S, t0, t1, acc } = A;
  FB.fill(0, 0, (n + 1) * S); BB.fill(0, 0, (n + 1) * S); FB[0] = 1;
  for (let i = 0; i < n; i++) { const c = cells[i], fi = i * S, fj = (i + 1) * S;
    for (let s = 0; s < S; s++) { if (!FB[fi + s]) continue;
      if (c !== 1 && t0[s] >= 0) FB[fj + t0[s]] = 1;
      if (c !== 0 && t1[s] >= 0) FB[fj + t1[s]] = 1; } }
  let ok = false;
  for (let s = 0; s < S; s++) if (acc[s] && FB[n * S + s]) { ok = true; BB[n * S + s] = 1; }
  if (!ok) return false;
  for (let i = n - 1; i >= 0; i--) { const c = cells[i], bi = i * S, bj = (i + 1) * S;
    for (let s = 0; s < S; s++) if ((c !== 1 && t0[s] >= 0 && BB[bj + t0[s]]) || (c !== 0 && t1[s] >= 0 && BB[bj + t1[s]])) BB[bi + s] = 1; }
  for (let i = 0; i < n; i++) { const c = cells[i]; if (c !== -1) { out[i] = c; continue; }
    const fi = i * S, bj = (i + 1) * S; let can0 = false, can1 = false;
    for (let s = 0; s < S; s++) { if (!FB[fi + s]) continue;
      if (t0[s] >= 0 && BB[bj + t0[s]]) can0 = true;
      if (t1[s] >= 0 && BB[bj + t1[s]]) can1 = true; }
    if (!can0 && !can1) return false;
    out[i] = can0 && can1 ? -1 : can1 ? 1 : 0; }
  return true;
}

function lineBP(q, n, A, out) {
  WORK++;
  const { S, t0, t1, acc } = A;
  FF.fill(0, 0, (n + 1) * S); BF.fill(0, 0, (n + 1) * S); FF[0] = 1;
  for (let i = 0; i < n; i++) { const w1 = q[i], w0 = 1 - q[i], fi = i * S, fj = (i + 1) * S;
    for (let s = 0; s < S; s++) { const v = FF[fi + s]; if (!v) continue;
      if (t0[s] >= 0) FF[fj + t0[s]] += v * w0;
      if (t1[s] >= 0) FF[fj + t1[s]] += v * w1; }
    let mx = 0; for (let s = 0; s < S; s++) if (FF[fj + s] > mx) mx = FF[fj + s];
    if (mx > 0 && (mx < 1e-60 || mx > 1e60)) for (let s = 0; s < S; s++) FF[fj + s] /= mx; }
  let total = 0;
  for (let s = 0; s < S; s++) if (acc[s]) { total += FF[n * S + s]; BF[n * S + s] = 1; }
  if (!(total > 0)) return false;
  for (let i = n - 1; i >= 0; i--) { const w1 = q[i], w0 = 1 - q[i], bi = i * S, bj = (i + 1) * S;
    for (let s = 0; s < S; s++) BF[bi + s] = (t0[s] >= 0 ? BF[bj + t0[s]] * w0 : 0) + (t1[s] >= 0 ? BF[bj + t1[s]] * w1 : 0);
    let mx = 0; for (let s = 0; s < S; s++) if (BF[bi + s] > mx) mx = BF[bi + s];
    if (mx > 0 && (mx < 1e-60 || mx > 1e60)) for (let s = 0; s < S; s++) BF[bi + s] /= mx; }
  for (let i = 0; i < n; i++) { const fi = i * S, bj = (i + 1) * S; let w1 = 0, w0 = 0;
    for (let s = 0; s < S; s++) { const v = FF[fi + s]; if (!v) continue;
      if (t0[s] >= 0) w0 += v * BF[bj + t0[s]];
      if (t1[s] >= 0) w1 += v * BF[bj + t1[s]]; }
    out[i] = w1 + w0 > 0 ? w1 / (w1 + w0) : 0.5; }
  return true;
}


const INF_COST = 1e9;
function lineTables(a, n, A, FD, BD) {
  const { S, t0, t1, acc } = A;
  FD.fill(INF_COST, 0, (n + 1) * S); BD.fill(INF_COST, 0, (n + 1) * S); FD[0] = 0;
  for (let i = 0; i < n; i++) { const fi = i * S, fj = (i + 1) * S;
    for (let s = 0; s < S; s++) { const v = FD[fi + s]; if (v >= INF_COST) continue;
      if (t0[s] >= 0) FD[fj + t0[s]] = Math.min(FD[fj + t0[s]], v + (a[i] === 0 ? 0 : 1));
      if (t1[s] >= 0) FD[fj + t1[s]] = Math.min(FD[fj + t1[s]], v + (a[i] === 1 ? 0 : 1)); } }
  let cost = INF_COST; for (let s = 0; s < S; s++) if (acc[s]) { cost = Math.min(cost, FD[n * S + s]); BD[n * S + s] = 0; }
  for (let i = n - 1; i >= 0; i--) { const bi = i * S, bj = (i + 1) * S;
    for (let s = 0; s < S; s++) { let best = INF_COST;
      if (t0[s] >= 0 && BD[bj + t0[s]] < INF_COST) best = Math.min(best, BD[bj + t0[s]] + (a[i] === 0 ? 0 : 1));
      if (t1[s] >= 0 && BD[bj + t1[s]] < INF_COST) best = Math.min(best, BD[bj + t1[s]] + (a[i] === 1 ? 0 : 1));
      BD[bi + s] = best; } }
  return cost;
}
function flippedCost(a, A, FD, BD, pos) {
  const { S, t0, t1 } = A; const fi = pos * S, bj = (pos + 1) * S; let best = INF_COST;
  for (let s = 0; s < S; s++) { const v = FD[fi + s]; if (v >= INF_COST) continue;
    if (t0[s] >= 0 && BD[bj + t0[s]] < INF_COST) best = Math.min(best, v + (a[pos] === 1 ? 0 : 1) + BD[bj + t0[s]]);
    if (t1[s] >= 0 && BD[bj + t1[s]] < INF_COST) best = Math.min(best, v + (a[pos] === 0 ? 0 : 1) + BD[bj + t1[s]]); }
  return best;
}
function solve(W, H, rows, cols, budget) {
  WORK = 0;
  let cap = budget;
  const N = W * H;
  const rowA = rows.map(compile), colA = cols.map(compile);
  const line = new Int8Array(Math.max(W, H)), forced = new Int8Array(Math.max(W, H));
  const q = new Float64Array(Math.max(W, H)), out = new Float64Array(Math.max(W, H));
  let nodes = 0, backtracks = 0;

  function propagate(g, queue, inq) {
    while (queue.length) { const li = queue.pop(); inq[li] = 0; const isR = li < H, idx = isR ? li : li - H, n = isR ? W : H;
      for (let t = 0; t < n; t++) line[t] = isR ? g[idx * W + t] : g[t * W + idx];
      if (!lineForced(line, n, isR ? rowA[idx] : colA[idx], forced)) return false;
      for (let t = 0; t < n; t++) { const f = forced[t]; if (f === -1) continue; const cell = isR ? idx * W + t : t * W + idx;
        if (g[cell] === -1) { g[cell] = f; const p = isR ? H + t : t; if (!inq[p]) { inq[p] = 1; queue.push(p); } } else if (g[cell] !== f) return false; } }
    return true;
  }
  function queueFor(changed) { const qq = [], inq = new Uint8Array(H + W);
    for (const cell of changed) { const r = (cell / W) | 0, c = cell % W; if (!inq[r]) { inq[r] = 1; qq.push(r); } if (!inq[H + c]) { inq[H + c] = 1; qq.push(H + c); } }
    return [qq, inq]; }
  function allQ() { const qq = [], inq = new Uint8Array(H + W); for (let i = H + W - 1; i >= 0; i--) { qq.push(i); inq[i] = 1; } return [qq, inq]; }
  function unkList(g) { const u = []; for (let i = 0; i < N; i++) if (g[i] === -1) u.push(i); return u; }

  function bpRun(g, rowMsg, colMsg, iters) {
    for (let it = 0; it < iters; it++) {
      for (let r = 0; r < H; r++) { for (let c = 0; c < W; c++) { const cell = r * W + c; q[c] = g[cell] === -1 ? colMsg[cell] : g[cell]; }
        if (!lineBP(q, W, rowA[r], out)) return false;
        for (let c = 0; c < W; c++) { const cell = r * W + c; if (g[cell] === -1) rowMsg[cell] = 0.5 * rowMsg[cell] + 0.5 * out[c]; } }
      for (let c = 0; c < W; c++) { for (let r = 0; r < H; r++) { const cell = r * W + c; q[r] = g[cell] === -1 ? rowMsg[cell] : g[cell]; }
        if (!lineBP(q, H, colA[c], out)) return false;
        for (let r = 0; r < H; r++) { const cell = r * W + c; if (g[cell] === -1) colMsg[cell] = 0.5 * colMsg[cell] + 0.5 * out[r]; } }
      if (WORK > cap) return false;
    }
    return true;
  }
  function beliefs(g, rowMsg, colMsg) {
    const list = [];
    for (let cell = 0; cell < N; cell++) { if (g[cell] !== -1) continue;
      const a = rowMsg[cell] * colMsg[cell], b = (1 - rowMsg[cell]) * (1 - colMsg[cell]);
      const p = a + b > 0 ? a / (a + b) : 0.5;
      list.push([Math.abs(p - 0.5), cell, p]); }
    list.sort((x, y) => y[0] - x[0] || x[1] - y[1]);
    return list;
  }

  const rowP = rows.map(() => new Float64Array(W)), colP = cols.map(() => new Float64Array(H));
  function exactDFS(g, changed) {
    nodes++;
    const [qq, inq] = changed ? queueFor(changed) : allQ();
    if (!propagate(g, qq, inq)) return null;
    const unk = unkList(g);
    if (unk.length === 0) return g;
    if (WORK > cap) return null;
    for (let r = 0; r < H; r++) { for (let c = 0; c < W; c++) { const v = g[r * W + c]; q[c] = v === -1 ? 0.5 : v; } lineBP(q, W, rowA[r], rowP[r]); }
    for (let c = 0; c < W; c++) { for (let r = 0; r < H; r++) { const v = g[r * W + c]; q[r] = v === -1 ? 0.5 : v; } lineBP(q, H, colA[c], colP[c]); }
    const cand = unk.map((cell) => { const r = (cell / W) | 0, c = cell % W;
      const pr = rowP[r][c], pc = colP[c][r]; const a = pr * pc, b = (1 - pr) * (1 - pc); const p = a + b > 0 ? a / (a + b) : 0.5;
      return { cell, p, score: 1 - Math.abs(2 * p - 1) }; }).sort((x, y) => y.score - x.score || x.cell - y.cell).slice(0, 6);
    let best = null;
    for (const { cell, p } of cand) {
      let contra = -1; const gains = [];
      for (const v of [1, 0]) { const g2 = Int8Array.from(g); g2[cell] = v; const [q2, i2] = queueFor([cell]);
        if (!propagate(g2, q2, i2)) { contra = v; gains.push(-1); } else gains.push(unk.length - unkList(g2).length);
        if (WORK > cap) return null; }
      if (contra >= 0) { g[cell] = 1 - contra; return exactDFS(g, [cell]); }
      const gain = Math.min(gains[0], gains[1]) * 4 + Math.max(gains[0], gains[1]);
      if (!best || gain > best.gain) best = { cell, p, gain };
    }
    if (!best) best = { cell: cand[0].cell, p: cand[0].p };
    for (const v of (best.p >= 0.5 ? [1, 0] : [0, 1])) {
      const g2 = Int8Array.from(g); g2[best.cell] = v;
      const r = exactDFS(g2, [best.cell]);
      if (r) return r;
      if (WORK > cap) return null;
    }
    return null;
  }


  function localSearch(g0, belMap, stepBudget) {
    const g = Int8Array.from(g0);
    for (let cell = 0; cell < N; cell++) if (g[cell] === -1) g[cell] = belMap[cell] >= 0.5 ? 1 : 0;
    let seed = 2166136261;
    for (const line of [...rows, ...cols]) for (const v of line) { seed ^= v + 1; seed = Math.imul(seed, 16777619); }
    const rnd = () => { seed |= 0; seed = seed + 0x6D2B79F5 | 0; let t = Math.imul(seed ^ seed >>> 15, 1 | seed); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; };
    const rowFD = rows.map((_, r) => new Int32Array((W + 1) * rowA[r].S)), rowBD = rows.map((_, r) => new Int32Array((W + 1) * rowA[r].S));
    const colFD = cols.map((_, c) => new Int32Array((H + 1) * colA[c].S)), colBD = cols.map((_, c) => new Int32Array((H + 1) * colA[c].S));
    const rowCost = new Int32Array(H), colCost = new Int32Array(W);
    const la = new Int8Array(Math.max(W, H));
    let total = 0;
    const initCosts = () => { total = 0;
      for (let r = 0; r < H; r++) { for (let c = 0; c < W; c++) la[c] = g[r * W + c]; rowCost[r] = lineTables(la, W, rowA[r], rowFD[r], rowBD[r]); total += rowCost[r]; }
      for (let c = 0; c < W; c++) { for (let r = 0; r < H; r++) la[r] = g[r * W + c]; colCost[c] = lineTables(la, H, colA[c], colFD[c], colBD[c]); total += colCost[c]; } };
    const recRow = (r) => { for (let c = 0; c < W; c++) la[c] = g[r * W + c]; const nc = lineTables(la, W, rowA[r], rowFD[r], rowBD[r]); total += nc - rowCost[r]; rowCost[r] = nc; };
    const recCol = (c) => { for (let r = 0; r < H; r++) la[r] = g[r * W + c]; const nc = lineTables(la, H, colA[c], colFD[c], colBD[c]); total += nc - colCost[c]; colCost[c] = nc; };
    initCosts();
    if (total === 0) return g;
    const tabu = new Int32Array(N).fill(-1e9);
    let bestTotal = total, bestG = Int8Array.from(g), stall = 0;
    const viol = [];
    for (let step = 0; step < stepBudget && total > 0; step++) {
      viol.length = 0;
      for (let r = 0; r < H; r++) if (rowCost[r] > 0) viol.push(r);
      for (let c = 0; c < W; c++) if (colCost[c] > 0) viol.push(H + c);
      const li = viol[(rnd() * viol.length) | 0];
      const isR = li < H, idx = isR ? li : li - H, n = isR ? W : H;
      let bestDelta = 1e9; const bestCells = [];
      for (let t = 0; t < n; t++) {
        const cell = isR ? idx * W + t : t * W + idx;
        if (g0[cell] !== -1) continue;
        const r = (cell / W) | 0, c = cell % W;
        for (let cc = 0; cc < W; cc++) la[cc] = g[r * W + cc];
        const rd = flippedCost(la, rowA[r], rowFD[r], rowBD[r], c) - rowCost[r];
        for (let rr = 0; rr < H; rr++) la[rr] = g[rr * W + c];
        const cd = flippedCost(la, colA[c], colFD[c], colBD[c], r) - colCost[c];
        const delta = rd + cd;
        if (step - tabu[cell] < 15 && total + delta >= bestTotal) continue;
        if (delta < bestDelta) { bestDelta = delta; bestCells.length = 0; bestCells.push(cell); }
        else if (delta === bestDelta) bestCells.push(cell);
      }
      let cell;
      if (!bestCells.length || rnd() < 0.05) { const t = (rnd() * n) | 0; cell = isR ? idx * W + t : t * W + idx; if (g0[cell] !== -1) continue; }
      else cell = bestCells[(rnd() * bestCells.length) | 0];
      g[cell] = 1 - g[cell]; tabu[cell] = step;
      recRow((cell / W) | 0); recCol(cell % W);
      if (total < bestTotal) { bestTotal = total; bestG = Int8Array.from(g); stall = 0; } else stall++;
      if (stall > 2500) {
        g.set(bestG); initCosts();
        for (let i = 0; i < 18; i++) { const cell2 = (rnd() * N) | 0; if (g0[cell2] !== -1) continue; g[cell2] = 1 - g[cell2]; recRow((cell2 / W) | 0); recCol(cell2 % W); }
        stall = 0;
      }
    }
    return total === 0 ? g : null;
  }
  let g = new Int8Array(N).fill(-1);
  let rowMsg = new Float64Array(N).fill(0.5), colMsg = new Float64Array(N).fill(0.5);
  const stack = [];
  let changed = null, firstBP = true;
  while (true) {
    const [qq, inq] = changed ? queueFor(changed) : allQ();
    let ok = propagate(g, qq, inq);
    let unk = ok ? unkList(g) : [];
    if (ok && unk.length === 0) break;
    if (ok && unk.length <= 300) {
      const r = exactDFS(Int8Array.from(g), null);
      if (r) { g = r; break; }
      ok = false;
    }
    if (!ok) {
      backtracks++;
      let resumed = false;
      while (stack.length) {
        const f = stack[stack.length - 1];
        if (f.stage === 0) { f.stage = 1; g = Int8Array.from(f.g); rowMsg = Float64Array.from(f.rowMsg); colMsg = Float64Array.from(f.colMsg); g[f.cells[0]] = f.vals[0]; changed = [f.cells[0]]; resumed = true; break; }
        if (f.stage === 1) { f.stage = 2; g = Int8Array.from(f.g); rowMsg = Float64Array.from(f.rowMsg); colMsg = Float64Array.from(f.colMsg); g[f.cells[0]] = 1 - f.vals[0]; changed = [f.cells[0]]; resumed = true; break; }
        stack.pop();
      }
      if (!resumed || WORK > cap) break;
      continue;
    }
    if (WORK > cap) break;
    if (!bpRun(g, rowMsg, colMsg, firstBP ? 24 : 5)) {
      let resumed = false;
      while (stack.length) { const f = stack[stack.length - 1];
        if (f.stage < 2) { f.stage++; g = Int8Array.from(f.g); rowMsg = Float64Array.from(f.rowMsg); colMsg = Float64Array.from(f.colMsg); g[f.cells[0]] = f.stage === 1 ? f.vals[0] : 1 - f.vals[0]; changed = [f.cells[0]]; resumed = true; break; }
        stack.pop(); }
      if (!resumed) break;
      continue;
    }
    firstBP = false;
    const bel = beliefs(g, rowMsg, colMsg);
    const K = unk.length > 1500 ? 24 : unk.length > 700 ? 16 : 10;
    const cells = [], vals = [];
    for (let i = 0; i < Math.min(K, bel.length); i++) { cells.push(bel[i][1]); vals.push(bel[i][2] >= 0.5 ? 1 : 0); }
    stack.push({ g: Int8Array.from(g), rowMsg: Float64Array.from(rowMsg), colMsg: Float64Array.from(colMsg), cells, vals, stage: 0 });
    for (let i = 0; i < cells.length; i++) g[cells[i]] = vals[i];
    changed = cells;
  }
  const solved = unkList(g).length === 0;

  if (solved) return g;
  {
    const g0 = new Int8Array(N).fill(-1);
    const [qq0, inq0] = allQ(); propagate(g0, qq0, inq0);
    const rm = new Float64Array(N).fill(0.5), cm = new Float64Array(N).fill(0.5);
    cap = WORK + 40000;
    bpRun(g0, rm, cm, 60);
    const belMap = new Float64Array(N).fill(0.5);
    for (const [, cell, p] of beliefs(g0, rm, cm)) belMap[cell] = p;
    for (let cell = 0; cell < N; cell++) if (g0[cell] !== -1) belMap[cell] = g0[cell];
    for (const th of [0.44, 0.49, 0.499]) {
      const gg = Int8Array.from(g0);
      for (let cell = 0; cell < N; cell++) if (gg[cell] === -1 && Math.abs(belMap[cell] - 0.5) >= th) gg[cell] = belMap[cell] >= 0.5 ? 1 : 0;
      const [qq, inq] = allQ();
      if (!propagate(gg, qq, inq)) continue;
      cap = WORK + 15000;
      const r = exactDFS(gg, null);
      if (r) { if (STATS) console.error(JSON.stringify({ W, H, work: WORK, solved: true, pass: 'freeze' })); return r; }
    }
    const ls = localSearch(g0, belMap, N > 1500 ? 15000 : 6000);
    if (ls) { if (STATS) console.error(JSON.stringify({ W, H, work: WORK, solved: true, pass: 'ls' })); return ls; }
  }

  const g2 = new Int8Array(N).fill(-1);
  const [qq, inq] = allQ(); propagate(g2, qq, inq);
  const rm = new Float64Array(N).fill(0.5), cm = new Float64Array(N).fill(0.5);
  bpRun(g2, rm, cm, 20);
  for (const [, cell, p] of beliefs(g2, rm, cm)) g2[cell] = p >= 0.5 ? 1 : 0;
  for (let i = 0; i < N; i++) if (g2[i] === -1) g2[i] = 0;
  return g2;
}

for (const id of readdirSync(I).sort()) {
  const lines = readFileSync(join(I, id, 'puzzle.txt'), 'utf8').split('\n');
  const [W, H] = lines[0].trim().split(/\s+/).map(Number);
  const clue = (s) => { const a = (s ?? '').trim().split(/\s+/).filter(Boolean).map(Number); return a.length === 1 && a[0] === 0 ? [] : a; };
  const rows = [], cols = [];
  for (let r = 0; r < H; r++) rows.push(clue(lines[1 + r]));
  for (let c = 0; c < W; c++) cols.push(clue(lines[1 + H + c]));
  const budget = W * H > 1500 ? 50000 : W * H > 800 ? 25000 : 8000;
  const g = solve(W, H, rows, cols, budget);
  const out = [];
  for (let r = 0; r < H; r++) { let s = ''; for (let c = 0; c < W; c++) s += g[r * W + c] === 1 ? '#' : '.'; out.push(s); }
  mkdirSync(join(O, id), { recursive: true });
  writeFileSync(join(O, id, 'solution.txt'), out.join('\n') + '\n');
}
