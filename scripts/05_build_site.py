"""把網站要用的參數與正式結果複製到 docs/data/。"""
import json,shutil,pandas as pd
from pathlib import Path
R=Path(__file__).resolve().parent.parent;D=R/'docs'/'data';D.mkdir(parents=True,exist_ok=True)
p=json.load(open(R/'data'/'site_params.json',encoding='utf-8'))
for s,l in {'中壢':100,'台中':110,'岡山':110}.items():p[s]['limit']=l
json.dump(p,open(D/'site_params.json','w',encoding='utf-8'),ensure_ascii=False,indent=1)
s=pd.read_csv(R/'results'/'summary.csv');s.to_json(D/'summary.json',orient='records',force_ascii=False)
shutil.copy(R/'results'/'summary.csv',D/'summary.csv')
print('ok',len(s))
