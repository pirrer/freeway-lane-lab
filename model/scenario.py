"""依站點參數產生一批車。

flow 是「主線」每小時需求（輛），另依實測的匝道／主線比加上匝道車。
送車 20 分鐘，前 5 分鐘是暖機（路從空到有車），只統計第 5～20 分鐘進場的車。
"""
import json,numpy as np
from pathlib import Path
PARAMS=json.load(open(Path(__file__).resolve().parent.parent/'data'/'site_params.json',encoding='utf-8'))
ETCQ=json.load(open(Path(__file__).resolve().parent.parent/'data'/'etc_quantiles.json',encoding='utf-8'))
from math import erf,sqrt
LIMIT={'中壢':100,'台中':110,'岡山':110}
SEND=1200.;WARM=300.
def make(site,flow=3600,seed=0,slow_cap=95.,slow_share=.20,slow_pool=.20,speed='etc',entry_inner=.34,slow_offset=None):
    """slow_pool：內線進場小客車中，駕駛風格最慢、期望速度不超過 slow_cap 的比例（基準設定，各實驗相同）。
    slow_share：其中被指定「留在內線」的比例（不超過 slow_pool 時從這群裡抽；超過時擴大這群）。
    slow_offset（新版定義，給數字就啟用）：龜車台數＝主線小客車（不含匝道車）的 slow_share 比例，從內線進場的小客車中隨機抽，
    期望速度固定為「速限＋slow_offset」km/h。台數以全部主線小客車為基準，換道參數（entry_inner）不同時台數仍相同。
    只有這些車被改速度，其他車全照 ETC 實測。slow_share=0 時沒有任何車被改。此時 slow_cap、slow_pool 不使用。"""
    p=PARAMS[site];frac,hvy,car,bus,truck=p['ramp_share'],p['heavy_share'],p['speed_S'],p['speed_L'],p['speed_T']
    rng=np.random.default_rng(828700+1000*flow+seed)
    N=int(round(flow*(1+frac)*SEND/3600))
    arr=np.sort(rng.random(N)*SEND)
    typ=(rng.random(N)<hvy)*(1+(rng.random(N)<.35).astype(int))      # 0 小客車、1 大客車／貨車、2 聯結車
    style=rng.normal(size=N).clip(-2.5,2.5)                            # 駕駛風格：越大越想開快、跟得越近
    lim=LIMIT[site]
    head=np.clip(1.15-.2*style+.28*(typ>0),.65,1.95)                  # 跟車時距（秒）
    accept=np.clip(.74-.17*style+.12*(typ>0),.35,1.35)                # 換道可接受的時距（秒）
    u=rng.random(N)
    route=np.where(typ>0,np.where(u<.35,1,2),np.where(u<entry_inner,0,np.where(u<entry_inner+.35,1,2)))  # 主線進場車道（小客車進內側的比例 entry_inner）
    route[rng.random(N)<frac/(1+frac)]=3                               # 匝道車：匝道／主線＝frac
    key=rng.integers(0,4294967296,size=N)
    inside=np.where(route==0)[0]
    pool=max(slow_pool,slow_share)
    low=rng.permutation(inside[np.argsort(style[inside])[:round(pool*len(inside))]])
    if speed=='etc':  # 期望速度：駕駛風格對應到 ETC 實測逐車速度分布的同一百分位（依站點、車種）
        pct=np.array([50*(1+erf(z/sqrt(2))) for z in style])
        wish=np.empty(N)
        for t in (0,1,2):
            m=typ==t;wish[m]=np.interp(pct[m],np.arange(101),ETCQ[site][str(t)])
        wish=wish.clip(60,None)
    else:  # 舊版：清晨深夜 VD 均速＋7（小車）／+3，依風格分散，上限速限＋25
        wish=(np.array([car+7,bus+3,truck+3])[typ]+style*np.where(typ==0,10,6)).clip(62,lim+25)
    if slow_offset is None:
        wish[low]=np.minimum(wish[low],slow_cap)
        locked=low[:round(len(inside)*slow_share)]
    else:
        k=round(slow_share*((typ==0)&(route!=3)).sum());assert k<=len(inside),'內線進場的小客車不夠抽'
        locked=rng.permutation(inside)[:k]
        wish[locked]=lim+slow_offset
    measured=(arr>=WARM)&(route!=3)
    return dict(arr=arr,route=route,typ=typ,wish=wish/3.6,head=head,accept=accept,key=key,limit=lim/3.6),locked,measured
