import sys, numpy as np, cv2
from scipy.spatial import cKDTree
S=sys.argv[1]
E=cv2.imread(f'{S}/dl/m31w/w1280.jpg')[...,::-1].astype(np.float32)/255; R=cv2.imread(f'{S}/dl/m31r/m31r.tif')[...,::-1].astype(np.float32)/255
z=np.load(f'{S}/found/m31fit.npz'); ps,ph=z['ps'],z['ph']
def cen(im,x,y,r): a=cv2.GaussianBlur(im.mean(2),(0,0),r/4)[int(y-r):int(y+r),int(x-r):int(x+r)]; j,i=np.unravel_index(a.argmax(),a.shape); return [i+int(x-r),j+int(y-r)]
e3=np.array([cen(E,652,432,14),cen(E,610,323,14),cen(E,571,587,14)],float); r3=np.array([cen(R,1845,2141,60),cen(R,1876,3852,60),cen(R,3726,382,60)],float); print(e3,r3)
def stars(im,thr,s):
    g=im.mean(2); d=cv2.GaussianBlur(g,(0,0),s)-cv2.GaussianBlur(g,(0,0),s*4); m=(d==cv2.dilate(d,np.ones((5,5))))&(d>thr); y,x=np.nonzero(m); o=np.argsort(-d[y,x]); y,x=y[o],x[o]
    ok=(x>1)&(y>1)&(x<im.shape[1]-2)&(y<im.shape[0]-2); y,x=y[ok],x[ok]; c=d[y,x]; dx=.5*(d[y,x+1]-d[y,x-1])/np.maximum(2*c-d[y,x+1]-d[y,x-1],1e-4); dy=.5*(d[y+1,x]-d[y-1,x])/np.maximum(2*c-d[y+1,x]-d[y-1,x],1e-4); return np.stack([x+np.clip(dx,-.6,.6),y+np.clip(dy,-.6,.6)],1),c
se,ce=stars(E,.05,.8); sr,cr=stars(cv2.GaussianBlur(R,(0,0),3),.05,3); sr=sr[:350]; t=cKDTree(se[:4000])
sc=600.; A=np.linalg.lstsq(np.c_[np.ones(3),r3/sc],e3,rcond=None)[0]; q=np.c_[np.ones(len(sr)),sr/sc]@A
def ba(p,o): x,y=((p-[1954,2100])/2000).T; return np.stack([np.ones_like(x),x,y]+([x*x,x*y,y*y] if o>1 else []),1)
for rad,o in [(7,1),(4,1),(2.5,2),(1.5,2),(1.2,2)]: d,i=t.query(q,distance_upper_bound=rad); g=np.isfinite(d); C=np.linalg.lstsq(ba(sr[g],o),se[i[g]],rcond=None)[0]; q=ba(sr,o)@C; print(rad,g.sum(),np.median(d[g]))
g=np.isfinite(d); pe,pr=se[i[g]],sr[g]
# canvas <-> evans, through rector's fit with hubble (affine is enough at this scale)
nx=lambda p:np.stack([np.ones(len(p)),(p[:,0]-5276)/5000,(p[:,1]-1234)/5000],1); r2h=np.linalg.lstsq(np.c_[np.ones(len(ps)),ps/2000],ph,rcond=None)[0]; hq=np.c_[np.ones(len(pr)),pr/2000]@r2h; W,Hh=6144,3712; K=10552/6030.; cv=np.stack([(hq[:,0]-5276)/K+W/2,(hq[:,1]-1300)/K+Hh/2],1)
c2e=np.linalg.lstsq(np.c_[np.ones(len(cv)),cv/3000],pe,rcond=None)[0]; e2c=np.linalg.lstsq(np.c_[np.ones(len(cv)),pe/600],cv,rcond=None)[0]; print('canvas error px',np.median(np.hypot(*(np.c_[np.ones(len(cv)),pe/600]@e2c-cv).T)))
np.savez(f'{S}/found/m31g.npz',c2e=c2e,e2c=e2c,se=se,ce=ce)
