"""主實驗：同一批車、同一條路，只改一件事，配對比較。

規則比較（都沒有被指定的內線慢車）：
  A 只看速限：在內側開到「速限減約 1 km/h」就可以留著。
  C 條文原意：同 A，但同車道後方 90 公尺內有快 3.6 km/h 以上的車就嘗試回中線（對應法條「不堵塞行車」）。
  B 拿掉例外：在內側、前方不受阻、時速高於 50 時，不管多快都嘗試回中線。
  三者都是每秒一次、28% 機率的「嘗試」，還要通過前後安全間距，不是確定回去。
模型設定：「擬真」＝反應延遲 0.5 秒、換道 3 秒，換道機率與進場車道用 data/lane_params.json 的分站校準值；「簡化」＝瞬間換道、無延遲（敏感度）。期望速度用 ETC 實測分布。
內線慢車：在規則 A 與 C 下，指定內線進場、駕駛風格最慢的小客車（期望速度 ≤95 km/h）留在內側 hold 秒，對比不指定。
後車依「期望速度」分組：比速限慢 10 以上、開到速限（速限前 10 km/h 內）、超速 10 以內、超速 10 以上。
統計範圍：第 5～20 分鐘從主線進場的車（前 5 分鐘暖機、匝道車不計）；慢車實驗另排除被指定的慢車本身。
每格 20 批亂數配對：先算每批的組內平均差，再對 20 批取平均與 t(19) 95% 信賴區間。這只反映模型內的亂數變異。
輸出每 10 公里的秒數差（正＝變慢）。

用法：python scripts/03_run_experiments.py
"""
import sys,numpy as np,pandas as pd
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
R=Path(__file__).resolve().parent.parent;sys.path.insert(0,str(R/'model'))
from engine import sim
from scenario import make
import json
LP=json.load(open(R/'data'/'lane_params.json',encoding='utf-8'))
MODE={'擬真':(0.5,3.,None),'簡化':(0.,0.,None),'擬真｜超車機率0.05':(0.5,3.,.05),'擬真｜超車機率0.38':(0.5,3.,.38)}   # 反應延遲秒數、換道秒數、被擋時往左超車機率（None＝分站校準值）
SITES=['中壢','台中','岡山'];SEEDS=range(20);T19=2.093024
def groups(c,base):
    W=c['wish']*3.6;L=c['limit']*3.6
    return {'比速限慢10以上':base&(W<=L-10),'開到速限':base&(W>L-10)&(W<=L+1e-6),'超速10以內':base&(W>L+1e-6)&(W<=L+10),'超速10以上':base&(W>L+10),'守速限全部':base&(W<=L+1e-6),'全部':base}
def run(c,rule,sticky,hold,site,mode):
    P=LP[site];tau,lc,pl=MODE[mode];pl=P['pleft'] if pl is None else pl
    o,en,ex,*_=sim(c['arr'],c['route'],c['typ'],c['wish'],c['head'],c['accept'],c['key'],c['limit'],rule,P['rate'],sticky,hold,tau,lc,pl,P['pright'])
    km=o[:,8].sum()
    return ex-c['arr'],(ex<0).sum(),o[:,2].sum()*1000/km,o[:,6].sum()*1000/km,o[:,7].sum()*1000/km
def job(a):
    site,seed,flow,exp,share,hold,mode,cap=a
    capv={'中壢':95.,'台中':105.,'岡山':105.}[site] if cap=='速限-5' else cap
    c,locked,measured=make(site,flow,seed,slow_share=share,slow_cap=capv,entry_inner=LP[site]['entry_inner'])
    none=np.zeros(len(c['arr']),np.bool_);base=measured.copy()
    if exp.startswith('規則'):
        r0,r1={'規則 B−A':(0,1),'規則 C−A':(0,2),'規則 B−C':(2,1)}[exp]
        x=run(c,r0,none,180.,site,mode);y=run(c,r1,none,180.,site,mode)
    else:
        rule=0 if exp.endswith('A') else 2
        s=none.copy();s[locked]=True;base[locked]=False
        x=run(c,rule,none,hold,site,mode);y=run(c,rule,s,hold,site,mode)
    assert x[1]==0 and y[1]==0,('未完成車輛',a,x[1],y[1])
    G=groups(c,base)
    K=dict(exp=exp,site=site,flow=flow,share=share,hold=hold,mode=mode,cap=cap,seed=seed)
    rows=[dict(K,metric=g,diff=(y[0][m]-x[0][m]).mean(),n=int(m.sum())) for g,m in G.items()]
    rows+=[dict(K,metric=k,diff=y[i]-x[i],n=0) for i,k in ((2,'換道每千車公里'),(3,'急煞每千車公里'),(4,'追近每千車公里'))]
    return rows
J=[]
for mode in ('擬真','簡化'):
    for flow in (1800,3600,5400):
        for exp in ('規則 B−A','規則 C−A','規則 B−C','內線慢車｜規則A','內線慢車｜規則C'):
            J+=[(s,i,flow,exp,.2,180.,mode,95.) for s in SITES for i in SEEDS]
for flow in (1800,3600):
    for share in (.05,.10,.30):J+=[(s,i,flow,'內線慢車｜規則A',share,180.,'擬真',95.) for s in SITES for i in SEEDS]
    for hold in (60.,300.):J+=[(s,i,flow,'內線慢車｜規則A',.2,hold,'擬真',95.) for s in SITES for i in SEEDS]
    J+=[(s,i,flow,'內線慢車｜規則A',.2,180.,'擬真','速限-5') for s in SITES for i in SEEDS]   # 自以為開到速限：實際比速限慢 5
    for md in ('擬真｜超車機率0.05','擬真｜超車機率0.38'):   # 超車頻率敏感度（校準值只靠車道占比推得，不確定）
        for exp in ('規則 B−A','內線慢車｜規則A'):J+=[(s,i,flow,exp,.2,180.,md,95.) for s in SITES for i in SEEDS]
with ThreadPoolExecutor(7) as p:d=pd.DataFrame([r for rs in p.map(job,J) for r in rs])
d['cap']=d['cap'].astype(str);d=d.sort_values(['mode','exp','flow','share','hold','cap','site','seed','metric']).reset_index(drop=True)
(R/'results').mkdir(exist_ok=True);d.to_csv(R/'results'/'runs.csv',index=False,encoding='utf-8',float_format='%.6f')
g=d.groupby(['mode','exp','flow','share','hold','cap','metric','site'])['diff']
s=g.agg(['mean','std','count','min','max']).reset_index();s['ci95']=s['std']/np.sqrt(s['count'])*T19
s['lo']=s['mean']-s.ci95;s['hi']=s['mean']+s.ci95
s['share_slower']=g.apply(lambda v:(v>0).mean()).values
s.to_csv(R/'results'/'summary.csv',index=False,encoding='utf-8',float_format='%.6f')
print(s[(s['mode']=='擬真')&(s.flow==1800)&(s.share==.2)&(s.hold==180)&(s.cap=='95.0')].pivot_table(index=['exp','metric'],columns='site',values='mean').round(2).to_string())
