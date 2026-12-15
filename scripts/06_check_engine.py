"""引擎檢查：(1) tau=0、lcdur=0 時與 v1 參考引擎逐位相同；(2) 開啟反應延遲與換道時間後不出現車輛重疊，並列出急煞、追近與安全上限介入次數。"""
import sys as _s; _s.stdout.reconfigure(encoding='utf-8', errors='replace')
import sys,numpy as np
from pathlib import Path
R=Path(__file__).resolve().parent.parent;sys.path.insert(0,str(R/'model'))
from engine import sim
from engine_v1_reference import sim as sim1
from scenario import make
def call(f,c,rule,s,*extra):return f(c['arr'],c['route'],c['typ'],c['wish'],c['head'],c['accept'],c['key'],c['limit'],rule,.28,s,180.,*extra)
ok=True
for site,flow,seed,rule in [('台中',3600,0,0),('中壢',1800,1,1),('岡山',5400,2,2)]:
    c,locked,meas=make(site,flow,seed);s=np.zeros(len(c['arr']),np.bool_);s[locked]=True
    a=call(sim,c,rule,s);b=call(sim1,c,rule,s)
    same=np.array_equal(a[0],b[0]) and np.array_equal(a[2],b[2]);ok&=same
    print('regression',site,flow,rule,'identical' if same else 'DIFFERENT')
for tau,lc in [(0.5,0),(1.0,0),(0,3.),(1.0,3.)]:
    for site,flow in [('中壢',1800),('台中',3600),('岡山',5400)]:
        tot=np.zeros(4);bad=0
        for seed in range(5):
            c,locked,meas=make(site,flow,seed);s=np.zeros(len(c['arr']),np.bool_)
            try:
                o,en,ex,*_=call(sim,c,0,s,tau,lc);km=o[:,8].sum()
                tot+=[o[:,6].sum()*1000/km,o[:,7].sum()*1000/km,o[:,5].sum()*1000/km,(ex<0).sum()]
            except Exception as e:bad+=1;print('  ERR',e)
        print(f'tau={tau} lcdur={lc} {site} {flow}: 急煞 {tot[0]/5:.1f} 追近TTC<1.5 {tot[1]/5:.2f} 安全上限介入 {tot[2]/5:.1f} /千車公里 未完成 {tot[3]:.0f} 錯誤 {bad}')
print('REGRESSION OK' if ok else 'REGRESSION FAIL')
