import sys,os,numpy as np,cv2
cv2.setNumThreads(1)
from PIL import Image
from sel import SEL
def sticker(im,al,size=400,edge=8,ss=2):
    al=cv2.GaussianBlur(al.astype(np.float32)/255,(0,0),1); al=np.clip((al-.35)/.4,0,1)
    n,l,st,_=cv2.connectedComponentsWithStats((al>.5).astype('uint8'))
    if n<2: return None
    big=st[1:,4].max(); lut=st[:,4]>big*.04; lut[0]=False; keep=lut[l]; keep=cv2.dilate(keep.astype('uint8'),np.ones((5,5)))
    al=al*keep; ys,xs=np.where(al>.3); a,b,c,d=ys.min(),ys.max()+1,xs.min(),xs.max()+1
    im=im[a:b,c:d]; al=al[a:b,c:d]; k=(size-2*edge)/max(im.shape[:2]); k*=min(1.0,1) 
    W,H=max(1,round(im.shape[1]*k)),max(1,round(im.shape[0]*k)); ip=cv2.INTER_AREA if k<1 else cv2.INTER_CUBIC
    # premultiplied, so that no background shows at the edge
    p=cv2.resize(im.astype(np.float32)*al[...,None],(W,H),interpolation=ip); A=cv2.resize(al,(W,H),interpolation=ip)
    A=np.pad(np.clip(A,0,1),edge); p=np.pad(p,((edge,edge),(edge,edge),(0,0)))
    r=edge-1; y,x=np.mgrid[-r:r+1,-r:r+1]; K=(x*x+y*y<=r*r+1).astype('uint8')
    o=cv2.dilate((A>.35).astype('uint8')*255,K); o=cv2.morphologyEx(np.pad(o,20),cv2.MORPH_CLOSE,cv2.getStructuringElement(cv2.MORPH_ELLIPSE,(15,15)))[20:-20,20:-20]
    # small holes are filled with paper
    f=cv2.findContours(o,cv2.RETR_CCOMP,cv2.CHAIN_APPROX_NONE)
    for c_,h_ in zip(f[0],f[1][0] if f[1] is not None else []):
        if h_[3]>=0 and cv2.contourArea(c_)<1400: cv2.drawContours(o,[c_],-1,255,-1)
    o=cv2.GaussianBlur(o.astype(np.float32)/255,(0,0),1.3); o=np.clip((o-.35)/.3,0,1)
    rgb=p+np.array([255,253,246],np.float32)*(1-A[...,None])
    return Image.fromarray(np.dstack([np.clip(rgb,0,255),o*255]).astype('uint8'))
if __name__=='__main__':
    os.makedirs('out',exist_ok=True)
    for th in sys.argv[1:]:
        L=[]
        for i in SEL[th]:
            if not os.path.exists(f'mask2/{i}.png'): continue
            s=sticker(np.asarray(Image.open(f'img/{i}.jpg')),np.asarray(Image.open(f'mask2/{i}.png')))
            if s: s.save(f'out/{i}.webp',quality=80,method=6); L.append(i)
        c=10; T=170; m=Image.new('RGB',(c*T,-(-len(L)//c)*(T+12)),(196,150,140))
        from PIL import ImageDraw; dr=ImageDraw.Draw(m)
        for n,i in enumerate(L):
            s=Image.open(f'out/{i}.webp'); s.thumbnail((T-8,T-8)); m.paste(s,(n%c*T+4,n//c*(T+12)+4),s); dr.text((n%c*T+4,n//c*(T+12)+T-2),i)
        m.save(f'fin_{th}.jpg',quality=88)
