import json,struct,sys,mmap,numpy as np
import importlib.util
name,out=sys.argv[1:3]
cfg=json.load(open(f'{name}-config.json')); vocab=json.load(open(f'{name}-vocab.json'))
NV=51866 if cfg['num_mel_bins']==128 else 51865
def b2u():
    bs=list(range(33,127))+list(range(161,173))+list(range(174,256)); cs=bs[:]; n=0
    for b in range(256):
        if b not in bs: bs.append(b); cs.append(256+n); n+=1
    return {chr(c):b for b,c in zip(bs,cs)}
dec=b2u()
def mel(n):  # slaney, as in Whisper's own filters
    def h2m(f):
        f=np.asarray(f,float); return np.where(f>=1000,15+np.log(np.maximum(f,1e-9)/1000)/(np.log(6.4)/27),f*3/200)
    def m2h(m): return np.where(m>=15,1000*np.exp((np.log(6.4)/27)*(m-15)),m*200/3)
    fr=np.linspace(0,8000,201); m=m2h(np.linspace(h2m(0),h2m(8000),n+2)); d=np.diff(m); r=m[:,None]-fr[None]
    w=np.maximum(0,np.minimum(-r[:-2]/d[:-1,None],r[2:]/d[1:,None])); return (w*(2/(m[2:]-m[:-2]))[:,None]).astype(np.float32)
f=open(f'{name}.st','rb'); n=struct.unpack('<Q',f.read(8))[0]; head=json.loads(f.read(n)); base=8+n
mm=mmap.mmap(f.fileno(),0,access=mmap.ACCESS_READ)
def load(k):
    t=head[k]; a,b=t['data_offsets']; raw=mm[base+a:base+b]
    if t['dtype']=='BF16': x=(np.frombuffer(raw,'<u2').astype(np.uint32)<<16).view(np.float32)
    else: x=np.frombuffer(raw,{'F16':'<f2','F32':'<f4'}[t['dtype']]).astype(np.float32)
    return x.reshape(t['shape'])
M={'self_attn.k_proj':'attn.key','self_attn.q_proj':'attn.query','self_attn.v_proj':'attn.value','self_attn.out_proj':'attn.out','self_attn_layer_norm':'attn_ln','encoder_attn.q_proj':'cross_attn.query','encoder_attn.v_proj':'cross_attn.value','encoder_attn.k_proj':'cross_attn.key','encoder_attn.out_proj':'cross_attn.out','encoder_attn_layer_norm':'cross_attn_ln','fc1':'mlp.0','fc2':'mlp.2','final_layer_norm':'mlp_ln'}
G={'encoder.layer_norm.bias':'encoder.ln_post.bias','encoder.layer_norm.weight':'encoder.ln_post.weight','encoder.embed_positions.weight':'encoder.positional_embedding','decoder.layer_norm.bias':'decoder.ln.bias','decoder.layer_norm.weight':'decoder.ln.weight','decoder.embed_positions.weight':'decoder.positional_embedding','decoder.embed_tokens.weight':'decoder.token_embedding.weight'}
def nm(k):
    k=k.removeprefix('model.')
    if k in G: return G[k]
    p=k.split('.')
    if p[1]=='layers': return f'{p[0]}.blocks.{p[2]}.'+M['.'.join(p[3:-1])]+'.'+p[-1]
    return k
o=open(out,'wb')
o.write(struct.pack('<12i',0x67676d6c,NV,cfg['max_source_positions'],cfg['d_model'],cfg['encoder_attention_heads'],cfg['encoder_layers'],448,cfg['d_model'],cfg['decoder_attention_heads'],cfg['decoder_layers'],cfg['num_mel_bins'],1))
F=mel(cfg['num_mel_bins']); o.write(struct.pack('<2i',*F.shape)); o.write(F.tobytes())
toks=[t for t,i in sorted(vocab.items(),key=lambda x:x[1]) if i<50257]
o.write(struct.pack('<i',len(toks)))
for t in toks:
    b=bytes(dec[c] for c in t) if t!='<|endoftext|>' else t.encode(); o.write(struct.pack('<i',len(b))+b)
for k in head:
    if k in('__metadata__','proj_out.weight'): continue
    x=load(k); g=nm(k)
    if g=='decoder.token_embedding.weight': print(x.shape); x=x[:NV]
    if g in('encoder.conv1.bias','encoder.conv2.bias'): x=x.reshape(-1,1)
    ft=0 if x.ndim<2 or g in('encoder.conv1.bias','encoder.conv2.bias','encoder.positional_embedding','decoder.positional_embedding') else 1
    x=x.astype('<f2' if ft else '<f4'); e=g.encode()
    o.write(struct.pack('<3i',x.ndim,len(e),ft)); o.write(struct.pack(f'<{x.ndim}i',*x.shape[::-1])); o.write(e); o.write(x.tobytes())
o.close()
