"""確認網站的 JavaScript 引擎（docs/sim.js）與 Python 引擎在同一批車上輸出一致。需要 node。"""
import sys as _s; _s.stdout.reconfigure(encoding='utf-8', errors='replace')
import sys,json,subprocess,numpy as np
from pathlib import Path
R=Path(__file__).resolve().parent.parent;sys.path.insert(0,str(R/'model'))
from engine import sim
from scenario import make
worst=0
for site,flow,seed,rule,slow,tau,lc,pl,pr,e2,off in [('台中',3600,0,0,0,0,0,.38,.04,0,None),('台中',1800,7,2,1,.5,3.,.01,.2,1,-20),('岡山',3600,8,1,1,.5,3.,.1,.1,1,0),('中壢',1800,9,2,0,.5,3.,.01,.1,1,None),('中壢',3600,1,1,0,.5,3.,.01,.1,0,None),('岡山',1800,2,0,1,.5,3.,.1,.1,0,None),('台中',1800,3,2,1,1.,3.,.05,.2,0,None),('岡山',3600,5,0,1,1.,0,.1,.1,0,None),('中壢',1800,4,1,1,0,3.,.38,.04,0,None)]:
    c,locked,meas=make(site,flow,seed,slow_offset=off)
    s=np.zeros(len(c['arr']),np.bool_)
    if slow:s[locked]=True
    o,en,ex,*_=sim(c['arr'],c['route'],c['typ'],c['wish'],c['head'],c['accept'],c['key'],c['limit'],rule,.28,s,180.,tau,lc,pl,pr,e2)
    fx={k:(v.tolist() if hasattr(v,'tolist') else v) for k,v in c.items()};fx['sticky']=s.astype(int).tolist();fx['rule']=rule;fx['opt']=dict(tau=tau,lcdur=lc,pleft=pl,pright=pr,v3=e2)
    js=f"""const {{sim}}=require('{(R/'docs'/'sim.js').as_posix()}');const c=JSON.parse(require('fs').readFileSync(0,'utf8'));
for(const k of ['arr','wish','head','accept','key'])c[k]=Float64Array.from(c[k]);for(const k of ['route','typ'])c[k]=Int32Array.from(c[k]);
const r=sim(c,c.rule,.28,c.sticky,180,null,c.opt);console.log(JSON.stringify({{end:Array.from(r.end),ch:r.laneChanges,hb:r.hardBrakes,cl:r.close15,km:r.km}}));"""
    out=json.loads(subprocess.run(['node','-e',js],input=json.dumps(fx),capture_output=True,text=True,check=True).stdout)
    d=np.abs(np.array(out['end'])-ex).max();worst=max(worst,d)
    if (int(o[:,7].sum()),int(o[:,2].sum()),int(o[:,6].sum()))!=(out['cl'],out['ch'],out['hb']) or abs(o[:,8].sum()-out['km'])>1e-6:worst=max(worst,1.)   # 計數器失配也算失敗
    print(site,flow,seed,'rule',rule,'slow',slow,'tau',tau,'lc',lc,'v3',e2,'| max end diff',d,'| close',int(o[:,7].sum()),out['cl'],'| changes',int(o[:,2].sum()),out['ch'],'| hard',int(o[:,6].sum()),out['hb'],'| km',round(o[:,8].sum(),6),round(out['km'],6))
print('OK' if worst<1e-6 else 'MISMATCH');sys.exit(0 if worst<1e-6 else 1)
