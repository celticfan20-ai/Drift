"""real heights round Monument Valley from the public terrain tiles on AWS (USGS 3DEP 10 m)"""
import math,io,sys,urllib.request,numpy as np
from PIL import Image; from concurrent.futures import ThreadPoolExecutor
S=sys.argv[1] # python3 scripts/pano/fetch-monument.py <work folder>
LAT,LON=36.9823,-110.1118
def xy(la,lo,z): n=2**z; return (lo+180)/360*n,(1-math.asinh(math.tan(math.radians(la)))/math.pi)/2*n
def get(a):
    z,x,y=a
    for k in range(4):
        try: im=np.asarray(Image.open(io.BytesIO(urllib.request.urlopen(f'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',timeout=20).read())).convert('RGB'),np.float32); return im[...,0]*256+im[...,1]+im[...,2]/256-32768
        except Exception as e: err=e
    raise err
def patch(z,half):
    X,Y=xy(LAT,LON,z); m=156543.034*math.cos(math.radians(LAT))/2**z; r=half/m/256; x0,x1,y0,y1=int(X-r),int(X+r),int(Y-r),int(Y+r); T=[(z,x,y) for y in range(y0,y1+1) for x in range(x0,x1+1)]
    with ThreadPoolExecutor(16) as ex: R=list(ex.map(get,T))
    w=x1-x0+1; A=np.vstack([np.hstack(R[i*w:(i+1)*w]) for i in range(y1-y0+1)]); return A,((X-x0)*256,(Y-y0)*256,m)
for n,z,h in (('near',15,7000),('far',11,90000)):
    A,p=patch(z,h); np.savez(f'{S}/dl/monument/{n}.npz',h=A,p=np.array(p)); print(n,A.shape,p,A.min(),A.max(),'here',A[int(p[1]),int(p[0])])
    if n=='near':
        import cv2; gy,gx=np.gradient(A); cv2.imwrite(S+'/found/v2.jpg',cv2.resize(np.clip(128+(gx-gy)*22,0,255),(1400,1400*A.shape[0]//A.shape[1]),interpolation=cv2.INTER_AREA)); s=1400/A.shape[1]; print('site in pic',p[0]*s,p[1]*s,'m per px',p[2]/s)
