import shutil,glob,os,re,pandas as pd
from sel import SEL
R='/home/user/timeless-journey/'; D=R+'public/stickers/cut/'; os.makedirs(D,exist_ok=True)
[os.remove(x) for x in glob.glob(D+'*')]
bad=set('386440 337769 387356 334300 339651 362252 406735 406736 406851 409681 409704 406641 406849 406848 400112 54144 343770 53813 54139 410503 410472 410435 409885 409841 409863 409177 409123 409184 407112 406987 407034'.split())
lists={k:[i for i in v if i not in bad] for k,v in SEL.items()}
lists['kertas']=[os.path.basename(f)[:-4] for f in sorted(glob.glob('eph/*.png'))]
names={'bunga':("Bunga vintaj","Vintage flowers"),'kupu':("Rama-rama","Butterflies"),'burung':("Burung","Birds"),'haiwan':("Haiwan vintaj","Vintage animals"),'laut':("Laut vintaj","Vintage sea"),'antik':("Barang lama","Old treasures"),'gaya':("Gaya dulu-dulu","Vintage ladies"),'kertas':("Setem & tiket","Stamps & tickets")}
from PIL import Image
out=[]
for k in ['bunga','kupu','burung','kertas','antik','gaya','haiwan','laut']:
    for i in lists[k]: Image.open(f'out/{i}.webp').save(D+i+'.webp',quality=76,method=6)
    a=f"  pack('cut-{k}', t('{names[k][0]}', '{names[k][1]}'), 'cut', '{' '.join(lists[k])}'),\n"
    out.append(a)
p=R+'src/lib/stickers.ts'; s=open(p).read(); s=re.sub(r"  pack\('cut-.*\n",'',s)
s=s.replace("export const PACKS: Pack[] = [\n","export const PACKS: Pack[] = [\n"+''.join(out)); open(p,'w').write(s)
d=pd.read_pickle('pd.pkl').set_index('objectID')
def cr(i): x=d.loc[int(i)]; return f"- {i}: "+', '.join(str(v).replace('\n',' ').replace('|',' / ') for v in (x.title,x.artistDisplayName,x.objectDate) if isinstance(v,str) and v)
ids=sorted({int(re.sub('setem-','',i)) for v in lists.values() for i in v if re.sub('setem-','',i).isdigit()})
p=R+'public/stickers/README.md'; s=open(p).read().split('\n## Stiker potong')[0].rstrip()+'\n'
if '`cut/`' not in s: s=s.replace('\n## Karya Met','- `cut/`: Dipotong dari karya Met (CC0, sama seperti di atas) dengan `tools/stickers`, nama fail ialah nombor objek. `setem-<nombor>` ialah setem yang dibuat dari karya Met. Yang lain (tiket, reben, butang dan sebagainya) dilukis untuk app ni dalam `tools/stickers/eph.js`.\n\n## Karya Met',1)
s+='\n## Stiker potong (Met)\n\n'+'\n'.join(cr(i) for i in ids)+'\n'; open(p,'w').write(s)
print({k:len(v) for k,v in lists.items()})
