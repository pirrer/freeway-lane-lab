"""從高公局交通資料庫下載本實驗用到的 VD 歷史檔（約 1,120 個檔、500 MB）。

用法：python scripts/00_fetch.py <存放資料夾>
來源：https://tisvcloud.freeway.gov.tw/history/motc20/VD/<YYYYMMDD>/VDLive_HHMM.xml.gz
範圍：2026-03-02～03-15，每天 05、07、08、12、17、18、21、23 時的前 10 分鐘。
"""
import sys as _s; _s.stdout.reconfigure(encoding='utf-8', errors='replace')
import sys,time,gzip,requests
from pathlib import Path
DAYS=[f'202603{d:02}' for d in range(2,16)];HOURS=[5,7,8,12,17,18,21,23]
root=Path(sys.argv[1]);s=requests.Session()
for day in DAYS:
    for h in HOURS:
        for m in range(1,11):
            p=root/day/f'VDLive_{h:02d}{m:02d}.xml.gz'
            if p.exists():continue
            p.parent.mkdir(parents=True,exist_ok=True)
            for i in range(4):
                try:
                    r=s.get(f'https://tisvcloud.freeway.gov.tw/history/motc20/VD/{day}/{p.name}',timeout=30);r.raise_for_status()
                    gzip.decompress(r.content);p.write_bytes(r.content);break
                except Exception as e:print(p.name,e);time.sleep(2+i)
    print(day,'done',flush=True)
