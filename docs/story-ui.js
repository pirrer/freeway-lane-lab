// 捲動敘事頁的靜態內容：留言卡、四題答案、影片框。不依賴模擬，頁面一打開就顯示。
// 答案數字取自 results/summary.csv：擬真設定、台中、每小時 1,800 台、20 批（見頁面「以上數字」說明）。
const PF = { YouTube: '#c4302b', Instagram: '#c13584', Facebook: '#1877f2' };
const COMMENTS = {
  q1: ['Instagram', '一堆路隊長卡在內線，按喇叭也沒用', 376],
  q2: ['Facebook', '其實參考日本稍作修改就好，超完車就得離開', 283],
  q3: ['Facebook', '台灣的車流量，如果真的內側只用來超車，外側就塞爆了，進進出出最後肯定常有車禍。', 144],
  q4: ['YouTube', '應該規定說，後面有車來必須要切回外側，你管他有無超速', 197],
  w1: ['YouTube', '我怎麼覺得台灣超車道也在右邊車道', 731],
  w2: ['YouTube', '每次下中南部，超車道根本在外側，左側內線永遠都有龜車', 245],
  w3: ['Facebook', '應該把最高速限調到 140 就好，開不到就不要佔', 217],
  w4: ['Instagram', '開太慢合法，開稍快違法，歡迎來到鬼島', 209],
  w5: ['YouTube', '能開 110 表示沒堵車啦', 19],
  w6: ['Instagram', '內側回堵是一堆人想超速的問題，還是有人依速限開在內側的問題，還是兩個都是問題', 8],
};
const AV = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8.5" r="4.5"/><path d="M3 22c0-5 4-8 9-8s9 3 9 8z"/></svg>';
const HEART = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 21s-7.5-4.6-9.6-9.1C.9 8.6 3 5 6.5 5c2 0 3.5 1.1 4.5 2.6C12 6.1 13.5 5 15.5 5 19 5 21.1 8.6 19.6 11.9 17.5 16.4 12 21 12 21z"/></svg>';
function commentHTML(key) {
  const [pf, text, likes] = COMMENTS[key];
  return `<div class="cm"><div class="cm-h"><span class="cm-av">${AV}</span><span><span class="cm-who">${pf} 網友</span><br><span class="cm-pf"><i style="background:${PF[pf]}"></i>上一支影片的留言</span></span></div>` +
    `<p class="cm-t">${text}</p><div class="cm-f">${HEART}${likes.toLocaleString('zh-TW')} 個讚</div></div>`;
}
// 每一題答案下面的模擬圖（story.js 會找 data-scene 來播）
const FIGS = [
  { scene: 'q1', hud: '有內線龜車的那一次・畫面快轉 3 倍', again: true,
    cap: ['跟著這台<b>想開 <span class="tw">127</span></b> 的車。紅色<span class="key"></span>是開 90、待在內線不走的龜車；虛線框<span class="ghost"></span>是同一台車在龜車照規矩讓開那次的位置。兩台拉開的距離，就是它被拖慢的時間。', '這台是符合完整跟拍與速度條件的候選車中，被拖得最久的一台。按「換一批車再跑」，會換新 seed。'] },
  { scene: 'q2', hud: '超完車一律回中線的那一次・畫面快轉 3 倍',
    cap: ['跟著這台<b>想開 <span class="tw">106</span></b> 的車，它是乖乖開速限的人。虛線框<span class="ghost"></span>是同一台車照現在的做法開到的位置。', '這台符合完整跟拍條件的車，在這一批每 10 公里<b class="car-diff">多花 2.9 秒</b>；正式 20 批的開速限群中位數另為多 2.1 秒。'] },
  { scene: 'q3', hud: '超完車一律回中線・正在換車道的車是紅色',
    cap: ['同一個「一律回中線」的模擬，鏡頭沿著路往前走，<span class="hl">正在換車道的車是紅色</span>。右上角是這一批、模擬第 700～980 秒觀察窗、整條 10 公里的原始累計；正式 20 批標準化中位數另為每 100 台車各開 10 公里多 51.9 次。'] },
  { scene: 'q4', hud: '後面有車就讓的那一次・畫面快轉 3 倍',
    cap: ['跟著這台<b>想開 <span class="tw">121</span></b> 的車。虛線框<span class="ghost"></span>是它照現在的做法開到的位置；這一次，它跑在虛線框<b>前面</b>。', '這台符合完整跟拍條件的車，在這一批每 10 公里<b class="car-diff">快若干秒</b>；正式 20 批的很趕群中位數另為快 4.2 秒。'] },
];
const figHTML = j => { const f = FIGS[j]; return `
 <figure class="sim qfig" data-scene="${f.scene}" id="ch-${j + 1}">
  <div class="simbox"><canvas aria-label="問題${'一二三四'[j]}的模擬動畫"></canvas><div class="shud"><i></i><span>${f.hud}</span></div><div class="slost" aria-live="polite"><b></b><span></span></div></div>
  <div class="sctl"><button type="button" class="pause">暫停</button><button type="button" class="replay">重播</button>${f.again ? '<button type="button" class="again">換一批車再跑</button>' : ''}</div>
  <figcaption>${f.cap.map(p => `<p>${p}</p>`).join('')}${f.again ? '<p class="runs"></p>' : ''}</figcaption>
 </figure>`; };
