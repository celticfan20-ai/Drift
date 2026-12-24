import numpy as np, cv2, sys
from scipy.spatial import cKDTree
S=sys.argv[1]
R=cv2.imread(f'{S}/dl/m31r/m31r.tif')[...,::-1].astype(np.float32)/255; H=cv2.imread(f'{S}/dl/m31h/m31h.png')[...,::-1].astype(np.float32)/255
print(R.shape,H.shape)
D=np.pi/180
def proj(ra,dec,ra0,dec0): # tangent plane, arcsec, x east y north
    ra,dec,ra0,dec0=[np.asarray(v)*D for v in (ra,dec,ra0,dec0)]; c=np.sin(dec0)*np.sin(dec)+np.cos(dec0)*np.cos(dec)*np.cos(ra-ra0); return np.cos(dec)*np.sin(ra-ra0)/c/D*3600,(np.cos(dec0)*np.sin(dec)-np.sin(dec0)*np.cos(dec)*np.cos(ra-ra0))/c/D*3600
# rector px -> sky offsets about M31 core
core=np.array([1845.,2141.]); sr=.849
hx,hy=proj(10.93242,41.38581,10.6847,41.269); sh=140.6*60/10552; a=125*D
def h_of(e,n): # sky offset -> hubble px. north points a clockwise from up; east is 90 ccw of north
    e,n=e-hx,n-hy; up=n*np.cos(a)+e*np.cos(a-np.pi/2)*1; # component along image up
    nx,ny=np.sin(a),-np.cos(a); ex,ey=np.sin(a-np.pi/2),-np.cos(a-np.pi/2); return H.shape[1]/2+(n*nx+e*ex)/sh, H.shape[0]/2+(n*ny+e*ey)/sh
def r_to_h(p): e=-(p[:,0]-core[0])*sr; n=-(p[:,1]-core[1])*sr; return np.stack(h_of(e,n),1)
def stars(im,thr,s):
    g=im.mean(2); d=cv2.GaussianBlur(g,(0,0),s)-cv2.GaussianBlur(g,(0,0),s*4); m=(d==cv2.dilate(d,np.ones((15,15))))&(d>thr); y,x=np.nonzero(m); o=np.argsort(-d[y,x]); return np.stack([x[o],y[o]],1).astype(np.float64)
ps=stars(R,.12,1.6)[:4000]; ph=stars(H,.10,1.6)[:6000]; print(len(ps),len(ph)); t=cKDTree(ph); q=r_to_h(ps); ok=(q[:,0]>0)&(q[:,0]<H.shape[1])&(q[:,1]>0)&(q[:,1]<H.shape[0]); ps,q=ps[ok],q[ok]
# best shift by voting
best=None; k=t.query_ball_point(q[:1200],160); diff=np.concatenate([ph[j]-q[i] for i,j in enumerate(k) if j]); h2,xe,ye=np.histogram2d(diff[:,0],diff[:,1],bins=64,range=[[-160,160]]*2); h2=cv2.GaussianBlur(h2,(0,0),1); i,j=np.unravel_index(h2.argmax(),h2.shape); sft=np.array([xe[i]+2.5,ye[j]+2.5]); print('shift',sft,h2.max(),np.median(h2))
q=q+sft
def basis(p,o): x,y=(p[:,0]-1954)/2000,(p[:,1]-2100)/2000; return np.stack([np.ones_like(x),x,y]+([x*x,x*y,y*y] if o>1 else [])+([x**3,x*x*y,x*y*y,y**3] if o>2 else []),1)
for it,(rad,o) in enumerate([(26,1),(14,1),(8,2),(5,2),(4,3),(3,3)]):
    d,i=t.query(q,distance_upper_bound=rad); g=np.isfinite(d); C,_,_,_=np.linalg.lstsq(basis(ps[g],o),ph[i[g]],rcond=None); q=basis(ps,o)@C; print(it,g.sum(),np.median(d[g]))
np.savez(f'{S}/found/m31fit.npz',C=C,ps=ps[g],ph=ph[i[g]])
