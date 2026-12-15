// 在背景跑實驗，同一批車配對比較。
// 沒有龜車時：對照＝現行做法（規則 A），另一次＝你選的規則。有龜車時：兩次都用你選的規則，對照的龜車會照規則回中線，另一次的龜車待在內線不走。
importScripts('sim.js');

const GROUPS = { slow10: (w, L) => w <= L - 10, atLimit: (w, L) => w > L - 10 && w <= L + 1e-6, over10: (w, L) => w > L + 1e-6 && w <= L + 10, overMore: (w, L) => w > L + 10 };

onmessage = (ev) => {
  const { S, site, flow, rule, slowOn, slowShare, hold, offset, realistic, seeds, seedStart = 0 } = ev.data;
  const opt = { tau: realistic ? 0.5 : 0, lcdur: realistic ? 3 : 0, pleft: S[site].lane.pleft, pright: S[site].lane.pright, v3: 1 };
  const rate = S[site].lane.rate, limit = S[site].limit;
  const rows = [];
  let frames = null;
  for (let s = 0; s < seeds; s++) {
    const seed = (seedStart + s) >>> 0;
    const made = makeCars(S, site, flow, seed, slowOn ? slowShare : 0, offset);
    const N = made.cars.arr.length;
    const none = new Uint8Array(N);
    const stick = new Uint8Array(N); if (slowOn) for (const i of made.locked) stick[i] = 1;
    const rec = s === 0 ? { base: [], alt: [] } : null;
    const recorder = (out) => (t, m, ix, x, v, ln, typ, sticky, entry, hd, fr, lcu) => {
      if (Math.round(t * 2) % 2) return;
      const snap = new Float32Array(m * 4);
      for (let h = 0; h < m; h++) {
        const i = ix[h];
        let lane = ln[i];
        if (opt.lcdur > 0 && lcu[i] > t && fr[i] >= 0) { const k = (lcu[i] - t) / opt.lcdur; lane = ln[i] + (fr[i] - ln[i]) * k; }
        snap[h * 4] = x[i]; snap[h * 4 + 1] = lane;
        snap[h * 4 + 2] = typ[i] > 0 ? 1 : 0;
        snap[h * 4 + 3] = sticky[i] && ln[i] === 0 && t - entry[i] < hd ? 1 : 0;
      }
      out.push(snap);
    };
    const a = sim(made.cars, slowOn ? rule : 0, rate, none, 180, rec ? recorder(rec.base) : null, opt);
    const b = sim(made.cars, rule, rate, stick, hold, rec ? recorder(rec.alt) : null, opt);
    if (rec) frames = rec;
    const out = { seed };
    for (const k in GROUPS) {
      let d = 0, n = 0;
      for (let i = 0; i < N; i++) {
        if (!made.measured[i] || stick[i] || !GROUPS[k](made.cars.wish[i] * 3.6, limit)) continue;
        d += b.end[i] - a.end[i]; n++;
      }
      out[k] = n ? d / n : NaN; out['n_' + k] = n;
    }
    out.changes = b.laneChanges * 1000 / b.km - a.laneChanges * 1000 / a.km;
    out.hard = b.hardBrakes * 1000 / b.km - a.hardBrakes * 1000 / a.km;
    rows.push(out);
    postMessage({ type: 'progress', done: s + 1, seeds });
  }
  postMessage({ type: 'done', rows, frames });
};
