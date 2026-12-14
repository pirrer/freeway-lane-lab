// 在背景跑實驗：對照組（現行規則 A、沒有指定慢車）與你的設定，同一批車配對比較。
importScripts('sim.js');

function groupsOf(made) {
  const { cars, low, limitKmh } = made, N = cars.arr.length;
  const excl = new Uint8Array(N); for (const i of low) excl[i] = 1;
  const g = { slow10: [], atLimit: [], over10: [], overMore: [] };
  for (let i = 0; i < N; i++) {
    if (excl[i] || cars.route[i] === 3) continue;
    const w = cars.wish[i] * 3.6;
    if (w <= limitKmh - 10) g.slow10.push(i);
    else if (w <= limitKmh + 1e-6) g.atLimit.push(i);
    else if (w <= limitKmh + 10) g.over10.push(i);
    else g.overMore.push(i);
  }
  return g;
}

onmessage = (ev) => {
  const { P, site, flow, keepException, slowOn, slowShare, hold, seeds } = ev.data;
  const rows = [];
  let frames = null;
  for (let s = 0; s < seeds; s++) {
    const made = makeCars(P, site, flow, s, slowOn ? slowShare : 0.2, 95);
    const N = made.cars.arr.length;
    const none = new Uint8Array(N);
    const stick = new Uint8Array(N); if (slowOn) for (const i of made.locked) stick[i] = 1;
    const rec = s === 0 ? { base: [], alt: [] } : null;
    const recorder = (arr) => (t, m, ix, x, v, ln, typ, sticky, entry, hd) => {
      if (Math.round(t * 2) % 2) return;
      const snap = new Float32Array(m * 4);
      for (let h = 0; h < m; h++) {
        const i = ix[h];
        snap[h * 4] = x[i]; snap[h * 4 + 1] = ln[i];
        snap[h * 4 + 2] = typ[i] > 0 ? 1 : 0;
        snap[h * 4 + 3] = sticky[i] && ln[i] === 0 && t - entry[i] < hd ? 1 : 0;
      }
      arr.push(snap);
    };
    const a = sim(made.cars, 0, 0.28, none, 180, rec ? recorder(rec.base) : null);
    const b = sim(made.cars, keepException ? 0 : 1, 0.28, stick, hold, rec ? recorder(rec.alt) : null);
    if (rec) frames = rec;
    const G = groupsOf(made), out = { seed: s };
    for (const k in G) {
      const ids = G[k]; let d = 0;
      for (const i of ids) d += (b.end[i] - made.cars.arr[i]) - (a.end[i] - made.cars.arr[i]);
      out[k] = ids.length ? d / ids.length : NaN; out['n_' + k] = ids.length;
    }
    out.changes = b.laneChanges * 1000 / b.km - a.laneChanges * 1000 / a.km;
    out.hard = b.hardBrakes * 1000 / b.km - a.hardBrakes * 1000 / a.km;
    rows.push(out);
    postMessage({ type: 'progress', done: s + 1, seeds });
  }
  postMessage({ type: 'done', rows, frames }, frames ? [] : []);
};
