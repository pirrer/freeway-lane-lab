"""由 data/vd_minutes.csv 推出每站的模擬輸入參數（只用 2026-03-02～08 估參數，03-09～15 留作對照）。

輸出 data/site_params.json，每站：
  ramp_share   入口匝道流量／主線流量（主線每 10 分鐘至少 500 輛的時窗取中位數）
  heavy_share  主線大型車（L＋T）占比，同一批時窗的中位數
  speed_S/L/T  清晨 05 時與深夜 23 時主線各車種的流量加權平均車速（km/h），代表車少時想開的速度
  peak_hourly  主線 10 分鐘流量第 95 百分位 × 6（輛／時）
時窗必須：狀態碼全為 0、車道與分鐘齊全（主線 3 車道 × 10 分、匝道 2 支 × 10 分）、速度與流量合理、主線每車道都有車。
"""
import sys as _s; _s.stdout.reconfigure(encoding='utf-8', errors='replace')
import json,numpy as np,pandas as pd
from pathlib import Path
R=Path(__file__).resolve().parent.parent
d=pd.read_csv(R/'data'/'vd_minutes.csv');d['q']=d.S+d.L+d['T']
def ok_main(g):
    return len(g)==30 and not g.duplicated(['minute','lane']).any() and (g.status==0).all() and not ((g.speed<=0)&(g.q>0)).any() and (g.groupby('lane').q.sum()>0).all()
out={}
for site in ['中壢','台中','岡山']:
    m=d[(d.site==site)&(d.kind=='main')];r=d[(d.site==site)&(d.kind=='ramp')]
    rows=[]
    for (day,h),g in m.groupby(['date','hour']):
        rg=r[(r.date==day)&(r.hour==h)]
        rows.append(dict(date=day,hour=h,main_ok=ok_main(g),main_q=g.q.sum(),heavy=100*(g.L+g['T']).sum()/max(1,g.q.sum()),
                         ramp_ok=len(rg)==20 and (rg.status==0).all() and (rg.q>=0).all(),ramp_q=rg.q.sum()))
    w=pd.DataFrame(rows);w['ratio']=w.ramp_q/w.main_q
    fit=w[(w.date<=20260308)&w.main_ok&w.ramp_ok&(w.main_q>=500)]
    good=w[w.main_ok][['date','hour']]
    t=m.merge(good,on=['date','hour']);t=t[(t.date<=20260308)&t.hour.isin([5,23])]
    sp=[np.average(t[c+'_speed'],weights=t[c]) for c in 'SLT']
    allfit=w[(w.date<=20260308)&w.main_ok]
    out[site]=dict(ramp_share=float(fit.ratio.median()),heavy_share=float(fit.heavy.median()/100),speed_S=float(sp[0]),speed_L=float(sp[1]),speed_T=float(sp[2]),
                   peak_hourly=float(allfit.main_q.quantile(.95)*6),n_windows_fit=int(len(fit)),n_windows_ok=int(w.main_ok.sum()))
json.dump(out,open(R/'data'/'site_params.json','w',encoding='utf-8'),ensure_ascii=False,indent=1)
print(json.dumps(out,ensure_ascii=False,indent=1))

# ── ETC 逐車速度分位數（期望速度用）──────────────────────────────
# 清晨深夜車少，門架區間的逐車速度視為該駕駛「想開的速度」。每站每車種存 0～100 百分位。
e=pd.read_csv(R/'data'/'etc_speeds.csv');e['typ']=e.vtype.map({31:0,32:0,41:1,42:1,5:2})
qt={s:{str(t):[float(x) for x in np.percentile(g.kmh,np.arange(101))] for t,g in e[e.site==s].groupby('typ')} for s in ['中壢','台中','岡山']}
json.dump(qt,open(R/'data'/'etc_quantiles.json','w',encoding='utf-8'),ensure_ascii=False)
print('etc quantiles',{s:{t:len(v) for t,v in d.items()} for s,d in qt.items()})
