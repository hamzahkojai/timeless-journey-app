import glob,numpy as np,os
from PIL import Image,ImageDraw
from fin import sticker
L=sorted(glob.glob('eph/*.png'))
c=9;T=190;m=Image.new('RGB',(c*T,-(-len(L)//c)*T),(196,150,140));d=ImageDraw.Draw(m)
for n,f in enumerate(L):
    a=np.asarray(Image.open(f).convert('RGBA')); k=os.path.basename(f)[:-4]
    if k.startswith('setem'): s=Image.open(f).convert('RGBA'); s=s.crop(s.getbbox()); s.thumbnail((380,380))
    else: s=sticker(a[...,:3],a[...,3],edge=6)
    s.save(f'out/{k}.webp',quality=82,method=6); s.thumbnail((T-8,T-20)); m.paste(s,(n%c*T+4,n//c*T+4),s); d.text((n%c*T+4,n//c*T+T-13),k)
m.save('fin_eph.jpg')
