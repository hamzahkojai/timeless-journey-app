import onnxruntime as ort,numpy as np,os,sys
from PIL import Image
from sel import SEL
from dl import get
ids=[i for v in SEL.values() for i in v]; os.makedirs('mask2',exist_ok=True)
k=int(sys.argv[1]); o=ort.SessionOptions(); o.intra_op_num_threads=4; o.enable_cpu_mem_arena=False; o.enable_mem_pattern=False
s=ort.InferenceSession('i.onnx',o); n=s.get_inputs()[0].name
for i in ids:
    if os.path.exists(f'mask2/{i}.png'): continue
    get(i)
    if not os.path.exists(f'img/{i}.jpg'): print('none',i); continue
    m=Image.open(f'img/{i}.jpg'); W,H=m.size; full=m
    card=406600<int(i)<410800; bx=(int(W*.075),int(H*.045),int(W*.925),int(H*.955)) if card else (0,0,W,H); m=m.crop(bx); x=(np.asarray(m.resize((1024,1024)),np.float32)/255-.5)
    y=s.run(None,{n:x.transpose(2,0,1)[None].astype(np.float32)})[-1][0,0]
    if y.max()>1.01 or y.min()<0: y=1/(1+np.exp(-y))
    M=Image.new('L',(W,H)); M.paste(Image.fromarray((y*255).astype('uint8')).resize(m.size),bx[:2]); M.save(f'mask2/{i}.png'); print(i,flush=True)
