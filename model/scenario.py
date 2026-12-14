"""依站點參數產生一批車（與驗證版 run.make 的台灣基準相同）。"""
import json,numpy as np
from pathlib import Path
PARAMS=json.load(open(Path(__file__).resolve().parent.parent/'data'/'site_params.json',encoding='utf-8'))
LIMIT={'中壢':100,'台中':110,'岡山':110}
def make(site,flow=3600,seed=0,slow_cap=95.,slow_share=.20):
    """flow：每小時需求（輛）；模擬送車 15 分鐘。slow_share：內線進場小客車中，被指定為慢車的比例上限（依駕駛風格最慢者）。"""
    p=PARAMS[site];frac,hvy,car,bus,truck=p['ramp_share'],p['heavy_share'],p['speed_S'],p['speed_L'],p['speed_T']
    rng=np.random.default_rng(828700+1000*flow+seed);N=flow//4
    arr=np.sort(rng.random(N)*900)
    typ=(rng.random(N)<hvy)*(1+(rng.random(N)<.35).astype(int))      # 0 小客車、1 大客車／貨車、2 聯結車
    style=rng.normal(size=N).clip(-2.5,2.5)                            # 駕駛風格：越大越想開快、跟得越近
    lim=LIMIT[site]
    head=np.clip(1.15-.2*style+.28*(typ>0),.65,1.95)                  # 跟車時距（秒）
    accept=np.clip(.74-.17*style+.12*(typ>0),.35,1.35)                # 換道可接受的時距（秒）
    u=rng.random(N)
    route=np.where(typ>0,np.where(u<.35,1,2),np.where(u<.34,0,np.where(u<.69,1,2)))  # 進場車道
    route[rng.random(N)<frac]=3                                        # 從匝道進場
    key=rng.integers(0,4294967296,size=N)
    inside=np.where(route==0)[0]
    low=rng.permutation(inside[np.argsort(style[inside])[:round(.20*len(inside))]])
    wish=(np.array([car+7,bus+3,truck+3])[typ]+style*np.where(typ==0,10,6)).clip(62,lim+25)  # 期望速度＝清晨深夜實測車速＋7（小車）／+3，按風格分散
    wish[low]=np.minimum(wish[low],slow_cap)
    locked=low[:round(len(inside)*slow_share)]
    return dict(arr=arr,route=route,typ=typ,wish=wish/3.6,head=head,accept=accept,key=key,limit=lim/3.6),locked,low,inside
