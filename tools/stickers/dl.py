import pandas as pd,requests,sys,io,os
from PIL import Image
from concurrent.futures import ThreadPoolExecutor
Image.MAX_IMAGE_PIXELS=None
def get(i):
    p=f'img/{i}.jpg'
    if os.path.exists(p): return 1
    try:
        r=requests.get(f'https://storage.googleapis.com/gcs-public-data--met/{i}/0.jpg',timeout=60)
        if r.status_code!=200: return 0
        m=Image.open(io.BytesIO(r.content)); m.draft('RGB',(1000,1000)); m=m.convert('RGB'); m.thumbnail((1000,1000)); m.save(p,quality=92); return 1
    except Exception as e: return 0
def many(ids):
    with ThreadPoolExecutor(24) as x: r=list(x.map(get,ids))
    return sum(r),len(r)
