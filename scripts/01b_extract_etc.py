"""從高公局 ETC 逐車旅次資料（TDCS M06A）算出三站所在門架區間的逐車速度。

用法：python scripts/01b_extract_etc.py <M06A 解壓資料夾>
來源：https://tisvcloud.freeway.gov.tw/history/TDCS/M06A/M06A_YYYYMMDD.tar.gz
範圍：2026-03-02～08，清晨 04、05 時與深夜 22、23 時（車少，車速接近駕駛想開的速度）。
門架區間（北上，門架代碼的數字＝公里×10）：
  中壢 01F0664N→01F0633N（66.4→63.3 km）、01F0633N→01F0616N（63.3→61.6 km）
  台中 01F1802N→01F1774N（180.2→177.4 km）
  岡山 01F3535N→01F3460N（353.5→346.0 km）
車種：31 小客車、32 小貨車、41 大客車、42 大貨車、5 聯結車。
輸出：data/etc_speeds.csv（每台車每個區間一列，只保留 40～200 km/h）。
"""
import sys as _s; _s.stdout.reconfigure(encoding='utf-8', errors='replace')
import sys,csv,re
from datetime import datetime
from pathlib import Path
SEG={('01F0664N','01F0633N'):'中壢',('01F0633N','01F0616N'):'中壢',('01F1802N','01F1774N'):'台中',('01F3535N','01F3460N'):'岡山'}
root=Path(sys.argv[1]);out=Path(__file__).resolve().parent.parent/'data'/'etc_speeds.csv';n=0
with open(out,'w',newline='',encoding='utf-8') as f:
    w=csv.writer(f);w.writerow(['date','hour','site','from','to','vtype','km','seconds','kmh'])
    for p in sorted(root.glob('202603*/*/TDCS_M06A_*.csv')):
        day,hour=p.parts[-3],int(p.parts[-2])
        if not ('20260302'<=day<='20260308') or hour not in (4,5,22,23):continue
        for line in open(p,encoding='utf-8'):
            parts=line.rstrip('\n').split(',',7)
            if len(parts)<8:continue
            pts=[x.strip().split('+') for x in parts[7].split(';')]
            for (t1,g1),(t2,g2) in zip(pts,pts[1:]):
                site=SEG.get((g1,g2))
                if not site:continue
                km=(int(g1[3:7])-int(g2[3:7]))/10
                sec=(datetime.fromisoformat(t2)-datetime.fromisoformat(t1)).total_seconds()
                if sec<=0:continue
                v=km/sec*3600
                if 40<=v<=200:w.writerow([day,hour,site,g1,g2,parts[0],km,int(sec),round(v,2)]);n+=1
print('rows',n)
