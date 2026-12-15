"""把網站要用的參數與正式結果複製到 docs/data/。

sites.json：每站的車流參數（site_params）、速限、ETC 期望速度分位數（etc_quantiles）、換道校準值（lane_params）。
summary.json／summary.csv：results/summary.csv 原樣（網站只顯示「擬真」設定）。
"""
import sys as _s; _s.stdout.reconfigure(encoding='utf-8', errors='replace')
import json,shutil,pandas as pd
from pathlib import Path
R=Path(__file__).resolve().parent.parent;D=R/'docs'/'data';D.mkdir(parents=True,exist_ok=True)
rd=lambda n:json.load(open(R/'data'/n,encoding='utf-8'))
p,q,lp=rd('site_params.json'),rd('etc_quantiles.json'),rd('lane_params.json')
for s,l in {'中壢':100,'台中':110,'岡山':110}.items():
    p[s]['limit']=l;p[s]['etc']=[[round(x,2) for x in q[s][t]] for t in ('0','1','2')];p[s]['lane']=lp[s]
json.dump(p,open(D/'sites.json','w',encoding='utf-8'),ensure_ascii=False)
(D/'site_params.json').unlink(missing_ok=True)
s=pd.read_csv(R/'results'/'summary.csv');s.to_json(D/'summary.json',orient='records',force_ascii=False,double_precision=4)
shutil.copy(R/'results'/'summary.csv',D/'summary.csv')
print('ok',len(s))
