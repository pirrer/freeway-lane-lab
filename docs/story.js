// 捲動敘事頁：在瀏覽器裡用 sim.js 跑同一批車兩次（龜車會讓／龜車開 90 待在內線不走，規則都是「後面有車就讓」），把每台車每 0.5 秒的位置記下來播放。
// 畫面上的每一台車都是模擬結果，不是手擺的。
(async function () {
  const SITE = '台中', FLOW = 1800, DT = 0.5, REC0 = 300, REC1 = 1500, NS = Math.round((REC1 - REC0) / DT);
  const S = await fetch('data/sites.json').then(r => r.json());
  const P = S[SITE], LIM = P.limit;
  const opt = { tau: 0.5, lcdur: 3, pleft: P.lane.pleft, pright: P.lane.pright, v3: 1 };
  const hud = document.getElementById('hudT');

  function recorder(N, X, L) {
    return (t, m, ix, x, v, ln, typ, sticky, entry, hd, fr, lcu) => {
      if (t < REC0 || t >= REC1) return;
      const s = Math.round((t - REC0) / DT), o = s * N;
      for (let h = 0; h < m; h++) {
        const i = ix[h]; let lane = ln[i];
        if (lcu[i] > t && fr[i] >= 0) lane += (fr[i] - ln[i]) * (lcu[i] - t) / opt.lcdur;
        X[o + i] = x[i]; L[o + i] = Math.round(lane * 80);
      }
    };
  }
  // 跟拍的車：從前 3 批車裡挑「想超速 12～22 公里、被龜車拖最久」的一台。
  // 挑選結果是第 1 批的第 250 台（scripts 外用同一段程式算過），先直接驗這台；條件不符才重新搜尋。
  const ok = (made, stick, A, B, i) => {
    const w = made.cars.wish[i] * 3.6;
    if (!made.measured[i] || stick[i] || made.cars.typ[i] || w < LIM + 12 || w > LIM + 22) return null;
    if (made.cars.arr[i] < REC0 + 60 || B.end[i] > REC1 - 30) return null;
    const d = B.end[i] - A.end[i]; return d > 8 && d < 60 ? d : null;
  };
  const prep = seed => { const made = makeCars(S, SITE, FLOW, seed, 0.09, -20), N = made.cars.arr.length;
    const stick = new Uint8Array(N); for (const i of made.locked) stick[i] = 1; return { made, stick, N }; };
  let best = null;
  { const { made, stick, N } = prep(1);
    if (N > 250) { const A = sim(made.cars, 2, P.lane.rate, new Uint8Array(N), 180, null, opt), B = sim(made.cars, 2, P.lane.rate, stick, 180, null, opt);
      const d = ok(made, stick, A, B, 250); if (d) best = { seed: 1, i: 250, d, made, stick }; } }
  if (!best) for (let seed = 0; seed < 3; seed++) {
    const made = makeCars(S, SITE, FLOW, seed, 0.09, -20), N = made.cars.arr.length;
    const none = new Uint8Array(N), stick = new Uint8Array(N); for (const i of made.locked) stick[i] = 1;
    const A = sim(made.cars, 2, P.lane.rate, none, 180, null, opt);
    const B = sim(made.cars, 2, P.lane.rate, stick, 180, null, opt);
    for (let i = 0; i < N; i++) {
      const w = made.cars.wish[i] * 3.6;
      if (!made.measured[i] || stick[i] || made.cars.typ[i] || w < LIM + 12 || w > LIM + 22) continue;
      if (made.cars.arr[i] < REC0 + 60 || B.end[i] > REC1 - 30) continue;
      const d = B.end[i] - A.end[i];
      if (d > 8 && d < 60 && (!best || d > best.d)) best = { seed, i, d, made, stick };
    }
  }
  const { made, stick } = best, tgt = best.i, N = made.cars.arr.length, cars = made.cars;
  const run = {};
  for (const [k, st] of [['base', new Uint8Array(N)], ['slow', stick]]) {
    const X = new Float32Array(NS * N).fill(NaN), L = new Uint8Array(NS * N);
    const r = sim(cars, 2, P.lane.rate, st, 180, recorder(N, X, L), opt);
    run[k] = { X, L, entry: r.entry, end: r.end };
  }
  const tgtWish = Math.round(cars.wish[tgt] * 3.6);
  document.getElementById('tWish').textContent = tgtWish;
  // 跟拍時間：從這台車開始落後前 15 秒，到離開路段
  const bx = s => { if (s < 0) return -Infinity; const v = run.base.X[s * N + tgt]; return isFinite(v) ? v : (REC0 + s * DT < run.base.entry[tgt] + 1 ? -Infinity : Infinity); }, sx_ = s => run.slow.X[s * N + tgt];
  function baseTimeAt(xq) { // 沒有龜車那次，這台車開到 xq 的時間
    let lo = 0, hi = NS - 1;
    while (lo < hi) { const md = (lo + hi) >> 1; const v = bx(md); if (!(v >= xq)) lo = md + 1; else hi = md; }
    const v1 = bx(lo), v0 = bx(lo - 1);
    return REC0 + (lo - 1) * DT + (isFinite(v0) && v1 > v0 ? (xq - v0) / (v1 - v0) * DT : DT);
  }
  let follow0 = run.slow.entry[tgt] + 2;
  for (let s = Math.ceil((follow0 - REC0) / DT); s < NS; s++) {
    const xs = sx_(s); if (!isFinite(xs)) break;
    if (REC0 + s * DT - baseTimeAt(xs) > 0.4) { follow0 = Math.max(follow0, REC0 + s * DT - 15); break; }
  }
  const follow1 = Math.min(run.slow.end[tgt] - 1, REC1 - 2);
  let lagPeak = follow1 - 1, lagMax = -1;
  for (let s = Math.ceil((follow0 - REC0) / DT); REC0 + s * DT < follow1; s++) {
    const xs = sx_(s); if (!isFinite(xs)) continue; const lag = REC0 + s * DT - baseTimeAt(xs);
    if (lag > lagMax) { lagMax = lag; lagPeak = REC0 + s * DT; }
  }
  hud.textContent = '國道一號台中段・每小時 1,800 台';

  // ── 畫面 ──
  const cv = document.getElementById('road'), ctx = cv.getContext('2d');
  const lostBox = document.getElementById('lost'), lostN = document.getElementById('lostN');
  let step = 0, t = 700, camX = 0, last = performance.now(), labels = [], fade = 1, paused = false;
  const RM = matchMedia('(prefers-reduced-motion: reduce)').matches, MOB = innerWidth < 768, FONT = '"Story Sans","Noto Sans TC",system-ui';
  const bPause = document.getElementById('bPause'), ctl = document.getElementById('ctl');
  bPause.onclick = () => { paused = !paused; bPause.textContent = paused ? '播放' : '暫停'; };
  document.getElementById('bReplay').onclick = () => { t = follow0; fade = 0; paused = false; bPause.textContent = '暫停'; };
  if (RM) { paused = true; bPause.textContent = '播放'; }
  let wallTimer = 0;
  const pos = (R, i, tt) => {
    const f = (tt - REC0) / DT, s0 = Math.floor(f), a = f - s0;
    if (s0 < 0 || s0 >= NS - 1) return null;
    const x0 = R.X[s0 * N + i]; if (!isFinite(x0)) return null;
    const x1 = R.X[(s0 + 1) * N + i], l0 = R.L[s0 * N + i] / 80, l1 = R.L[(s0 + 1) * N + i] / 80;
    return isFinite(x1) ? [x0 + (x1 - x0) * a, l0 + (l1 - l0) * a] : [x0, l0];
  };
  function setStep(k) {
    if (k === step) return;
    step = k; fade = 0;
    if (k === 2) { t = RM ? lagPeak : follow0; } else if (t > 1150 || t < 600) t = 700;
    labels = [];
    document.querySelectorAll('#prog li').forEach((li, j) => li.classList.toggle('on', j <= k));
    ctl.style.display = k === 2 ? 'flex' : 'none';
    const cms = [...document.querySelectorAll('#wall .cm')];
    clearInterval(wallTimer); cms.forEach(q => { clearTimeout(q._t); q.classList.remove('on'); });
    if (k === 0) {
      if (MOB) { let j = 0; const show = () => { cms.forEach((q, n) => q.classList.toggle('on', n === j)); j = (j + 1) % cms.length; }; show(); if (!RM) wallTimer = setInterval(show, 2600); }
      else cms.forEach((q, j) => { q._t = setTimeout(() => q.classList.add('on'), RM ? 0 : 250 + j * 350); });
    }
    lostBox.style.opacity = k === 2 ? 1 : 0;
    hud.textContent = k === 2 ? '有內線龜車的那一次・畫面快轉 3 倍' : '國道一號台中段・每小時 1,800 台';
  }
  function pickLabels(W, sxm) {
    const vis = [];
    for (let i = 0; i < N; i++) {
      if (cars.typ[i]) continue; const p = pos(run.base, i, t); if (!p) continue;
      const px = (p[0] - camX) * sxm + W / 2; if (px < W * 0.15 || px > W * 0.9) continue;
      vis.push([i, cars.wish[i] * 3.6, px]);
    }
    vis.sort((a, b) => a[1] - b[1]);
    if (vis.length < 3) return [];
    const want = [vis[0], vis[Math.floor(vis.length / 2)], vis[vis.length - 1]];
    return want.map(v => v[0]);
  }
  function frame(now) {
    const dtw = Math.min(0.1, (now - last) / 1000); last = now;
    const W = cv.clientWidth, H = cv.clientHeight, dpr = window.devicePixelRatio || 1;
    if (cv.width !== Math.round(W * dpr) || cv.height !== Math.round(H * dpr)) { cv.width = Math.round(W * dpr); cv.height = Math.round(H * dpr); }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    const mobile = W < 640, meters = mobile ? 150 : 300, sxm = W / meters;
    const LH = Math.min(84, Math.max(48, H * 0.1)), top = (mobile ? H * 0.34 : H * 0.66) - 1.5 * LH;
    // 時間與鏡頭
    const R = step === 2 ? run.slow : run.base;
    if (step === 2) {
      if (!paused) { t += dtw * 3; if (t > follow1) { t = follow0; fade = 0; } }
      const p = pos(R, tgt, t); if (p) camX = p[0] + meters * (mobile ? 0.05 : 0.12);
    } else {
      if (!RM) { t += dtw * 1.5; if (t > 1150) t = 700; }
      camX = 1200 + (t - 700) * 30.5;
    }
    fade = Math.min(1, fade + dtw * 4);
    // 路面
    ctx.fillStyle = '#0c0b09'; ctx.fillRect(0, 0, W, H);
    ctx.globalAlpha = fade;
    const rg = ctx.createLinearGradient(0, top - LH * 0.45, 0, top + 3.45 * LH);
    rg.addColorStop(0, '#191714'); rg.addColorStop(0.5, '#23211d'); rg.addColorStop(1, '#191714');
    ctx.fillStyle = rg; ctx.fillRect(0, top - LH * 0.45, W, 3 * LH + LH * 0.9);
    ctx.fillStyle = '#12110e'; ctx.fillRect(0, top - LH * 0.45, W, 2); ctx.fillRect(0, top + 3.45 * LH - 2, W, 2);
    ctx.fillStyle = '#d9a93a'; ctx.fillRect(0, top - 2, W, 3);
    ctx.fillStyle = '#cfc8ba'; ctx.fillRect(0, top + 3 * LH - 1, W, 3);
    ctx.fillStyle = 'rgba(241,236,225,.55)';
    const dashOff = ((camX % 30) + 30) % 30;
    for (let l = 1; l < 3; l++) for (let m = -dashOff - meters / 2 - 30; m < meters / 2 + 30; m += 30) {
      ctx.fillRect(W / 2 + m * sxm, top + l * LH - 1, 10 * sxm, 2);
    }
    // 車道名稱
    ctx.globalAlpha = fade * 0.9; ctx.font = '600 12px ' + FONT; ctx.fillStyle = '#8c8577';
    ['內線', '中線', '外線'].forEach((nm, k) => { ctx.fillStyle = 'rgba(12,11,9,.75)'; ctx.fillRect(10, top + k * LH + LH / 2 - 10, 38, 20); ctx.fillStyle = '#a39b8b'; ctx.fillText(nm, 17, top + k * LH + LH / 2 + 4); });
    ctx.globalAlpha = fade;
    // 里程（每 100 公尺）
    ctx.fillStyle = 'rgba(163,155,139,.8)'; ctx.font = '12px ' + FONT;
    ctx.fillText('車往右開 →', W - 84, top - LH * 0.45 - 8);
    for (let k = Math.ceil((camX - meters / 2) / 100) * 100; k < camX + meters / 2; k += 100) {
      const px = (k - camX) * sxm + W / 2; ctx.fillRect(px, top + 3 * LH + LH * 0.45, 1, 6);
      if (k % 500 === 0) ctx.fillText((k / 1000).toFixed(1) + ' 公里', px + 4, top + 3 * LH + LH * 0.45 + 14);
    }
    // 車
    const drawCar = (px, lane, len, col, alpha, outline) => {
      const h = LH * (len > LH * 1.2 ? 0.46 : 0.38), y = top + lane * LH + (LH - h) / 2;
      ctx.globalAlpha = fade * alpha;
      ctx.beginPath(); ctx.roundRect(px - len, y, len, h, Math.min(5, h / 3));
      if (outline) { ctx.setLineDash([5, 4]); ctx.lineWidth = 2; ctx.strokeStyle = col; ctx.stroke(); ctx.setLineDash([]); }
      else {
        ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.55)'; ctx.shadowBlur = 8; ctx.shadowOffsetY = 3; ctx.fillStyle = col; ctx.fill(); ctx.restore();
        ctx.fillStyle = 'rgba(12,11,9,.32)';
        if (len > LH * 1.2) ctx.fillRect(px - len * 0.24, y + 2, 2, h - 4);   // 大型車：車頭與貨廂分界
        else { ctx.fillRect(px - len * 0.34, y + h * 0.16, len * 0.12, h * 0.68); ctx.fillRect(px - len * 0.86, y + h * 0.2, len * 0.08, h * 0.6); } // 前後擋風玻璃
      }
    };
    const showLab = step === 1 && fade > 0.9;
    if (showLab && (labels.length === 0 || labels.some(i => { const p = pos(R, i, t); if (!p) return true; const px = (p[0] - camX) * sxm + W / 2; return px < 30 || px > W - 10; }))) labels = pickLabels(W, sxm);
    const tags = [];
    for (let i = 0; i < N; i++) {
      const p = pos(R, i, t); if (!p) continue;
      const px = (p[0] - camX) * sxm + W / 2; if (px < -40 || px > W + 60) continue;
      const big = cars.typ[i] > 0, len = Math.max(LH * (big ? 1.5 : 0.85), (big ? 14 : 4.6) * sxm);
      const holding = step === 2 && stick[i] && p[1] < 0.5 && t - run.slow.entry[i] < 180;
      let col = big ? '#8a8273' : '#f1ece1', a = 1;
      if (holding) col = '#db4a3a';
      if (step === 2 && i !== tgt && !holding) a = 0.4;
      if (step === 1 && labels.length && !labels.includes(i)) a = 0.55;
      drawCar(px, p[1], len, col, a, false);
      if (showLab && labels.includes(i)) tags.push([px - len / 2, top + p[1] * LH, '想開 ' + Math.round(cars.wish[i] * 3.6)]);
      if (step === 2 && i === tgt) tags.push([px - len / 2, top + p[1] * LH, '這台', true]);
    }
    if (step === 2) { // 虛線框：同一台車在沒有龜車那次的位置
      const g = pos(run.base, tgt, t), p = pos(R, tgt, t);
      if (g && p) {
        const gx = (g[0] - camX) * sxm + W / 2;
        if (gx < W + 40) drawCar(Math.min(gx, W - 4), g[1], Math.max(LH * 0.85, 4.6 * sxm), '#f1ece1', 0.9, true);
        if (gx > W - 4) { ctx.globalAlpha = fade; ctx.fillStyle = '#f1ece1'; ctx.font = '13px ' + FONT; ctx.textAlign = 'right'; ctx.fillText('沒被擋的這台車在更前面 →', W - 8, top + g[1] * LH - 8); ctx.textAlign = 'left'; }
        const px = (p[0] - camX) * sxm + W / 2, gap = g[0] - p[0];
        if (gap > 3) { // 兩台之間畫一條虛線，標出落後幾公尺
          const yy = top + 3 * LH + LH * 0.2, x2 = Math.min(gx, W - 4);
          ctx.globalAlpha = fade; ctx.strokeStyle = '#db4a3a'; ctx.lineWidth = 1.5; ctx.setLineDash([4, 4]);
          ctx.beginPath(); ctx.moveTo(px, yy); ctx.lineTo(x2, yy); ctx.stroke(); ctx.setLineDash([]);
          ctx.fillStyle = '#f0a79c'; ctx.font = '600 12px ' + FONT; ctx.textAlign = 'center';
          ctx.fillText('落後 ' + Math.round(gap) + ' 公尺', (px + x2) / 2, yy - 6); ctx.textAlign = 'left';
        }
        const lost = Math.max(0, t - baseTimeAt(p[0]));
        lostN.textContent = '+' + lost.toFixed(1) + ' 秒';
      }
    }
    // 標籤
    ctx.globalAlpha = fade; ctx.font = '600 13px ' + FONT; ctx.textAlign = 'center';
    for (const [x, y, s, hi] of tags) {
      const w = ctx.measureText(s).width + 14, yy = y - 4;
      ctx.fillStyle = hi ? '#f1ece1' : 'rgba(22,20,15,.95)'; ctx.beginPath(); ctx.roundRect(x - w / 2, yy - 22, w, 20, 6); ctx.fill();
      ctx.strokeStyle = '#5a5247'; ctx.lineWidth = 1; if (!hi) ctx.stroke();
      ctx.fillStyle = hi ? '#0c0b09' : '#f1ece1'; ctx.fillText(s, x, yy - 7);
    }
    ctx.textAlign = 'left'; ctx.globalAlpha = 1;
    requestAnimationFrame(frame);
  }
  // 捲動
  const io = new IntersectionObserver(es => { for (const e of es) if (e.isIntersecting) setStep(+e.target.dataset.step); }, { rootMargin: '-45% 0px -45% 0px' });
  document.querySelectorAll('.step').forEach(s => io.observe(s));
  step = -1; setStep(0);
  requestAnimationFrame(frame);
})();
