"""從高公局 VD 歷史檔（VDLive_HHMM.xml.gz）抽出三站主線與入口匝道的逐分鐘、逐車道資料。

用法：python scripts/01_extract.py <原始檔資料夾>
原始檔資料夾結構：<資料夾>/<YYYYMMDD>/VDLive_HHMM.xml.gz（與官方目錄相同，可用 00_fetch.py 下載）。
輸出：data/vd_minutes.csv
注意：檔名分鐘＝資料時間＋1 分鐘（VDLive_0501 的 DataCollectTime 是 05:00）。LaneID 0＝內側車道。
"""
import sys as _s; _s.stdout.reconfigure(encoding='utf-8', errors='replace')
import gzip,sys,csv
import xml.etree.ElementTree as ET
from pathlib import Path
NS='{http://traffic.transportdata.tw/standard/traffic/schema/}'
# 主線：國一北上三個測點；匝道：同站北上入口（I），台中只用入口 1（見 README）
MAIN={'VD-N1-N-61.580-M-LOOP':'中壢','VD-N1-N-177.990-M-LOOP':'台中','VD-N1-N-348.002-M-Loop':'岡山'}
RAMP_PREFIX={'VD-N1-N-62-I-':'中壢','VD-N1-N-178-I-':'台中','VD-N1-N-349-I-':'岡山'}
DAYS=[f'202603{d:02}' for d in range(2,16)]; HOURS=[5,7,8,12,17,18,21,23]
def site_of(vid):
    if vid in MAIN: return MAIN[vid],'main'
    for p,s in RAMP_PREFIX.items():
        if vid.startswith(p) and 'X-' not in vid[len(p):]: return s,'ramp'
    return None,None
def main(root):
    root=Path(root);out=Path(__file__).resolve().parent.parent/'data'/'vd_minutes.csv';n=0;missing=[]
    with open(out,'w',newline='',encoding='utf-8') as f:
        w=csv.writer(f);w.writerow(['date','hour','minute','vd','site','kind','status','lane','speed','occupancy','S','S_speed','L','L_speed','T','T_speed'])
        for day in DAYS:
            for h in HOURS:
                for m in range(10):
                    p=root/day/f'VDLive_{h:02d}{m+1:02d}.xml.gz'
                    if not p.exists(): missing.append(str(p));continue
                    tree=ET.fromstring(gzip.decompress(p.read_bytes()))
                    for v in tree.iter(NS+'VDLive'):
                        vid=v.findtext(NS+'VDID');site,kind=site_of(vid)
                        if not site: continue
                        t=v.findtext(NS+'DataCollectTime')
                        assert t[:10].replace('-','')==day and t[11:16]==f'{h:02d}:{m:02d}',(p,t)
                        for lane in v.iter(NS+'Lane'):
                            veh={x.findtext(NS+'VehicleType'):(int(x.findtext(NS+'Volume')),int(x.findtext(NS+'Speed'))) for x in lane.iter(NS+'Vehicle')}
                            w.writerow([day,h,m,vid,site,kind,int(v.findtext(NS+'Status')),int(lane.findtext(NS+'LaneID')),int(lane.findtext(NS+'Speed')),int(lane.findtext(NS+'Occupancy')),*veh['S'],*veh['L'],*veh['T']]);n+=1
    print('rows',n,'missing files',len(missing))
if __name__=='__main__': main(sys.argv[1])
