// 報導頁的模擬圖：在瀏覽器裡用 sim.js 跑同一批車好幾次，把每台車每 0.5 秒的位置記下來播放。
// 畫面上的每一台車都是模擬結果，不是手擺的。
//   問題一：同一批車（含龜車），規則都是「後面有車就讓」，只改龜車讓不讓。
//   問題二到四：另一批車（沒有龜車），只改規則：現在的做法（A）／超完車一律回中線（B）／後面有車就讓（C）。
(async function () {
  const SITE = '台中', FLOW = 1800, DT = 0.5, ROAD = 10000;
  const S = await fetch('data/sites.json').then(r => r.json());
  const P = S[SITE], LIM = P.limit;
  const opt = { tau: 0.5, lcdur: 3, pleft: P.lane.pleft, pright: P.lane.pright, v3: 1 };
  const tick = () => new Promise(r => setTimeout(r, 0));

  // 把一次模擬錄下來：X 位置、L 車道（×80，換道途中是小數）
  function record(cars, rule, sticky, hold, rec0, rec1) {
    const N = cars.arr.length, NS = Math.round((rec1 - rec0) / DT);
    const X = new Float32Array(NS * N).fill(NaN), L = new Uint8Array(NS * N);
    const r = sim(cars, rule, P.lane.rate, sticky, hold, (t, m, ix, x, v, ln, typ, st, entry, hd, fr, lcu) => {
      if (t < rec0 || t >= rec1) return;
      const o = Math.round((t - rec0) / DT) * N;
      for (let h = 0; h < m; h++) {
        const i = ix[h]; let lane = ln[i];
        if (lcu[i] > t && fr[i] >= 0) lane += (fr[i] - ln[i]) * (lcu[i] - t) / opt.lcdur;
        X[o + i] = x[i]; L[o + i] = Math.round(lane * 80);
      }
    }, opt);
    return { X, L, N, NS, rec0, rec1, entry: r.entry, end: r.end };
  }
  const pos = (R, i, tt) => {
    const f = (tt - R.rec0) / DT, s0 = Math.floor(f), a = f - s0, N = R.N;
    if (s0 < 0 || s0 >= R.NS - 1) return null;
    const x0 = R.X[s0 * N + i]; if (!isFinite(x0)) return null;
    const x1 = R.X[(s0 + 1) * N + i], l0 = R.L[s0 * N + i] / 80, l1 = R.L[(s0 + 1) * N + i] / 80;
    return isFinite(x1) ? [x0 + (x1 - x0) * a, l0 + (l1 - l0) * a] : [x0, l0];
  };
  // 跟拍：對照組（虛線框）那次，這台車開到 xq 的時間；用來算「多花／省下幾秒」
  function follow(act, ghost, tgt) {
    const N = act.N, gx = s => { if (s < 0) return -Infinity; const v = ghost.X[s * N + tgt]; return isFinite(v) ? v : (ghost.rec0 + s * DT < ghost.entry[tgt] + 1 ? -Infinity : Infinity); };
    const ghostTimeAt = xq => {
      let lo = 0, hi = ghost.NS - 1;
      while (lo < hi) { const md = (lo + hi) >> 1; if (!(gx(md) >= xq)) lo = md + 1; else hi = md; }
      const v1 = gx(lo), v0 = gx(lo - 1);
      return ghost.rec0 + (lo - 1) * DT + (isFinite(v0) && v1 > v0 ? (xq - v0) / (v1 - v0) * DT : DT);
    };
    const ax = s => act.X[s * N + tgt], T = s => act.rec0 + s * DT;
    let t0 = act.entry[tgt] + 2;
    for (let s = Math.ceil((t0 - act.rec0) / DT); s < act.NS; s++) {
      const x = ax(s); if (!isFinite(x)) break;
      if (Math.abs(T(s) - ghostTimeAt(x)) > 0.4) { t0 = Math.max(t0, T(s) - 15); break; }
    }
    const t1 = Math.min(act.end[tgt] - 1, act.rec1 - 2);
    let peak = t1 - 1, best = -1;
    for (let s = Math.ceil((t0 - act.rec0) / DT); T(s) < t1; s++) {
      const x = ax(s); if (!isFinite(x)) continue; const d = Math.abs(T(s) - ghostTimeAt(x));
      if (d > best) { best = d; peak = T(s); }
    }
    return { act, ghost, tgt, t0, t1, peak, ghostTimeAt };
  }

  // ── 問題一：龜車那批。挑「想超速 12～22 公里、被拖最久」的一台；第一批先用驗算好的第 250 台 ──
  const pickTurtle = (made, stick, A, B, i) => {
    const w = made.cars.wish[i] * 3.6;
    if (!made.measured[i] || stick[i] || made.cars.typ[i] || w < LIM + 12 || w > LIM + 22) return null;
    if (made.cars.arr[i] < 360 || B.end[i] > 1470) return null;
    const d = B.end[i] - A.end[i]; return d > 8 && d < 60 ? d : null;
  };
  const prepT = seed => { const made = makeCars(S, SITE, FLOW, seed, 0.09, -20), N = made.cars.arr.length;
    const stick = new Uint8Array(N); for (const i of made.locked) stick[i] = 1; return { made, stick, N }; };
  // 一批車：跑兩次（龜車會讓／不讓），挑跟拍的車，並算這一批「很趕的人」平均多花幾秒
  function buildTurtle(seed, hint) {
    const { made, stick, N } = prepT(seed);
    const A = sim(made.cars, 2, P.lane.rate, new Uint8Array(N), 180, null, opt), B = sim(made.cars, 2, P.lane.rate, stick, 180, null, opt);
    let pick = hint != null && N > hint && pickTurtle(made, stick, A, B, hint) ? hint : null;
    if (pick == null) { let bd = 0; for (let i = 0; i < N; i++) { const d = pickTurtle(made, stick, A, B, i); if (d && d > bd) { bd = d; pick = i; } } }
    if (pick == null) return null;
    let sum = 0, n = 0;
    for (let i = 0; i < N; i++) if (made.measured[i] && !made.cars.typ[i] && !stick[i] && made.cars.wish[i] * 3.6 >= LIM + 10) { sum += B.end[i] - A.end[i]; n++; }
    const T = { cars: made.cars, stick, seed, avgFast: n ? sum / n : 0 };
    T.base = record(T.cars, 2, new Uint8Array(N), 180, 300, 1500);
    T.slow = record(T.cars, 2, stick, 180, 300, 1500);
    T.F1 = follow(T.slow, T.base, pick);
    return T;
  }
  let T = buildTurtle(1, 250);
  for (let sd = 0; !T && sd < 3; sd++) T = buildTurtle(sd);

  // 圖由 story-ui.js 插進答案下面，等它們出現
  while (!document.querySelector('.sim[data-scene="q4"]')) await new Promise(r => setTimeout(r, 50));
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches, FONT = '"Story Sans","Noto Sans TC",system-ui';
  const PAN0 = 700, PAN1 = 980;  // 鏡頭從 1.2 公里移到約 9.7 公里，不開出路段
  const R = { ready: false };
  const SCENES = {
    road: () => ({ pan: T.base, cars: T.cars, labels: true }),
    q1: () => ({ f: T.F1, cars: T.cars, holding: true, ghost: '龜車會讓那次' }),
    q2: () => R.ready && { f: R.F2, cars: R.cars, ghost: '現在做法' },
    q3: () => R.ready && { pan: R.B, cars: R.cars, count: true },
    q4: () => R.ready && { f: R.F4, cars: R.cars, ghost: '現在做法' },
  };
  const figs = [...document.querySelectorAll('.sim[data-scene]')].map(el => {
    const g = { el, key: el.dataset.scene, cv: el.querySelector('canvas'), hud: el.querySelector('.shud span'),
      lostN: el.querySelector('.slost b'), lostT: el.querySelector('.slost span'), t: PAN0, fade: 0, paused: RM, labels: [], vis: false, sc: null };
    g.ctx = g.cv.getContext('2d'); g.hudText = g.hud.textContent;
    const bP = el.querySelector('.pause'), bR = el.querySelector('.replay');
    const sync = () => { bP.textContent = g.paused ? '播放' : '暫停'; };
    bP.onclick = () => { g.paused = !g.paused; sync(); }; sync();
    if (bR) bR.onclick = () => { if (!g.sc) return; g.t = g.sc.f ? g.sc.f.t0 : PAN0; g.fade = 0; g.paused = false; sync(); };
    g.reset = () => { g.sc = SCENES[g.key](); g.labels = []; g.fade = 0;
      g.hud.textContent = g.sc ? g.hudText : '準備這一段的模擬…';
      if (g.sc) g.t = g.sc.f ? (RM ? g.sc.f.peak : g.sc.f.t0) : (RM && !g.sc.count ? PAN1 - 1 : PAN0); };
    g.reset();
    return g;
  });
  const fig = k => figs.find(g => g.key === k);
  const setWish = (k, i, cars) => { const e = fig(k).el.querySelector('.tw'); if (e) e.textContent = Math.round(cars.wish[i] * 3.6); };
  setWish('q1', T.F1.tgt, T.cars);

  // 問題一：換一批車再跑。第一批固定供重現；按鈕每次抽新的 seed，共顯示 10 批。
  { const g = fig('q1'), bA = g.el.querySelector('.again'), runsEl = g.el.querySelector('.runs');
    const batches = [T.avgFast], usedSeeds = new Set([T.seed]);
    const freshSeed = () => { let seed; do seed = crypto.getRandomValues(new Uint32Array(1))[0] % 1000000000; while (usedSeeds.has(seed)); usedSeeds.add(seed); return seed; };
    const show = () => { runsEl.innerHTML = '這一批的結果（各批很趕群平均）：' + batches.map((v, j) => `<b>第 ${j + 1} 批 +${v.toFixed(1)} 秒</b>`).join('、') + '。正式實驗 20 批的群組中位數另為 +14.5 秒。'; };
    show();
    bA.onclick = () => {
      bA.disabled = true; bA.textContent = '換車中…'; g.hud.textContent = '正在用新 seed 跑一批車…';
      setTimeout(() => {
        let nt = null, attempts = 0; while (!nt && attempts++ < 20) nt = buildTurtle(freshSeed());
        if (nt) { T = nt; batches.push(T.avgFast); show(); setWish('q1', T.F1.tgt, T.cars); fig('road').reset(); }
        g.reset(); g.paused = false; g.el.querySelector('.pause').textContent = '暫停';
        const done = batches.length >= 10;
        bA.textContent = done ? '十批都跑過了' : '換一批車再跑'; bA.disabled = done;
      }, 30);
    };
  }

  // ── 問題二到四：沒有龜車的另一批（第 2 批），在背景算 ──
  async function buildRules() {
    await new Promise(r => setTimeout(r, 800));
    const made = makeCars(S, SITE, FLOW, 2, 0, 0), cars = made.cars, N = cars.arr.length, none = new Uint8Array(N);
    R.cars = cars;
    R.A = record(cars, 0, none, 0, 400, 1300); await tick();
    R.B = record(cars, 1, none, 0, 400, 1300); await tick();
    R.C = record(cars, 2, none, 0, 400, 1300); await tick();
    // 挑一台結果接近同一種人中位數的車（不挑最極端的）
    const typical = (act, lo, hi) => {
      const ds = [];
      for (let i = 0; i < N; i++) {
        const w = cars.wish[i] * 3.6;
        if (!made.measured[i] || cars.typ[i] || w <= lo || w > hi) continue;
        if (cars.arr[i] < 460 || act.end[i] > 1270 || R.A.end[i] > 1270) continue;
        ds.push([i, act.end[i] - R.A.end[i]]);
      }
      const v = ds.map(d => d[1]).sort((a, b) => a - b), md = v[Math.floor(v.length / 2)];
      ds.sort((a, b) => Math.abs(a[1] - md) - Math.abs(b[1] - md));
      const hit = ds.find(d => Math.sign(d[1]) === Math.sign(md) && Math.abs(d[1]) >= 1) || ds[0];
      return { i: hit[0], d: hit[1], md, n: ds.length };
    };
    const q2 = typical(R.B, LIM - 10, LIM), q4 = typical(R.C, LIM + 10 + 1e-6, 999);
    R.q2 = q2; R.q4 = q4;
    R.F2 = follow(R.B, R.A, q2.i); R.F4 = follow(R.C, R.A, q4.i);
    setWish('q2', q2.i, cars); setWish('q4', q4.i, cars);
    fig('q4').el.querySelector('.tw').textContent = '超過 120';
    const setCarDiff = (key, d) => { const e = fig(key).el.querySelector('.car-diff'); if (e) e.textContent = `${d < 0 ? '快' : '多花'} ${Math.abs(d).toFixed(1)} 秒`; };
    setCarDiff('q2', q2.d); setCarDiff('q4', q4.d);
    // 問題三：整條路上每 0.5 秒累計「開始換車道」的次數
    const cum = run => { const c = new Int32Array(run.NS); for (let s = 1; s < run.NS; s++) { let k = 0; const o = s * N, p = o - N;
      for (let i = 0; i < N; i++) if (run.L[o + i] % 80 && !(run.L[p + i] % 80) && isFinite(run.X[o + i]) && isFinite(run.X[p + i])) k++; c[s] = c[s - 1] + k; } return c; };
    R.cumA = cum(R.A); R.cumB = cum(R.B);
    R.ready = true; window.__storyRules = R; window.__storyT = () => T;
    for (const k of ['q2', 'q3', 'q4']) fig(k).reset();
  }

  // ── 畫面：每張圖各畫各的，只畫看得到的 ──
  function pickLabels(g, Rn, W, sxm, camX) {
    const vis = [], cars = g.sc.cars;
    for (let i = 0; i < Rn.N; i++) {
      if (cars.typ[i]) continue; const p = pos(Rn, i, g.t); if (!p) continue;
      const px = (p[0] - camX) * sxm + W / 2; if (px < W * 0.15 || px > W * 0.9) continue;
      vis.push([i, cars.wish[i] * 3.6]);
    }
    vis.sort((a, b) => a[1] - b[1]);
    return vis.length < 3 ? [] : [vis[0], vis[Math.floor(vis.length / 2)], vis[vis.length - 1]].map(v => v[0]);
  }
  function draw(g, dtw) {
    const { cv, ctx } = g, sc = g.sc;
    const W = cv.clientWidth, H = cv.clientHeight, dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = '#0c0b09'; ctx.fillRect(0, 0, W, H);
    if (!sc) return;
    const mobile = W < 640, meters = mobile ? 150 : 300, sxm = W / meters;
    const LH = Math.min(70, Math.max(38, H * 0.17)), top = H * (mobile ? 0.5 : 0.55) - 1.5 * LH;
    const f = sc.f, Rn = f ? f.act : sc.pan, cars = sc.cars;
    let camX;
    if (f) {
      if (!g.paused) { g.t += dtw * 3; if (g.t > f.t1) { g.t = f.t0; g.fade = 0; } }
      const p = pos(Rn, f.tgt, g.t); camX = p ? p[0] + meters * (mobile ? 0.05 : 0.12) : (g.camX || 0);
    } else {
      if (!g.paused) { g.t += dtw * (sc.count ? 3 : 1.5); if (g.t > PAN1) { g.t = PAN0; g.fade = 0; } }
      camX = 1200 + (g.t - PAN0) * 30.5;
    }
    g.camX = camX; const t = g.t;
    g.fade = Math.min(1, g.fade + dtw * 4); const fade = g.fade;
    // 路面
    ctx.globalAlpha = fade;
    const rg = ctx.createLinearGradient(0, top - LH * 0.45, 0, top + 3.45 * LH);
    rg.addColorStop(0, '#191714'); rg.addColorStop(0.5, '#23211d'); rg.addColorStop(1, '#191714');
    ctx.fillStyle = rg; ctx.fillRect(0, top - LH * 0.45, W, 3 * LH + LH * 0.9);
    ctx.fillStyle = '#d9a93a'; ctx.fillRect(0, top - 2, W, 3);
    ctx.fillStyle = '#cfc8ba'; ctx.fillRect(0, top + 3 * LH - 1, W, 3);
    ctx.fillStyle = 'rgba(241,236,225,.55)';
    const dashOff = ((camX % 30) + 30) % 30;
    for (let l = 1; l < 3; l++) for (let m = -dashOff - meters / 2 - 30; m < meters / 2 + 30; m += 30) ctx.fillRect(W / 2 + m * sxm, top + l * LH - 1, 10 * sxm, 2);
    ctx.globalAlpha = fade * 0.9; ctx.font = '600 12px ' + FONT;
    ['內線', '中線', '外線'].forEach((nm, k) => { ctx.fillStyle = 'rgba(12,11,9,.75)'; ctx.fillRect(10, top + k * LH + LH / 2 - 10, 38, 20); ctx.fillStyle = '#a39b8b'; ctx.fillText(nm, 17, top + k * LH + LH / 2 + 4); });
    ctx.globalAlpha = fade;
    ctx.fillStyle = 'rgba(163,155,139,.8)'; ctx.font = '12px ' + FONT;
    ctx.fillText('車往右開 →', 10, top + 3.45 * LH + 18);
    if (!f) for (let k = Math.ceil((camX - meters / 2) / 100) * 100; k < camX + meters / 2; k += 100) {
      if (k < 0 || k > ROAD) continue;
      const px = (k - camX) * sxm + W / 2; ctx.fillRect(px, top + 3 * LH + LH * 0.45, 1, 6);
      if (k % 500 === 0 && px > 90) ctx.fillText((k / 1000).toFixed(1) + ' 公里', px + 4, top + 3 * LH + LH * 0.45 + 18);
    }
    const drawCar = (px, lane, len, col, alpha, outline) => {
      const h = LH * (len > LH * 1.2 ? 0.46 : 0.38), y = top + lane * LH + (LH - h) / 2;
      ctx.globalAlpha = fade * alpha;
      ctx.beginPath(); ctx.roundRect(px - len, y, len, h, Math.min(5, h / 3));
      if (outline) { ctx.setLineDash([5, 4]); ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.stroke(); ctx.setLineDash([]); }
      else {
        ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3; ctx.fillStyle = col; ctx.fill(); ctx.restore();
        ctx.fillStyle = 'rgba(12,11,9,.32)';
        if (len > LH * 1.2) ctx.fillRect(px - len * 0.24, y + 2, 2, h - 4);
        else { ctx.fillRect(px - len * 0.34, y + h * 0.16, len * 0.12, h * 0.68); ctx.fillRect(px - len * 0.86, y + h * 0.2, len * 0.08, h * 0.6); }
      }
    };
    const showLab = sc.labels && fade > 0.9;
    if (showLab && (g.labels.length === 0 || g.labels.some(i => { const p = pos(Rn, i, t); if (!p) return true; const px = (p[0] - camX) * sxm + W / 2; return px < 30 || px > W - 10; }))) g.labels = pickLabels(g, Rn, W, sxm, camX);
    const tags = [];
    for (let i = 0; i < Rn.N; i++) {
      const p = pos(Rn, i, t); if (!p) continue;
      const px = (p[0] - camX) * sxm + W / 2; if (px < -40 || px > W + 60) continue;
      const big = cars.typ[i] > 0, len = Math.max(LH * (big ? 1.5 : 0.85), (big ? 14 : 4.6) * sxm);
      const holding = sc.holding && T.stick[i] && p[1] < 0.5 && t - T.slow.entry[i] < 180;
      const changing = sc.count && Math.abs(p[1] - Math.round(p[1])) > 0.02;
      let col = big ? '#8a8273' : '#f1ece1', a = 1;
      if (holding || changing) col = '#db4a3a';
      if (f && i !== f.tgt && !holding) a = 0.4;
      if (sc.labels && g.labels.length && !g.labels.includes(i)) a = 0.55;
      drawCar(px, p[1], len, col, a, false);
      if (showLab && g.labels.includes(i)) tags.push([px - len / 2, top + p[1] * LH, '想開 ' + Math.round(cars.wish[i] * 3.6)]);
      if (f && i === f.tgt) tags.push([px - len / 2, top + p[1] * LH, '這台', true]);
    }
    if (f) { // 虛線框：同一台車在對照那次的位置
      const gp = pos(f.ghost, f.tgt, t), p = pos(Rn, f.tgt, t);
      if (gp && p) {
        const gx = (gp[0] - camX) * sxm + W / 2, px = (p[0] - camX) * sxm + W / 2, gap = gp[0] - p[0];
        const gxc = Math.max(60, Math.min(gx, W - 4));
        if (gx > -40 && gx < W + 40) drawCar(gxc, gp[1], Math.max(LH * 0.85, 4.6 * sxm), '#f1ece1', 0.9, true);
        ctx.globalAlpha = fade; ctx.fillStyle = '#f1ece1'; ctx.font = '13px ' + FONT;
        if (gx > W - 4) { ctx.textAlign = 'right'; ctx.fillText(`${sc.ghost}的這台車在更前面 →`, W - 8, top + gp[1] * LH - 8); }
        if (gx < 60) { ctx.textAlign = 'left'; ctx.fillText(`← ${sc.ghost}的這台車在後面`, 56, top + gp[1] * LH - 8); }
        ctx.textAlign = 'left';
        if (Math.abs(gap) > 3) {
          const yy = top + 3.45 * LH + 8;
          ctx.strokeStyle = gap > 0 ? '#db4a3a' : '#f1ece1'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]);
          ctx.beginPath(); ctx.moveTo(px, yy); ctx.lineTo(gxc, yy); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = gap > 0 ? '#f0a79c' : '#f1ece1'; ctx.font = '600 12px ' + FONT; ctx.textAlign = 'center';
          ctx.fillText((gap > 0 ? '落後 ' : '領先 ') + Math.round(Math.abs(gap)) + ' 公尺', Math.max(130, (px + gxc) / 2), yy + 16); ctx.textAlign = 'left';
        }
        const lost = t - f.ghostTimeAt(p[0]);
        g.lostN.textContent = (lost >= 0.05 ? '+' : lost <= -0.05 ? '−' : '') + Math.abs(lost).toFixed(1) + ' 秒';
        g.lostN.style.color = lost >= 0.05 ? 'var(--red)' : 'var(--paper)';
        g.lostT.textContent = lost <= -0.05 ? '這台車已經省下的時間' : '這台車已經多花的時間';
      }
    }
    if (sc.count) {
      const s0 = Math.round((PAN0 - R.B.rec0) / DT), s = Math.max(s0, Math.min(R.B.NS - 1, Math.round((t - R.B.rec0) / DT)));
      const a = R.cumA[s] - R.cumA[s0], b = R.cumB[s] - R.cumB[s0];
      g.lostN.textContent = (b - a > 0 ? '+' : b - a < 0 ? '−' : '') + Math.abs(b - a) + ' 次'; g.lostN.style.color = 'var(--red)';
      g.lostT.textContent = `這一批・700～980 秒窗原始累計：現在 ${a} 次，一律回中線 ${b} 次`;
    }
    ctx.globalAlpha = fade; ctx.font = '600 13px ' + FONT; ctx.textAlign = 'center';
    for (const [x, y, s, hi] of tags) {
      const w = ctx.measureText(s).width + 14, yy = y - 4;
      ctx.fillStyle = hi ? '#f1ece1' : 'rgba(22,20,15,.95)'; ctx.beginPath(); ctx.roundRect(x - w / 2, yy - 22, w, 20, 6); ctx.fill();
      ctx.strokeStyle = '#5a5247'; ctx.lineWidth = 1; if (!hi) ctx.stroke();
      ctx.fillStyle = hi ? '#0c0b09' : '#f1ece1'; ctx.fillText(s, x, yy - 7);
    }
    ctx.textAlign = 'left'; ctx.globalAlpha = 1;
  }
  const io = new IntersectionObserver(es => { for (const e of es) { const g = figs.find(q => q.el === e.target); g.vis = e.isIntersecting; } }, { rootMargin: '50px 0px' });
  figs.forEach(g => io.observe(g.el));
  let last = performance.now();
  (function loop(now) {
    const dtw = Math.min(0.1, (now - last) / 1000); last = now;
    for (const g of figs) if (g.vis) draw(g, dtw);
    requestAnimationFrame(loop);
  })(last);
  buildRules();
})();
