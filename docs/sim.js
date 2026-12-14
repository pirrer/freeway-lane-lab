// 三車道高速公路模擬：model/engine.py 的逐行 JavaScript 移植（網站用）。
// 同一批車輸入時，輸出與 Python 版一致（見 scripts/04_check_js.py）。opt：tau 反應延遲秒數、lcdur 換道秒數、pleft、pright 換道機率、v3 第 3 版行為開關（說明見 model/engine.py）。
// 車道 0＝內側、1＝中線、2＝外側、3＝加速車道。rule 0＝A（開到速限可留內線）、1＝B（拿掉例外）、2＝C。

function sim(c, rule, rate, sticky, hold, onStep, opt) {
  opt = opt || {};
  const tau = opt.tau || 0, lcdur = opt.lcdur || 0, pleft = opt.pleft === undefined ? 0.38 : opt.pleft, pright = opt.pright === undefined ? 0.04 : opt.pright, v3 = opt.v3 || 0;
  const arr = c.arr, route = c.route, typ = c.typ, wish = c.wish, head = c.head, accept = c.accept, key = c.key, limit = c.limit;
  const N = arr.length, dt = 0.5, L = 10000, ramp = 5000;
  const K = Math.round(tau / dt), xh = [], vh = [];
  for (let k = 0; k <= K; k++) { xh.push(new Float64Array(N + 1)); vh.push(new Float64Array(N + 1)); }
  const fr = new Int32Array(N + 1).fill(-1), lcu = new Float64Array(N + 1);
  const x = new Float64Array(N + 1); x[N] = 1e6;
  const v = new Float64Array(N + 1); v[N] = 50;
  const ln = new Int32Array(N + 1);
  const length = new Float64Array(N + 1);
  for (let i = 0; i < N; i++) length[i] = typ[i] === 0 ? 4.6 : (typ[i] === 1 ? 10 : 16);
  const ix = new Int32Array(N); let m = 0;
  const end = new Float64Array(N).fill(-1), entry = new Float64Array(N).fill(-1);
  const cool = new Float64Array(N), hard = new Uint8Array(N);
  const F = new Int32Array(N * 4), B = new Int32Array(N * 4), last = new Int32Array(4);
  const nxt = new Float64Array(N + 1); nxt[N] = 50;
  const q = [new Int32Array(N), new Int32Array(N), new Int32Array(N), new Int32Array(N)];
  const lo = new Int32Array(4), hi = new Int32Array(4);
  let j = 0;
  const changed = new Float64Array(110);
  let laneChanges = 0, hardBrakes = 0, close15 = 0, km = 0;
  const tt = new Uint8Array(N);
  for (let step = 0; step < 21600; step++) {
    const t = step * dt;
    if (j === N && m === 0 && lo[0] + lo[1] + lo[2] + lo[3] === hi[0] + hi[1] + hi[2] + hi[3]) break;
    while (j < N && arr[j] <= t) { const a = route[j]; q[a][hi[a]] = j; hi[a]++; j++; }
    last.fill(N);
    for (let h = m - 1; h >= 0; h--) { const i = ix[h]; last[ln[i]] = i; if (lcu[i] > t) last[fr[i]] = i; }
    for (let a = 0; a < 4; a++) {
      if (lo[a] === hi[a]) continue;
      const pos = a === 3 ? ramp : 0;
      const z = last[a], gap = x[z] - pos - length[z];
      const i = q[a][lo[a]];
      const speed = (v3 === 1 && a < 3) ? Math.min(wish[i], Math.sqrt(v[z] * v[z] + 4 * Math.max(gap - 2, 0))) : Math.min(wish[i], v[z] + 1, a === 3 ? 21 : 34);
      if (gap < 2 + speed * head[i] * 0.82) continue;
      lo[a]++; ln[i] = a; x[i] = pos; v[i] = speed; entry[i] = t; ix[m] = i; m++;
    }
    for (let h = 1; h < m; h++) {
      const i = ix[h]; let b = h;
      while (b > 0 && x[ix[b - 1]] > x[i]) { ix[b] = ix[b - 1]; b--; }
      ix[b] = i;
    }
    last.fill(N);
    for (let h = 0; h < m; h++) { const i = ix[h]; for (let a = 0; a < 4; a++) B[i * 4 + a] = last[a]; last[ln[i]] = i; if (lcu[i] > t) last[fr[i]] = i; }
    last.fill(N);
    for (let h = m - 1; h >= 0; h--) { const i = ix[h]; for (let a = 0; a < 4; a++) F[i * 4 + a] = last[a]; last[ln[i]] = i; if (lcu[i] > t) last[fr[i]] = i; }
    changed.fill(0);
    for (let h = m - 1; h >= 0; h--) {
      const i = ix[h], a = ln[i]; let b = a; const z = F[i * 4 + a], u = v[i], gap = x[z] - x[i] - length[z];
      if (a !== 3 && (cool[i] > t || (step + i) % 2)) continue;
      let bits = (key[i] + step * 2654435761) % 4294967296;
      bits = Math.imul((bits ^ (bits >>> 16)) >>> 0, 73244475) >>> 0;
      bits = Math.imul((bits ^ (bits >>> 16)) >>> 0, 73244475) >>> 0;
      const r = ((bits ^ (bits >>> 16)) >>> 0) / 4294967296;
      const held = gap < Math.max(17, 3.2 * u) && v[z] + 1.25 < wish[i];
      if (a === 3) b = 2;
      else if (held && a > 0 && (a === 2 || typ[i] === 0) && r < pleft) b = a - 1;
      else if (a === 0 && sticky[i] && t - entry[i] < hold) continue;
      else if (a === 0 && !held && u > 13.89) {
        const k = B[i * 4 + 0];
        const rear = k !== N && x[i] - x[k] < 90 && (v[k] > u + 1 || (v3 === 1 && wish[k] > u + 1));
        if (r < rate && (u < limit - 0.28 || rule === 1 || (rule === 2 && rear))) b = 1;
      }
      else if (a === 1 && !held && r < (typ[i] === 0 ? pright : Math.max(pright, 0.1))) b = 2;
      else if (a === 2 && x[i] > 4700 && x[i] < 5430 && r < 0.15 && F[i * 4 + 3] !== N) b = 1;
      if (b === a) continue;
      const f = F[i * 4 + b], k = B[i * 4 + b];
      const d = x[f] - x[i] - length[f];
      const e = k !== N ? x[i] - x[k] - length[i] : 1e6;
      const g = a !== 3 ? accept[i] : Math.max(0.36, 0.77 - (x[i] - ramp) / 850);
      if (d < 2 + g * u + 1.3 * Math.max(0, u - v[f]) || e < 2 + g * v[k] + 1.3 * Math.max(0, v[k] - u)) continue;
      if (b > a && d < 3 * u && v[f] + 1 < wish[i]) continue;
      if (a < 3 && b < a && d < gap && v[f] <= v[z]) continue;
      const cell = Math.trunc(x[i] / 100) + 1;
      if (changed[cell - 1] + changed[cell] + changed[cell + 1]) continue;
      changed[cell] = 1; ln[i] = b; cool[i] = t + 6;
      if (lcdur > 0) { fr[i] = a; lcu[i] = t + lcdur; }
      if (a !== 3) laneChanges++;
    }
    if (K > 0) { xh[step % (K + 1)].set(x); vh[step % (K + 1)].set(v); }
    const sd = (step + 1) % (K + 1);
    last.fill(N);
    for (let h = m - 1; h >= 0; h--) {
      const i = ix[h], a = ln[i]; let z = last[a]; last[a] = i; const u = v[i];
      let z2 = N;
      if (lcu[i] > t) {
        z2 = last[fr[i]]; last[fr[i]] = i;
        if (z2 !== N && x[z2] - length[z2] >= x[z] - length[z]) z2 = N;
        else if (z2 !== N) { const tmp = z; z = z2; z2 = tmp; }
      }
      let gap = x[z] - x[i] - length[z], w = v[z];
      if (a === 3 && 5499 - x[i] < gap) { gap = 5499 - x[i]; w = 0; }
      if (gap < -0.0001) throw new Error('overlap');
      const p = typ[i] === 0 ? 1.65 : 0.95;
      let gp = gap, wp = w;
      if (K > 0 && z !== N && step >= K && entry[i] <= t - tau && entry[z] <= t - tau && !(a === 3 && 5499 - x[i] <= gap)) {
        const gd = xh[sd][z] - xh[sd][i] - length[z]; wp = vh[sd][z];
        gp = gd - tau * (vh[sd][i] - wp);
      }
      const desired = 2 + Math.max(0, head[i] * u + u * (u - wp) / (2 * Math.sqrt(2.1 * p)));
      let acc = p * (1 - Math.pow(u / wish[i], 4) - Math.pow(desired / Math.max(0.1, gp), 2));
      let g2 = 0, w2 = 0;
      if (z2 !== N) {
        g2 = x[z2] - x[i] - length[z2]; w2 = v[z2];
        if (g2 < -0.0001) throw new Error('overlap2');
        const d2 = 2 + Math.max(0, head[i] * u + u * (u - w2) / (2 * Math.sqrt(2.1 * p)));
        acc = Math.min(acc, p * (1 - Math.pow(u / wish[i], 4) - Math.pow(d2 / Math.max(0.1, g2), 2)));
      }
      if (a === 2 && last[3] !== N && x[last[3]] - x[i] > 10 && x[last[3]] - x[i] < 42 && x[last[3]] > 5250 && u > v[last[3]]) acc = Math.min(acc, -1.3);
      const safe = Math.max(0, Math.sqrt((4 * dt) ** 2 + w * w + 8 * Math.max(0, gap - 0.4)) - 4 * dt);
      const prop = Math.max(0, u + dt * Math.max(-7, acc));
      nxt[i] = Math.min(prop, safe, Math.max(0, w - 8 * dt) + Math.max(0, gap - 0.1) / dt);
      if (z2 !== N) nxt[i] = Math.min(nxt[i], Math.max(0, Math.sqrt((4 * dt) ** 2 + w2 * w2 + 8 * Math.max(0, g2 - 0.4)) - 4 * dt), Math.max(0, w2 - 8 * dt) + Math.max(0, g2 - 0.1) / dt);
      const brake = (u - nxt[i]) / dt >= 3, near = z !== N && u > w && gap < 1.5 * (u - w);
      if (brake && !hard[i]) hardBrakes++;
      if (near && !tt[i]) close15++;
      hard[i] = brake ? 1 : 0; tt[i] = near ? 1 : 0;
    }
    let b = 0;
    for (let h = 0; h < m; h++) {
      const i = ix[h]; v[i] = nxt[i]; x[i] += v[i] * dt; km += v[i] * dt / 1000;
      if (x[i] >= L) end[i] = t + dt - (x[i] - L) / v[i];
      else { ix[b] = i; b++; }
    }
    m = b;
    if (onStep && onStep(t, m, ix, x, v, ln, typ, sticky, entry, hold, fr, lcu) === false) break;
  }
  return { entry, end, laneChanges, hardBrakes, close15, km };
}