const ANSWERS = [
  { q: 'q1', ctx: '台中・車少・龜車開 90、待內線 3 分鐘｜跟同一批龜車會讓相比', chart: 'groups', who: '誰被拖慢了？每 10 公里多花幾秒',
    body: ['龜車擋在內線時，後面想開快的車只能跟著慢下來，等旁邊車道有空檔才切得出去。台中主設定的開速限群中位數是 −0.2 秒，想開快一點群多 9.5 秒，很趕群多 13.8 秒。', '很趕群在三站主設定分別多 8.5、13.8、16.9 秒。開速限群在三站分別是 −1.2、−0.2、+3.8 秒，站點差異明顯。'] },
  { q: 'q2', ctx: '台中・車少・內線沒有龜車｜跟現在的做法相比', big: '+2', unit: '秒', slower: true, who: '乖乖開速限的人，沒有變快',
    precise: '20 批中位數 +2.1 秒・三組設定 +1.9～+3.5 秒・14 批變慢、6 批變快',
    body: ['規定超完車一律回中線，開速限群沒有顯示會變快：20 批中位數每 10 公里多 2.1 秒；14 批變慢，6 批變快。', '很趕的人會變快還是變慢，要看大家被擋住時多常往左超車：超得少就變慢，超得多就變快（下圖）。'],
    chart: 'pleft' },
  { q: 'q3', ctx: '台中・車少・超完車一律回中線｜跟現在的做法相比', big: '+52', unit: '次', slower: true, who: '換車道次數變多了',
    precise: '20 批中位數：每 100 台車各開 10 公里，合計多換 51.9 次・三組設定 48.7～56.2 次・20 批全部增加',
    body: ['這位網友擔心的「進進出出」，實驗裡確實出現了。一律回中線之後，每 100 台車開 10 公里多換 52 次車道，等於每台車<b>大約每開 19 公里多換一次</b>。', '急煞也多了：每 100 台車開 10 公里多 6.5 次。'] },
  { q: 'q4', ctx: '台中・車少・內線沒有龜車｜跟現在的做法相比', big: '−4', unit: '秒', slower: false, who: '很趕的人變快了',
    precise: '20 批中位數 −4.2 秒・三組設定 −5.8～−4.2 秒・17 批變快、3 批變慢',
    body: ['「後面有車就讓」：後方 90 公尺內的車當下快至少 3.6 km/h，或後車想開的速度比本車當下快至少 3.6 km/h，才觸發回中線嘗試；換道還要通過機率與前後安全間距。這是我們替法條「不堵塞行車」定的判準。', '結果很趕群的 20 批中位數每 10 公里快 4.2 秒，想開快一點群多花 4.8 秒、開速限群多花 1.1 秒。'],
    sub: [['想開快一點的人', '+4.8 秒'], ['乖乖開速限的人', '+1.1 秒']] },
];
document.getElementById('qlist').innerHTML = ANSWERS.map((a, j) => `
 <article class="qa"><div>${commentHTML(a.q)}</div>
  <div class="ans"><span class="lbl">問題${'一二三四'[j]}・實驗答案</span>
   <p class="ctx">${a.ctx}</p>
   ${a.big ? `<p class="big ${a.slower ? 'slower' : 'faster'}">${a.big}<small>${a.unit}</small></p><p class="who">${a.who}</p><p class="precise">${a.precise}</p>` : `<p class="who">${a.who}</p><div class="chart" data-chart="${a.chart}"></div>`}
   ${a.body.map(p => `<p>${p}</p>`).join('')}
   ${a.big && a.chart ? `<div class="chart" data-chart="${a.chart}"></div>` : ''}
   ${a.sub ? `<div class="sub2">${a.sub.map(([k, v]) => `<span>${k}：<b>${v}</b></span>`).join('')}</div>` : ''}
  </div></article>${figHTML(j)}`).join('');
