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
const ANSWERS = [
  { q: 'q1', big: '+14', unit: '秒', slower: true, who: '很趕的人，每 10 公里多花的時間',
    body: ['這裡的龜車，指的是<b>開 90 公里左右、待在內線不走</b>的車。後面想開快的車只能跟著慢下來，等旁邊車道有空檔才切得出去。', '乖乖開速限的人本來就開得沒那麼快，跟在龜車後面幾乎沒差（−0.2 秒）。真正被拖住的，是想開快的人。', '龜車開得越快，拖累越小：龜車開 105 時，很趕的人多 6 秒；開到 110 時多 5 秒。'],
    sub: [['想開快一點的人', '+9 秒'], ['乖乖開速限的人', '−0.2 秒']], go: '#ch-1' },
  { q: 'q2', big: '+2', unit: '秒', slower: true, who: '乖乖開速限的人，沒有變快',
    body: ['如果規定超完車一律回中線，開速限的人沒有變快，20 批裡有 14 批反而變慢。我們換了三組不同的換道設定，結果都一樣：沒有一組讓開速限的人變快。', '很趕的人會變快還是變慢，要看大家被擋住時多常往左超車。這個數字從現有資料量不出來，設得低就變慢、設得高就變快，所以我們不替這一題下結論。'],
    sub: [['很趕的人', '看大家多常超車'], ['20 批有幾批變慢（開速限的人）', '14 批']] },
  { q: 'q3', big: '+52', unit: '次', slower: true, who: '換車道次數（每 100 台車開 10 公里）',
    body: ['這次實驗沒有直接量外側會不會塞爆，但量得到另一件事：一律回中線之後，大家換車道的次數大增。', '每 100 台車開 10 公里，多換了 52 次車道，急煞也多了約 6 次。這位網友擔心的「進進出出」，在實驗裡確實出現了。'],
    sub: [['急煞', '+6 次'], ['20 批都增加', '20 批']] },
  { q: 'q4', big: '−4', unit: '秒', slower: false, who: '很趕的人變快了',
    body: ['「後面有車就讓」的意思是：開到速限可以待在內線，但後面有車想開得更快，就切回中線讓他過。這其實是法條原本的意思：「不堵塞行車」才可以留在內線。', '照這樣開，很趕的人每 10 公里快了約 4 秒。代價由其他人分攤：想開快一點（超速 10 公里以內）的人多 5 秒，開速限的人多 1 秒，換車道每 100 台車多 13 次。', '要注意：這條規矩本來就是設計來讓後面想快的人先過，所以很趕的人變快，一部分是規矩本身的效果。'],
    sub: [['想開快一點的人', '+5 秒'], ['乖乖開速限的人', '+1 秒']] },
];
document.getElementById('qlist').innerHTML = ANSWERS.map((a, j) => `
 <article class="qa"><div>${commentHTML(a.q)}</div>
  <div class="ans"><span class="lbl">問題${'一二三四'[j]}・實驗答案</span>
   <p class="big ${a.slower ? 'slower' : ''}">${a.big}<small>${a.unit}</small></p>
   <p class="who">${a.who}</p>
   ${a.body.map(p => `<p>${p}</p>`).join('')}
   <div class="sub2">${a.sub.map(([k, v]) => `<span>${k}：<b>${v}</b></span>`).join('')}</div>
   ${a.go ? `<a class="go" href="${a.go}">往下看這題的實驗畫面 ↓</a>` : '<span class="go" style="color:var(--mute-d)">這題的實驗畫面製作中</span>'}
  </div></article>`).join('');
document.querySelectorAll('[data-cm]').forEach(el => el.innerHTML = commentHTML(el.dataset.cm));
// 留言牆
const wall = document.getElementById('wall'), mob = innerWidth < 768;
const SPOT = mob ? [[3, 4], [44, 10], [4, 50], [42, 56], [3, 63], [44, 70]] : [[40, 5], [69, 9], [46, 27], [74, 33], [44, 84], [72, 86]];
['w1', 'q1', 'w2', 'q4', 'w3', 'q3'].forEach((k, j) => { const d = document.createElement('div'); d.innerHTML = commentHTML(k); const c = d.firstChild; c.style.left = SPOT[j][0] + '%'; c.style.top = SPOT[j][1] + '%'; wall.appendChild(c); });
// 影片：填了影片編號才可播放，點了才載入（不追蹤網址）
const vf = document.getElementById('vframe'), vb = document.getElementById('vplay'), yt = vf.dataset.yt;
if (!yt) { vb.disabled = true; document.getElementById('vlabel').textContent = '影片製作中，上架後會放在這裡'; document.getElementById('vnote').textContent = '影片版會用 12 分鐘講完整個實驗。'; }
else vb.onclick = () => { vf.innerHTML = `<iframe src="https://www.youtube-nocookie.com/embed/${yt}?autoplay=1&rel=0" title="影片版：內線開 110，誰變慢了？" allow="autoplay; encrypted-media; picture-in-picture" allowfullscreen></iframe>`; };
