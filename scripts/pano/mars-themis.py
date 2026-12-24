# downloads the bit of the THEMIS daytime infrared mosaic (NASA/JPL-Caltech/Arizona State University, 100 m a pixel) round the Mars rim; run it inside the work folder, then mars-relief.py
import struct,urllib.request,numpy as np,cv2
from concurrent.futures import ThreadPoolExecutor
U='https://asc-pds-services.s3.us-west-2.amazonaws.com/mosaic/Mars_MO_THEMIS-IR-Day_mosaic_global_100m_v12.tif'
def rng(a,n):
    for k in range(5):
        try: return urllib.request.urlopen(urllib.request.Request(U,headers={'Range':f'bytes={a}-{a+n-1}','User-Agent':'Mozilla/5.0'}),timeout=20).read()
        except Exception as e: err=e
    raise err
W,H=213390,106696; ppd=W/360; r0,r1=int((90+11.4)*ppd),int((90+15.3)*ppd); c0,c1=int((360-62.945-2)*ppd),int((360-62.945+2)*ppd); print(r0,r1,c0,c1,flush=True)
off=np.frombuffer(rng(853940+8*r0,8*(r1-r0)),'<u8'); print(off[:3],np.diff(off).min(),np.diff(off).max(),flush=True)
with ThreadPoolExecutor(32) as ex: A=np.stack(list(ex.map(lambda o:np.frombuffer(rng(int(o)+c0,c1-c0),'u1'),off)))
np.save('dl/marsir.npy',A); print(A.shape,A.min(),A.max())