document.querySelectorAll('[data-cm]').forEach(el => el.innerHTML = commentHTML(el.dataset.cm));

// ── 圖表：數字直接讀 data/summary.json（和 results/summary.csv 同一份） ──
const NS_ = 'http://www.w3.org/2000/svg';
const f1 = x => (x > 0.05 ? '+' : x < -0.05 ? '−' : '') + Math.abs(x).toFixed(1);
fetch('data/summary.json').then(r => r.json()).then(SUM => {
  const pick = (o) => SUM.find(r => r.flow === 1800 && Object.keys(o).every(k => k === 'share' ? Math.abs(r.share - o.share) < 1e-9 : r[k] === o[k]));
  const turtle = (mode, site, off, metric) => pick({ mode, site, exp: '龜車不讓', rule: 'C', offset: off, share: 0.09, hold: 180, metric });
  const CAL = ['擬真', '擬真｜次佳校準1', '擬真｜次佳校準2'];
  // 圖一：龜車速度梯度，三站小圖
  const g = document.getElementById('grad');
  if (g) {
    const LIMS = { 中壢: 100, 台中: 110, 岡山: 110 }, OFFS = [-20, -15, -10, -5, 0];
    g.innerHTML = Object.keys(LIMS).map(site => {
      const W = 300, H = 210, L = 34, R = 14, T = 16, B = 38, ymax = 20;
      const X = k => L + k * (W - L - R) / 4, Y = v => T + (1 - v / ymax) * (H - T - B);
      const main = OFFS.map(o => turtle('擬真', site, o, '超速10以上').median);
      const band = OFFS.map(o => { const v = CAL.map(m => turtle(m, site, o, '超速10以上').median); return [Math.min(...v), Math.max(...v)]; });
      let svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${site}：龜車從速限減 20 開到速限，很趕的人每 10 公里多花 ${main.map(v => v.toFixed(1)).join('、')} 秒">`;
      for (const v of [0, 5, 10, 15, 20]) svg += `<line x1="${L}" x2="${W - R}" y1="${Y(v)}" y2="${Y(v)}" class="${v ? 'gl' : 'zl'}"/><text x="${L - 6}" y="${Y(v) + 4}" class="ax" text-anchor="end">${v}</text>`;
      svg += `<path class="band" d="M${band.map((b, k) => `${X(k)},${Y(b[1])}`).join('L')}L${band.map((b, k) => `${X(k)},${Y(b[0])}`).reverse().join('L')}Z"/>`;
      svg += `<polyline class="ln" points="${main.map((v, k) => `${X(k)},${Y(v)}`).join(' ')}"/>`;
      main.forEach((v, k) => { svg += `<circle cx="${X(k)}" cy="${Y(v)}" r="4.5" class="${k === 4 ? 'dot lim' : 'dot'}"/>`; if (k === 0 || k === 4) svg += `<text x="${X(k) + (k ? -2 : 6)}" y="${Y(v) - 9}" class="vl" text-anchor="${k ? 'end' : 'start'}">+${v.toFixed(1)}</text>`; });
      OFFS.forEach((o, k) => { svg += `<text x="${X(k)}" y="${H - 18}" class="ax${k === 4 ? ' strong' : ''}" text-anchor="middle">${LIMS[site] + o}</text>`; });
      svg += `<text x="${X(4)}" y="${H - 3}" class="ax" text-anchor="middle">速限</text></svg>`;
      return `<figure class="mini"><figcaption><b>${site}</b>（速限 ${LIMS[site]}）</figcaption>${svg}</figure>`;
    }).join('');
  }
  // 橫條圖：0 在中間，正數（變慢）往右、負數（變快）往左
  function bars(el, groups, lo, hi, unit, cap) {
    const W = Math.max(300, Math.min(560, el.clientWidth || 520)), L = W < 440 ? 118 : 150, R = 66, rowH = 30, head = 28;
    const rows = groups.reduce((n, gr) => n + gr.rows.length, 0), H = groups.filter(gr => gr.title).length * head + Math.max(0, groups.length - 1) * 10 + rows * rowH + 24;
    const X = v => L + (v - lo) / (hi - lo) * (W - L - R);
    let y = 0, svg = `<svg viewBox="0 0 ${W} ${H}" role="img" aria-label="${groups.map(gr => gr.title + '：' + gr.rows.map(r => r[0] + ' ' + f1(r[1]) + unit).join('，')).join('；')}">`;
    groups.forEach((gr, gi) => {
      if (gr.title) { if (gi) y += 10; svg += `<text x="0" y="${y + 17}" class="gh">${gr.title}</text>`; y += head; }
      for (const [lab, v, note] of gr.rows) {
        const x0 = X(0), x1 = X(Math.max(lo, Math.min(hi, v))), cls = gr.neutral ? 'bn' : Math.abs(v) < 1 ? 'bm' : v > 0 ? 'br' : 'bp';
        svg += `<text x="0" y="${y + 19}" class="rl">${lab}</text><rect x="${Math.min(x0, x1)}" y="${y + 7}" width="${Math.max(2, Math.abs(x1 - x0))}" height="16" rx="2" class="${cls}"/>`;
        svg += `<text x="${v >= 0 ? x1 + 6 : x1 - 6}" y="${y + 20}" class="vl" text-anchor="${v >= 0 ? 'start' : 'end'}">${f1(v)}${note || ''}</text>`;
        y += rowH;
      }
    });
    svg += `<line x1="${X(0)}" x2="${X(0)}" y1="0" y2="${y}" class="zl"/><text x="${X(0) - 6}" y="${y + 16}" class="ax" text-anchor="end">← 變快</text><text x="${X(0) + 6}" y="${y + 16}" class="ax">變慢 →</text></svg>`;
    el.innerHTML = svg + (cap ? `<p class="cap">${cap}</p>` : '');
    el._draw = () => bars(el, groups, lo, hi, unit, cap);
  }
  let rz = 0; addEventListener('resize', () => { clearTimeout(rz); rz = setTimeout(() => document.querySelectorAll('.chart').forEach(c => c._draw && c._draw()), 200); });
  const gEl = document.querySelector('[data-chart="groups"]');
  if (gEl) bars(gEl, [{ title: '', rows: [['很趕的人', '超速10以上'], ['想開快一點的人', '超速10以內'], ['乖乖開速限的人', '開到速限'], ['開得比較慢的人', '比速限慢10以上']].map(([l, m]) => [l, turtle('擬真', '台中', -20, m).median, ' 秒']) }], -5, 20, ' 秒');
  const pEl = document.querySelector('[data-chart="pleft"]');
  if (pEl) {
    const rule = (mode, m) => pick({ mode, site: '台中', exp: '規則', rule: 'B−A', offset: 0, share: 0, hold: 0, metric: m }).median;
    const SET = [['擬真', '很少（校準值）'], ['擬真｜超車機率0.05', '偶爾'], ['擬真｜超車機率0.38', '常常']];
    bars(pEl, [['很趕的人', '超速10以上', true], ['乖乖開速限的人', '開到速限', false]].map(([t, m, n]) => ({ title: `${t}・被擋住時往左超車`, neutral: n, rows: SET.map(([md, l]) => [l, rule(md, m), ' 秒']) })), -5, 25, ' 秒',
      '很趕的人（灰色）：超得少就變慢、超得多就變快，方向會翻過來。開速限的人：三種情況都沒有明顯變快；岡山常超設定的 −0.1 秒低於本頁 1 秒判斷門檻。');
  }
});
// 影片：填了影片編號才可播放，點了才載入（不追蹤網址）
const vf = document.getElementById('vframe'), vb = document.getElementById('vplay'), yt = vf.dataset.yt;
if (!yt) document.getElementById('vsec').hidden = true; else document.getElementById('vsoon').hidden = true;
if (yt) vb.onclick = () => { vf.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0" title="影片版：內線開 110，誰變慢了？" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`; };
