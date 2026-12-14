"""主實驗：同一批車、同一條路，比較兩種改變。

實驗一「拿掉 110 例外」：規則 B 對比 A（都沒有被指定的內線慢車）。
實驗二「內線慢車」：規則 A，指定內線進場最慢的 20% 小客車留在內側 180 秒，對比不指定。
敏感度：慢車比例 5／10／20%、留線 60／180／300 秒、慢車期望上限。
後車依「期望速度」分組：比速限慢 10 以上、開到速限（速限前 10 km/h 內）、超速 10 以內、超速 10 以上。
被指定的慢車與匝道車不計入分組，各組固定為同一批車。
每格 20 批亂數配對；輸出每 10 公里的平均秒數差（正＝變慢）。

用法：python scripts/03_run_experiments.py   （約數分鐘，需 numba）
"""
import sys,numpy as np,pandas as pd
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
R=Path(__file__).resolve().parent.parent;sys.path.insert(0,str(R/'model'))
from engine import sim
from scenario import make
SITES=['中壢','台中','岡山'];SEEDS=range(20)
def groups(c,excl):
    W=c['wish']*3.6;L=c['limit']*3.6;keep=np.ones(len(W),bool);keep[excl]=False;keep&=c['route']!=3
    return {'比速限慢10以上':keep&(W<=L-10),'開到速限':keep&(W>L-10)&(W<=L+1e-6),'超速10以內':keep&(W>L+1e-6)&(W<=L+10),'超速10以上':keep&(W>L+10),'守速限全部':keep&(W<=L+1e-6),'全部':keep}
def run(c,rule,sticky,hold=180.):
    o,en,ex,*_=sim(c['arr'],c['route'],c['typ'],c['wish'],c['head'],c['accept'],c['key'],c['limit'],rule,.28,sticky,hold)
    km=o[:,8].sum()
    return ex-c['arr'],o[:,2].sum()*1000/km,o[:,6].sum()*1000/km
def job(a):
    site,seed,flow,exp,share,hold,cap=a
    c,locked,low,inside=make(site,flow,seed,slow_cap=cap,slow_share=share)
    none=np.zeros(len(c['arr']),np.bool_)
    if exp=='拿掉110例外':
        base=run(c,0,none);alt=run(c,1,none)
    else:
        s=none.copy();s[locked]=True;base=run(c,0,none,hold);alt=run(c,0,s,hold)
    G=groups(c,low[:round(len(inside)*.20)])
    rows=[dict(exp=exp,site=site,flow=flow,share=share,hold=hold,cap=cap,seed=seed,metric=g,diff=(alt[0][m]-base[0][m]).mean(),n=int(m.sum())) for g,m in G.items()]
    rows+= [dict(exp=exp,site=site,flow=flow,share=share,hold=hold,cap=cap,seed=seed,metric=k,diff=alt[i]-base[i],n=0) for i,k in ((1,'換道每千車公里'),(2,'急煞每千車公里'))]
    return rows
J=[]
for flow in (1800,3600,5400):
    J+=[(s,i,flow,'拿掉110例外',.2,180.,95.) for s in SITES for i in SEEDS]
    J+=[(s,i,flow,'內線慢車',.2,180.,95.) for s in SITES for i in SEEDS]
for share in (.05,.10):J+=[(s,i,3600,'內線慢車',share,180.,95.) for s in SITES for i in SEEDS]
for hold in (60.,300.):J+=[(s,i,3600,'內線慢車',.2,hold,95.) for s in SITES for i in SEEDS]
with ThreadPoolExecutor(7) as p:d=pd.DataFrame([r for rs in p.map(job,J) for r in rs])
(R/'results').mkdir(exist_ok=True);d.to_csv(R/'results'/'runs.csv',index=False,encoding='utf-8')
g=d.groupby(['exp','flow','share','hold','cap','metric','site'])['diff']
s=g.agg(['mean','std','count']).reset_index();s['ci95']=s['std']/np.sqrt(s['count'])*2.093
s.to_csv(R/'results'/'summary.csv',index=False,encoding='utf-8')
print(s[(s.flow==3600)&(s.share==.2)&(s.hold==180)].pivot_table(index=['exp','metric'],columns='site',values='mean').round(2))
