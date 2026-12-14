"""三車道高速公路模擬引擎（10 公里主線，5 公里處接入口匝道與約 500 公尺加速車道）。

預設參數（v3=0）時，計算結果與 2026-12-14 驗證過的版本逐位相同（scripts/06_check_engine.py）；v3=1 是第 3 版行為，見下方 v3 說明。
- 時間步長 0.5 秒。跟車用 IDM 類型公式（期望速度、跟車時距、舒適減速），另有防重疊的安全速度上限。
- 車道 0＝內側、1＝中線、2＝外側、3＝加速車道。大型車不進內側。
- 換道：被前車擋住時往左超車；在內側且不受阻、時速高於 50 時，每次判斷以 rate 機率考慮回中線。
  rule=0（A，台灣現行）：已達「速限減約 1 km/h」就可以留在內側。
  rule=1（B，拿掉 110 例外）：不管開多快都嘗試回中線。
  rule=2（C）：A 之外，同車道後方 90 公尺內有更快的車時也回中線。
- sticky／hold：指定的內線慢車進場後 hold 秒內不離開內側（模擬「佔用內線」）。
- tau：反應延遲（秒，0.5 的倍數）。>0 時駕駛依 tau 秒前看到的前車位置與速度，加上「速度差×tau」推估現在的距離來決定加減速（Treiber 等人的 Human Driver Model 做法）。外推用的速度差取 tau 秒前自己與前車的速度；加速度公式裡自己的車速用當下值。
  緊急煞停的安全上限仍以真實距離計算，被它介入的次數記在 out 第 5 欄。
- lcdur：換道所需秒數。>0 時換道車在這段時間同時佔著原車道與目標車道，兩邊後車都要讓它。
- rate：內側不受阻時每次判斷回中線的機率；pleft：被前車擋住時往左超車的機率；pright：小客車在中線不受阻時往外側靠的機率（大型車至少 0.1）。
- v3：第 3 版行為開關（0＝舊版）。1 時有兩處不同：
  (1) 主線進場速度只受「以 2 m/s² 減速來得及降到前車速度」限制，前車遠時以期望速度進場；舊版不超過最上游前車速度＋1 m/s、主線上限 34 m/s，會把快車進場速度壓住。匝道兩版相同。
  (2) 規則 C 的「後面有車」：後方 90 公尺內的車，當下比我快 1 m/s，或「想開的速度」比我當下快 1 m/s（已經跟上、被我擋住的車），都算要讓；舊版只看當下車速，後車一跟上就不算。
- tau=0、lcdur=0、pleft=.38、pright=.04、v3=0 時與舊版逐位相同（scripts/06_check_engine.py）。換道規則要求前後都留有足夠車程空間。
回傳：每分鐘統計 out、各車進場時間、離場時間，以及受阻秒數等。
"""
import numpy as np
from numba import njit
# common driver-specific decision variates, independent of lane order
@njit(cache=True,nogil=True)
def sim(arr,route,typ,wish,head,accept,key,limit,rule,rate,sticky,hold,tau=0.,lcdur=0.,pleft=.38,pright=.04,v3=0):
 N=len(arr);dt=.5;L=10000.; ramp=5000.
 K=int(round(tau/dt));xh=np.zeros((K+1,N+1));vh=np.zeros((K+1,N+1))
 fr=np.full(N+1,-1,np.int64);lcu=np.zeros(N+1)
 x=np.zeros(N+1);x[N]=1e6
 v=np.zeros(N+1);v[N]=50.
 ln=np.zeros(N+1,np.int64);length=np.zeros(N+1);length[:N]=np.where(typ==0,4.6,np.where(typ==1,10.,16.))
 ix=np.empty(N,np.int64); m=0
 end=np.full(N,-1.);entry=end.copy(); cool=np.zeros(N);hard=np.zeros(N);tt=np.zeros(N)
 F=np.empty((N,4),np.int64);B=F.copy();last=np.empty(4,np.int64)
 nxt=v.copy();q=np.empty((4,N),np.int64);lo=np.zeros(4,np.int64);hi=lo.copy()
 j=0;out=np.zeros((180,17)); changed=np.zeros(110);active=0
 blocked=np.zeros(N);innerblocked=np.zeros(N);stuck=np.zeros(N);trail=np.zeros(N+1,np.int64)
 peak=0;leadsec=0.;queueSec=0.;tail=np.zeros(N+1,np.int64)
 for step in range(21600):
  t=step*dt; minute=step//120
  if j==N and m==0 and lo.sum()==hi.sum():break
  while j<N and arr[j]<=t:
   a=route[j];q[a,hi[a]]=j;hi[a]+=1;j+=1
  last[:]=N
  for h in range(m-1,-1,-1):
   i=ix[h];last[ln[i]]=i
   if lcu[i]>t:last[fr[i]]=i
  for a in range(4):
   if lo[a]==hi[a]:continue
   pos=ramp if a==3 else 0.
   z=last[a];gap=x[z]-pos-length[z]
   i=q[a,lo[a]]
   if v3==1 and a<3:speed=min(wish[i],np.sqrt(v[z]*v[z]+4.*max(gap-2.,0.)))   # 新版：只受「以 2 m/s² 減速來得及跟上前車」限制
   else:speed=min(wish[i],v[z]+1.,21. if a==3 else 34.)
   if gap<2+speed*head[i]*.82:continue
   lo[a]+=1;ln[i]=a;x[i]=pos;v[i]=speed;entry[i]=t;ix[m]=i;m+=1
  out[minute,0]+=(hi[:3].sum()-lo[:3].sum())/120
  out[minute,1]+=(hi[3]-lo[3])/120
  # insertion sort by position 
  for h in range(1,m):
   i=ix[h];b=h
   while b>0 and x[ix[b-1]]>x[i]:
    ix[b]=ix[b-1];b-=1
   ix[b]=i
  last[:]=N
  for h in range(m):
   i=ix[h]
   for a in range(4):B[i,a]=last[a]
   last[ln[i]]=i
   if lcu[i]>t:last[fr[i]]=i
  last[:]=N
  for h in range(m-1,-1,-1):
   i=ix[h]
   for a in range(4):F[i,a]=last[a]
   last[ln[i]]=i
   if lcu[i]>t:last[fr[i]]=i
  changed[:]=0
  for h in range(m-1,-1,-1):
   i=ix[h];a=ln[i];b=a;z=F[i,a];u=v[i];gap=x[z]-x[i]-length[z]
   if a!=3 and (cool[i]>t or (step+i)%2):continue
   bits=(key[i]+step*2654435761)&4294967295;bits=((bits^(bits>>16))*73244475)&4294967295;bits=((bits^(bits>>16))*73244475)&4294967295;r=(bits^(bits>>16))/4294967296.
   held=gap<max(17.,3.2*u) and v[z]+1.25<wish[i]
   if a==3:b=2
   elif held and a>0 and (a==2 or typ[i]==0) and r<pleft:b=a-1
   elif a==0 and sticky[i] and t-entry[i]<hold:continue
   elif a==0 and not held and u>13.89:
    k=B[i,0]
    rear=k!=N and x[i]-x[k]<90 and (v[k]>u+1. or (v3==1 and wish[k]>u+1.))
    if r<rate and (u<limit-.28 or rule==1 or (rule==2 and rear)):b=1
   elif a==1 and not held and r<(pright if typ[i]==0 else max(pright,.1)):b=2
   elif a==2 and 4700<x[i]<5430 and r<.15 and F[i,3]!=N:b=1
   if b==a:continue
   f=F[i,b];k=B[i,b];d=x[f]-x[i]-length[f];e=x[i]-x[k]-length[i] if k!=N else 1e6
   g=accept[i] if a!=3 else max(.36,.77-(x[i]-ramp)/850)
   if d<2+g*u+1.3*max(0.,u-v[f]) or e<2+g*v[k]+1.3*max(0.,v[k]-u):continue
   if b>a and d<3*u and v[f]+1<wish[i]:continue
   if a<3 and b<a and d<gap and v[f]<=v[z]:continue
   cell=int(x[i]/100)+1
   if changed[cell-1]+changed[cell]+changed[cell+1]:continue
   changed[cell]=1;ln[i]=b;cool[i]=t+6
   if lcdur>0:fr[i]=a;lcu[i]=t+lcdur
   if a!=3:out[minute,2]+=1
   if a==0:out[minute,3]+=1
   if a==3:out[minute,4]+=1
  if K>0:
   xh[step%(K+1)]=x;vh[step%(K+1)]=v
  sd=(step+1)%(K+1)
  last[:]=N
  for h in range(m-1,-1,-1):
   i=ix[h];a=ln[i];z=last[a];last[a]=i;u=v[i]
   z2=N
   if lcu[i]>t:
    z2=last[fr[i]];last[fr[i]]=i
    if z2!=N and x[z2]-length[z2]>=x[z]-length[z]:z2=N
    elif z2!=N:z,z2=z2,z
   gap=x[z]-x[i]-length[z];w=v[z]
   close=z!=N and gap<max(10.,3*u)
   slow=close and wish[i]-u>=10/3.6 and wish[i]-w>=5/3.6
   if slow and a!=3:
    blocked[i]+=dt
    if a==0:innerblocked[i]+=dt
   trail[i]=0
   if a==0:
    if sticky[i] and t-entry[i]<hold:
     trail[i]=1;leadsec+=dt
    elif close and trail[z]>0:
     trail[i]=trail[z]+1
     peak=max(peak,trail[i]-1);queueSec+=dt
     if slow:stuck[i]+=dt
   if a==3 and 5499-x[i]<gap:gap=5499-x[i];w=0.
   if gap<-.0001:raise ValueError('overlap')
   p=1.65 if typ[i]==0 else .95
   gp=gap;wp=w
   if K>0 and z!=N and step>=K and entry[i]<=t-tau and entry[z]<=t-tau and not (a==3 and 5499-x[i]<=gap):
    gd=xh[sd,z]-xh[sd,i]-length[z];wp=vh[sd,z]
    gp=gd-tau*(vh[sd,i]-wp)
   desired=2+max(0.,head[i]*u+u*(u-wp)/(2*np.sqrt(2.1*p)))
   acc=p*(1-(u/wish[i])**4-(desired/max(.1,gp))**2)
   if z2!=N:
    g2=x[z2]-x[i]-length[z2];w2=v[z2]
    if g2<-.0001:raise ValueError('overlap2')
    d2=2+max(0.,head[i]*u+u*(u-w2)/(2*np.sqrt(2.1*p)))
    acc=min(acc,p*(1-(u/wish[i])**4-(d2/max(.1,g2))**2))
   # courtesy response to vehicle in merge lane
   if a==2 and last[3]!=N and 10<x[last[3]]-x[i]<42 and x[last[3]]>5250 and u>v[last[3]]:acc=min(acc,-1.3)
   safe=max(0.,np.sqrt((4*dt)**2+w*w+8*max(0.,gap-.4))-4*dt)
   prop=max(0.,u+dt*max(-7.,acc))
   nxt[i]=min(prop,safe,max(0.,w-8*dt)+max(0.,gap-.1)/dt)
   if z2!=N:
    nxt[i]=min(nxt[i],max(0.,np.sqrt((4*dt)**2+w2*w2+8*max(0.,g2-.4))-4*dt),max(0.,w2-8*dt)+max(0.,g2-.1)/dt)
   if prop>nxt[i]+.001:out[minute,5]+=1
   brake=(u-nxt[i])/dt>=3;near=z!=N and u>w and gap<1.5*(u-w)
   if brake and not hard[i]:out[minute,6]+=1
   if near and not tt[i]:out[minute,7]+=1
   hard[i]=brake;tt[i]=near
  b=0
  for h in range(m):
   i=ix[h];v[i]=nxt[i];old=x[i];x[i]+=v[i]*dt
   out[minute,8]+=v[i]*dt/1000
   if 4500<=old<5500 and ln[i]!=3:
    out[minute,9]+=v[i]*3.6;out[minute,10]+=1
   if old<5700<=x[i]:
    out[minute,11]+=1;out[minute,12]+=v[i]*3.6
    if ln[i]==0:out[minute,13]+=1
   if old<4200<=x[i]:out[minute,14]+=1
   if x[i]>=L:
    end[i]=t+dt-(x[i]-L)/v[i];out[minute,15]+=1
   else:ix[b]=i;b+=1
  m=b;out[minute,16]+=m/120;active=minute
 return out[:active+1],entry,end,blocked,innerblocked,stuck,peak,queueSec,leadsec
