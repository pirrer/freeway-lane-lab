"""車道占比檢驗：模擬的內側流量占比，與偵測器實測（2026-03-09～15，沒有用來估參數的一週）比較。

實測：三站主線每 10 分鐘的各車道通過量，依「主線每小時流量」分組。
模擬：在 5.7 公里處（匯流後）計內側與總通過量，主線需求 1,200～4,800 輛／時，各 10 批；兩種模型設定（未校準、校準後擬真）。
模擬以「模擬出來的通過量」分組；模型塞住、通過量進不了某一組時，那一格會缺，輸出會列出缺格。
門檻（事先定）：各流量組內側占比的誤差 ≤5 個百分點。輸出逐格判定，以及全部格的平均絕對誤差。
輸出 results/lane_validation.csv。
"""
import sys as _s; _s.stdout.reconfigure(encoding='utf-8', errors='replace')
import sys,numpy as np,pandas as pd
from pathlib import Path
from concurrent.futures import ThreadPoolExecutor
R=Path(__file__).resolve().parent.parent;sys.path.insert(0,str(R/'model'))
from engine import sim
from scenario import make
import json
LP=json.load(open(R/'data'/'lane_params.json',encoding='utf-8'))
d=pd.read_csv(R/'data'/'vd_minutes.csv');d['q']=d.S+d.L+d['T']
m=d[(d.kind=='main')&(d.date>=20260309)]
w=m.groupby(['site','date','hour']).filter(lambda g:len(g)==30 and (g.status==0).all())
w=w.groupby(['site','date','hour','lane']).q.sum().unstack('lane');w['tot']=w.sum(axis=1);w=w[w.tot>0]
w['flow']=w.tot*6;w['inner']=w[0]/w.tot*100;w['outer']=w[2]/w.tot*100
BINS=[0,1800,3000,4200,6000];LAB=['<1800','1800-3000','3000-4200','>4200']
w['bin']=pd.cut(w.flow,BINS,labels=LAB)
obs=w.groupby(['site','bin'],observed=True).agg(obs_inner=('inner','mean'),obs_outer=('outer','mean'),n=('inner','size'),obs_flow=('flow','mean')).reset_index()
MODES={'未校準（瞬間換道、無延遲）':(0.,0.,False),'校準後擬真（延遲0.5秒、換道3秒）':(0.5,3.,True)}
def job(a):
    site,flow,seed,mode=a;tau,lc,cal=MODES[mode]
    P=LP[site]
    c,locked,meas=make(site,flow,seed,entry_inner=P['entry_inner'] if cal else .34,slow_share=0,slow_offset=0);s=np.zeros(len(c['arr']),np.bool_)
    o,*_=sim(c['arr'],c['route'],c['typ'],c['wish'],c['head'],c['accept'],c['key'],c['limit'],0,P['rate'] if cal else .28,s,180.,tau,lc,P['pleft'] if cal else .38,P['pright'] if cal else .04,1)
    o=o[5:20]   # 第 5～20 分鐘
    return dict(site=site,flow=flow,seed=seed,mode=mode,sim_inner=o[:,13].sum()/o[:,11].sum()*100,sim_flow=o[:,11].sum()*4)
J=[(s,f,i,md) for s in ['中壢','台中','岡山'] for f in (1200,2400,3600,4800) for i in range(10) for md in MODES]
with ThreadPoolExecutor(7) as p:S=pd.DataFrame(list(p.map(job,J)))
S['bin']=pd.cut(S.sim_flow*(1),BINS,labels=LAB)
sim_=S.groupby(['site','mode','bin'],observed=True).agg(sim_inner=('sim_inner','mean'),runs=('sim_inner','size')).reset_index()
v=sim_.merge(obs,on=['site','bin']);v['err']=v.sim_inner-v.obs_inner
v.to_csv(R/'results'/'lane_validation.csv',index=False,encoding='utf-8',float_format='%.3f')
print(v[['site','mode','bin','obs_inner','sim_inner','err','n','runs']].round(1).to_string(index=False))
print(v.groupby('mode').err.apply(lambda e:e.abs().mean()).round(2).rename('內側占比平均絕對誤差（百分點）'))
for md,g in v.groupby('mode'):
    bad=g[g.err.abs()>5];miss=[(s_,b) for s_,b in obs[['site','bin']].itertuples(index=False) if not ((g.site==s_)&(g.bin==b)).any()]
    print(md,'｜超過 5 個百分點：',len(bad),'格',[(r.site,r.bin,round(r.err,1)) for r in bad.itertuples()],'｜缺格（模擬通過量到不了）：',miss)
