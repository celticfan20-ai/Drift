# heights finer than the 200 m map, read from the light and shade of the 100 m THEMIS picture (linear shape from shading), scaled so that where both see the same thing they agree
import numpy as np,cv2; from scipy.ndimage import map_coordinates,gaussian_filter as G
S=__import__('sys').argv[1]; RAD=3396190.; LAT,LON=-13.510,-62.945
I=np.load(f'{S}/dl/marsir.npy').astype(np.float32); W=213390; ppd=W/360; r0,c0=int((90+11.4)*ppd),int((360-62.945-2)*ppd); m=2*np.pi*RAD/W; cy,cx=(90-LAT)*ppd-r0,(360+LON)*ppd-c0
half=104000; n=2081; g=np.linspace(-half,half,n); X,Y=np.meshgrid(g,-g); I=map_coordinates(I,[cy-Y/m,cx+X/m/np.cos(np.radians(LAT))],order=1,mode='nearest')
A=np.load(f'{S}/dl/marsrim.npy',mmap_mode='r'); md=2*np.pi*RAD/106694; a0,b0=(90-LAT)/180*53347-26966,(LON+180)/360*106694-29277; w=700; D=map_coordinates(np.asarray(A[int(a0)-w:int(a0)+w,int(b0)-w:int(b0)+w],np.float32),[a0-int(a0)+w-Y/md,b0-int(b0)+w+X/md/np.cos(np.radians(LAT))],order=1,mode='nearest')
L=I-G(I,25); best=None
gy,gx=np.gradient(D,100.); gy=-gy # north up
bp=lambda q:G(q,3)-G(q,12)
for az in range(200,361,10):
    a=np.radians(az); s=-(gx*np.sin(a)+gy*np.cos(a)); p,q=bp(s),bp(L); k=(p*q).sum()/(q*q).sum(); c=(p*q).sum()/np.sqrt((p*p).sum()*(q*q).sum())
    if best is None or c>best[0]: best=(c,az,k)
print('match %.2f sun az %d, slope per grey %.4f'%best); c,az,k=best; a=np.radians(az); kk=min(k/max(c,.35)**1.,.02)
fx=np.fft.fftfreq(n,100.)*2*np.pi; KX,KY=np.meshgrid(fx,-fx); d=-1j*(KX*np.sin(a)+KY*np.cos(a)); K2=KX**2+KY**2
F=np.fft.fft2(np.clip(L,-90,90)*kk); lo=1-np.exp(-K2*(700.)**2/2) # only what is finer than the map really shows
Z=np.real(np.fft.ifft2(F*np.conj(d)/(np.abs(d)**2+.10*K2+1e-12)*lo)); print('relief std',Z.std(),np.percentile(Z,[1,99])); np.save(f'{S}/dl/marsfine.npy',Z.astype(np.float32))
np.save(f'{S}/dl/marstone.npy',np.clip((I-G(I,60))/110,-1,1).astype(np.float32))
