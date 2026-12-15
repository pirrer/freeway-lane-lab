"""把台北黑體（Taipei Sans TC Beta，SIL Open Font License 1.1）切成只含網頁用到的字，供 docs/story.html 與 index.html 使用。

用法：python scripts/08_subset_fonts.py
字體原檔（不進 git）：raw/fonts/TaipeiSansTCBeta-Bold.ttf、TaipeiSansTCBeta-Regular.ttf
輸出：docs/fonts/sans-700.woff2、sans-400.woff2、LICENSE-TaipeiSans.txt
網頁文字有改動時要重跑，否則新出現的字會退回系統字體。
"""
import sys as _s; _s.stdout.reconfigure(encoding='utf-8', errors='replace')
from pathlib import Path
from fontTools.ttLib import TTFont
from fontTools import subset
R=Path(__file__).resolve().parent.parent;D=R/'docs';O=D/'fonts';O.mkdir(exist_ok=True)
text=''.join((D/n).read_text(encoding='utf-8') for n in ('story.html','story-ui.js','story.js','index.html'))
chars=''.join(sorted(set(text)|set('0123456789+−-≈.,，。、：；？！「」（）%秒次台公里分鐘批')))
for src,w in (('TaipeiSansTCBeta-Bold.ttf',700),('TaipeiSansTCBeta-Regular.ttf',400)):
    f=TTFont(R/'raw'/'fonts'/src)
    opt=subset.Options();opt.flavor='woff2';opt.layout_features=['*'];opt.name_IDs=['*'];opt.name_languages=['*']
    s=subset.Subsetter(opt);s.populate(text=chars);s.subset(f)
    out=O/f'sans-{w}.woff2';f.flavor='woff2';f.save(out);print(out.name,out.stat().st_size//1024,'KB')
n=TTFont(R/'raw'/'fonts'/'TaipeiSansTCBeta-Bold.ttf')['name']
(O/'LICENSE-TaipeiSans.txt').write_text(f"Taipei Sans TC Beta\n{n.getDebugName(0)}\n\n{n.getDebugName(13)}\n{n.getDebugName(14)}\n\n本網站只使用了其中部分字元（子集化），字體本身未做其他修改。\n",encoding='utf-8')
for old in ('serif-900.woff2','serif-600.woff2','OFL.txt'):(O/old).unlink(missing_ok=True)
print('chars',len(chars))