// 產生一批車：沿用 model/scenario.py 的設定與分布。瀏覽器版用自己的亂數，數值會與 Python 版接近但不逐位相同。
// S：站點資料（site_params、etc_quantiles、lane_params 合併），flow：主線每小時需求，slowCap：慢車期望速度上限（km/h）。
function mulberry32(a) { return function () { a |= 0; a = a + 0x6D2B79F5 | 0; let t = Math.imul(a ^ a >>> 15, 1 | a); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }; }
function gauss(rnd) { let u = 0, w = 0; while (u === 0) u = rnd(); w = rnd(); return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * w); }
function erf(z) { const s = Math.sign(z); z = Math.abs(z); const t = 1 / (1 + 0.3275911 * z); return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-z * z)); }
const SEND = 1200, WARM = 300;
// slowShare：龜車台數佔主線小客車（不含匝道車）的比例；slowOffset：龜車想開的速度＝速限＋slowOffset（km/h）。與 model/scenario.py 的 slow_offset 定義相同（亂數流不同）。
function makeCars(S, site, flow, seed, slowShare, slowOffset) {
  const p = S[site], lim = p.limit, frac = p.ramp_share, rnd = mulberry32(828700 + 1000 * flow + seed);
  const N = Math.round(flow * (1 + frac) * SEND / 3600);
  const arr = new Float64Array(N); for (let i = 0; i < N; i++) arr[i] = rnd() * SEND; arr.sort();
  const typ = new Int32Array(N), style = new Float64Array(N), head = new Float64Array(N), accept = new Float64Array(N), route = new Int32Array(N), key = new Float64Array(N), wish = new Float64Array(N);
  const clip = (z, a, b) => Math.min(b, Math.max(a, z));
  for (let i = 0; i < N; i++) typ[i] = rnd() < p.heavy_share ? (rnd() < 0.35 ? 2 : 1) : 0;
  for (let i = 0; i < N; i++) style[i] = clip(gauss(rnd), -2.5, 2.5);
  const e0 = p.lane.entry_inner;
  for (let i = 0; i < N; i++) {
    head[i] = clip(1.15 - 0.2 * style[i] + 0.28 * (typ[i] > 0), 0.65, 1.95);
    accept[i] = clip(0.74 - 0.17 * style[i] + 0.12 * (typ[i] > 0), 0.35, 1.35);
    const u = rnd();
    route[i] = typ[i] > 0 ? (u < 0.35 ? 1 : 2) : (u < e0 ? 0 : (u < e0 + 0.35 ? 1 : 2));
    if (rnd() < frac / (1 + frac)) route[i] = 3;
    key[i] = Math.floor(rnd() * 4294967296);
    const pct = 50 * (1 + erf(style[i] / Math.SQRT2)), qs = p.etc[typ[i]];   // ETC 實測車速分布的同一百分位
    const k = Math.min(99, Math.floor(pct));
    wish[i] = Math.max(60, qs[k] + (qs[k + 1] - qs[k]) * (pct - k));
  }
  const inside = []; for (let i = 0; i < N; i++) if (route[i] === 0) inside.push(i);
  for (let i = inside.length - 1; i > 0; i--) { const k = Math.floor(rnd() * (i + 1)); [inside[i], inside[k]] = [inside[k], inside[i]]; }
  let small = 0; for (let i = 0; i < N; i++) if (typ[i] === 0 && route[i] !== 3) small++;
  const locked = inside.slice(0, Math.min(inside.length, Math.round(slowShare * small)));
  for (const i of locked) wish[i] = lim + slowOffset;
  const measured = new Uint8Array(N); for (let i = 0; i < N; i++) measured[i] = arr[i] >= WARM && route[i] !== 3 ? 1 : 0;
  for (let i = 0; i < N; i++) wish[i] /= 3.6;
  return { cars: { arr, route, typ, wish, head, accept, key, limit: lim / 3.6 }, locked, measured, limitKmh: lim };
}

if (typeof module !== 'undefined') module.exports = { sim, makeCars, SEND, WARM };
