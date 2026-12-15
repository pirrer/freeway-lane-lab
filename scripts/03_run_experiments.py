"""主實驗：同一批車、同一條路，只改一件事，配對比較。

規則比較（沒有被指定的龜車，所有車的期望速度都照 ETC 實測）：
  A 只看速限：在內側開到「速限減約 1 km/h」就可以留著。
  C 後面有車就讓：同 A，但同車道後方 90 公尺內有車當下比我快、或想開得比我快 3.6 km/h 以上（已被我擋住的車也算），就嘗試回中線（對應法條「不堵塞行車」）。
  B 拿掉例外：在內側、前方不受阻、時速高於 50 時，不管多快都嘗試回中線。
  回中線都是「嘗試」，機率用分站校準值，還要通過前後安全間距。
龜車實驗（定義：開在內線、沒在超車、後面有車想過卻不讓的車）：
  台數固定為主線小客車的 9%（約等於台中內線進場小客車的兩成），從內線進場的小客車隨機抽，期望速度固定為「速限＋offset」（offset＝−20、−15、−10、−5、0 km/h；台中、岡山即 90～110）。
  兩臂是同一批車、同樣速度，只差一件事：對照臂照規則（C 或 A）嘗試回中線，實驗臂進場後 180 秒內完全不離開內側（不只是不讓後車，也不靠右）。
  每批約有數十台被指定（同時在路上約數台），不是單一一台；被指定的車只改速度與「不走」，跟車與換道風格照原駕駛。
  以 C 為主：C 之下開到速限的車，後面有想開更快的車就要讓，所以「速限＋0」那格量的是「開 110、後面有人想過也不讓」的代價；A 之下這格的對照臂本來就可以不讓，只當參考。
模型設定：「擬真」＝反應延遲 0.5 秒、換道 3 秒、新版進場速度，換道機率與進場車道用 data/lane_params.json 分站校準值；「簡化」＝瞬間換道、無延遲（敏感度）。
後車依「期望速度」分組：比速限慢 10 以上、開到速限（速限前 10 km/h 內）、超速 10 以內、超速 10 以上。
統計範圍：第 5～20 分鐘從主線進場的車（前 5 分鐘暖機、匝道車不計）；龜車實驗另排除被指定的龜車本身。
每格 20 批亂數配對：先算每批的組內平均差，再對 20 批取平均與 t(19) 95% 信賴區間，另列 20 批的中位數（少數批次在模型裡塞車時，平均會被拉走）。這只反映模型內的亂數變異。
換道參數只靠內側占比校準、辨識不出來，主實驗另用誤差相近的次佳兩組參數重跑（模式「擬真｜次佳校準1/2」）。
輸出每 10 公里的秒數差（正＝變慢），旅行時間＝離場時間減排定到達時間，含主線入口等待（1,800 輛時兩臂入口等待差約 0）。
換道、急煞、追近的分母是全路段車公里（含匝道車），旅行時間只算主線進場的車。規則實驗的 share、hold 欄記為 0（沒有指定龜車）。

用法：python scripts/03_run_experiments.py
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
MODE={'擬真':(0.5,3.,None),'擬真｜次佳校準1':(0.5,3.,None),'擬真｜次佳校準2':(0.5,3.,None),'簡化':(0.,0.,None),'擬真｜超車機率0.05':(0.5,3.,.05),'擬真｜超車機率0.38':(0.5,3.,.38)}   # 反應延遲秒數、換道秒數、被擋時往左超車機率（None＝分站校準值）
SITES=['中壢','台中','岡山'];SEEDS=range(20);T19=2.093024;RULE={'A':0,'B':1,'C':2}
def groups(c,base):   # 期望速度經 m/s 換算會有 1e-14 級誤差；切點一律加 1e-6，剛好 +10 km/h 算「超速10以內」、剛好 −10 算「比速限慢10以上」
    W=c['wish']*3.6;L=c['limit']*3.6
    E=1e-6;return {'比速限慢10以上':base&(W<=L-10+E),'開到速限':base&(W>L-10+E)&(W<=L+E),'超速10以內':base&(W>L+E)&(W<=L+10+E),'超速10以上':base&(W>L+10+E),'守速限全部':base&(W<=L+1e-6),'全部':base}
def par(site,mode):
    return LP[site]['alt'][int(mode[-1])-1] if mode.startswith('擬真｜次佳校準') else LP[site]
def run(c,rule,sticky,hold,site,mode):
    P=par(site,mode);tau,lc,pl=MODE[mode];pl=P['pleft'] if pl is None else pl
    o,en,ex,*_=sim(c['arr'],c['route'],c['typ'],c['wish'],c['head'],c['accept'],c['key'],c['limit'],rule,P['rate'],sticky,hold,tau,lc,pl,P['pright'],1)
    km=o[:,8].sum()
    return ex-c['arr'],(ex<0).sum(),o[:,2].sum()*1000/km,o[:,6].sum()*1000/km,o[:,7].sum()*1000/km
def job(a):
    site,seed,flow,exp,rule,offset,share,hold,mode=a
    if exp=='規則':
        c,locked,measured=make(site,flow,seed,slow_share=0,slow_offset=0,entry_inner=par(site,mode)['entry_inner'])
        none=np.zeros(len(c['arr']),np.bool_);base=measured.copy()
        r0,r1={'B−A':(0,1),'C−A':(0,2),'B−C':(2,1)}[rule]
        x=run(c,r0,none,180.,site,mode);y=run(c,r1,none,180.,site,mode)
    else:
        c,locked,measured=make(site,flow,seed,slow_share=share,slow_offset=offset,entry_inner=par(site,mode)['entry_inner'])
        none=np.zeros(len(c['arr']),np.bool_);base=measured.copy();base[locked]=False
        s=none.copy();s[locked]=True
        x=run(c,RULE[rule],none,hold,site,mode);y=run(c,RULE[rule],s,hold,site,mode)
    assert x[1]==0 and y[1]==0,('未完成車輛',a,x[1],y[1])
    G=groups(c,base)
    K=dict(exp=exp,rule=rule,offset=offset,site=site,flow=flow,share=share,hold=hold,mode=mode,seed=seed)
    rows=[dict(K,metric=g,diff=(y[0][m]-x[0][m]).mean(),n=int(m.sum())) for g,m in G.items()]
    rows+=[dict(K,metric=k,diff=y[i]-x[i],n=0) for i,k in ((2,'換道每千車公里'),(3,'急煞每千車公里'),(4,'追近每千車公里'))]
    return rows
J=[];OFF=(-20,-15,-10,-5,0)
def add(flow,exp,rule,offset=0,share=.09,hold=180.,mode='擬真'):
    global J;J+=[(s,i,flow,exp,rule,offset,share,hold,mode) for s in SITES for i in SEEDS]
for mode in ('擬真','簡化'):
    for flow in (1800,3600,5400):
        for r in ('B−A','C−A','B−C'):add(flow,'規則',r,share=0,hold=0,mode=mode)
for flow in (1800,3600):
    for o in OFF:
        add(flow,'龜車不讓','C',o);add(flow,'龜車不讓','A',o);add(flow,'龜車不讓','C',o,mode='簡化')
        if flow==1800:add(flow,'龜車不讓','C',o,share=.045)
    for o in (-20,0):
        for h in (60.,300.):add(flow,'龜車不讓','C',o,hold=h)
    for md in ('擬真｜超車機率0.05','擬真｜超車機率0.38'):   # 超車頻率敏感度（校準值只靠車道占比推得）
        add(flow,'規則','B−A',share=0,hold=0,mode=md);add(flow,'龜車不讓','C',-20,mode=md);add(flow,'龜車不讓','C',0,mode=md)
    for md in ('擬真｜次佳校準1','擬真｜次佳校準2'):   # 車道占比誤差相近的另兩組換道參數，主結論要三組都成立
        for r in ('B−A','C−A'):add(flow,'規則',r,share=0,hold=0,mode=md)
        for o in OFF:add(flow,'龜車不讓','C',o,mode=md)
with ThreadPoolExecutor(7) as p:d=pd.DataFrame([r for rs in p.map(job,J) for r in rs])
K=['mode','exp','rule','offset','flow','share','hold']
d=d.sort_values(K+['site','seed','metric']).reset_index(drop=True)
(R/'results').mkdir(exist_ok=True);d.to_csv(R/'results'/'runs.csv',index=False,encoding='utf-8',float_format='%.6f')
g=d.groupby(K+['metric','site'])['diff']
s=g.agg(['mean','median','std','count','min','max']).reset_index();s['ci95']=s['std']/np.sqrt(s['count'])*T19
s['lo']=s['mean']-s.ci95;s['hi']=s['mean']+s.ci95
s['share_slower']=g.apply(lambda v:(v>0).mean()).values
s.to_csv(R/'results'/'summary.csv',index=False,encoding='utf-8',float_format='%.6f')
v=s[(s['mode']=='擬真')&(((s.share==.09)&(s.hold==180))|(s.exp=='規則'))]
for f in (1800,3600):
    print('==',f);print(v[v.flow==f].pivot_table(index=['exp','rule','offset','metric'],columns='site',values='mean').round(2).to_string())
