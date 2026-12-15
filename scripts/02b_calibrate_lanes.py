"""用 2026-03-02～08（校準週）的分車道流量，校準三個換道機率：rate（內側回中線）、pleft（被擋往左超車）、pright（中線往外側靠），以及小客車進場時在內側的比例 entry_inner。

目標：各站各流量組的「內側」流量占比，模擬與實測的平均絕對誤差最小（引擎只計內側與總量，外側占比沒有參與校準）。
模型設定用「擬真」（延遲 0.5 秒、換道 3 秒、v3=1）、規則 A（現行做法）、沒有指定龜車。
注意：四個參數只靠一種占比估計，彼此可互相替代（次佳組合的誤差常只差零點幾個百分點），pleft 尤其辨識不出來，所以主實驗另做 pleft 敏感度。
結果存 data/lane_params.json（最佳一組，另存次佳兩組於 alt）；驗證用另一週，見 07_validate_lanes.py。
"""
import sys as _s; _s.stdout.reconfigure(encoding='utf-8', errors='replace')
import sys,json,itertools,numpy as np,pandas as pd
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
R=Path(__file__).resolve().parent.parent;sys.path.insert(0,str(R/'model'))
from engine import sim
from scenario import make
BINS=[0,1800,3000,4200,6000];LAB=['<1800','1800-3000','3000-4200','>4200']
def observed(lo,hi):
    d=pd.read_csv(R/'data'/'vd_minutes.csv');d['q']=d.S+d.L+d['T']
    m=d[(d.kind=='main')&(d.date>=lo)&(d.date<=hi)]
    w=m.groupby(['site','date','hour']).filter(lambda g:len(g)==30 and (g.status==0).all())
    w=w.groupby(['site','date','hour','lane']).q.sum().unstack('lane');w['tot']=w.sum(axis=1);w=w[w.tot>0]
    w['flow']=w.tot*6;w['inner']=w[0]/w.tot*100;w['outer']=w[2]/w.tot*100;w['bin']=pd.cut(w.flow,BINS,labels=LAB)
    return w.groupby(['site','bin'],observed=True).agg(obs_inner=('inner','mean'),obs_outer=('outer','mean'),n=('inner','size')).reset_index()
def simulate(site,flow,seed,rate,pleft,pright,e0=.34):
    c,locked,meas=make(site,flow,seed,entry_inner=e0,slow_share=0,slow_offset=0);s=np.zeros(len(c['arr']),np.bool_)
    o,*_=sim(c['arr'],c['route'],c['typ'],c['wish'],c['head'],c['accept'],c['key'],c['limit'],0,rate,s,180.,0.5,3.,pleft,pright,1)
    o=o[5:20];tot=o[:,11].sum()
    return dict(site=site,flow=flow,seed=seed,sim_inner=o[:,13].sum()/tot*100,sim_flow=tot*4,outer_n=0)
if __name__=='__main__':
    obs=observed(20260302,20260308)
    GRID=list(itertools.product([.28,.5,.8,1.],[.2,.1,.05,.025,.01,.005],[.05,.1,.2,.35],[.55,.45,.34,.25,.18]))   # 第 3 版加寬：前一版最佳值貼在網格邊上
    def job(a):
        (rate,pleft,pright,e0),site,flow,seed=a
        r=simulate(site,flow,seed,rate,pleft,pright,e0);r.update(rate=rate,pleft=pleft,pright=pright,entry_inner=e0);return r
    J=[(g,s,f,i) for g in GRID for s in ['中壢','台中','岡山'] for f in (1200,2400,3600,4800) for i in range(3)]
    with ThreadPoolExecutor(7) as p:S=pd.DataFrame(list(p.map(job,J)))
    S['bin']=pd.cut(S.sim_flow,BINS,labels=LAB)
    g=S.groupby(['rate','pleft','pright','entry_inner','site','bin'],observed=True).sim_inner.mean().reset_index().merge(obs,on=['site','bin'])
    g['err']=(g.sim_inner-g.obs_inner).abs()
    best={}
    for site,gs in g.groupby('site'):   # 三站各自校準（各站駕駛使用內側的習慣不同）
        score=gs.groupby(['rate','pleft','pright','entry_inner']).err.mean().sort_values()
        print(site);print(score.head(8).round(2))
        best[site]={k:float(v) for k,v in zip(['rate','pleft','pright','entry_inner'],score.index[0])};best[site]['fit_mae']=float(score.iloc[0])
        best[site]['alt']=[dict({k:float(v) for k,v in zip(['rate','pleft','pright','entry_inner'],score.index[j])},fit_mae=float(score.iloc[j])) for j in (1,2)]   # 次佳兩組：參數辨識不出來，主結論要三組都跑
    json.dump(best,open(R/'data'/'lane_params.json','w',encoding='utf-8'),ensure_ascii=False,indent=1);print('best',best)
    S.to_csv(R/'results'/'lane_calibration_runs.csv',index=False,float_format='%.3f')
