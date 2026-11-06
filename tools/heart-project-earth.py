# W28b 地球心臟：同 heart-project.py，把原圖投影到模型 UV；側背面調成黑白印刷色，發光層只抽青色偷接線。用法：python3 tools/heart-project-earth.py <工作目錄> <去背原圖.png>（先跑 heart-align.py）
import sys,base64,io,colorsys,numpy as np
from PIL import Image,ImageFilter
H=sys.argv[1]; D=np.load(H+'/mesh.npz'); P,N,U,I=D['P'],D['N'],D['U'],D['I']
yaw,pitch,roll,sc=np.load(H+'/align.npy')
im=np.array(Image.open(sys.argv[2]).convert('RGBA')).astype(np.float32)/255
A=im[...,3]>.5; ys,xs=np.where(A); bx=(xs.min()+xs.max())/2; by=(ys.min()+ys.max())/2; bh=ys.max()-ys.min()
def tf(V):
    Q=np.stack([-V[:,2],V[:,1],V[:,0]],1)
    c,s=np.cos(yaw),np.sin(yaw); Q=np.stack([c*Q[:,0]+s*Q[:,2],Q[:,1],-s*Q[:,0]+c*Q[:,2]],1)
    c,s=np.cos(pitch),np.sin(pitch); Q=np.stack([Q[:,0],c*Q[:,1]-s*Q[:,2],s*Q[:,1]+c*Q[:,2]],1)
    c,s=np.cos(roll),np.sin(roll); return np.stack([c*Q[:,0]-s*Q[:,1],s*Q[:,0]+c*Q[:,1],Q[:,2]],1)
Q=tf(P); Nq=tf(N)
k=bh/(Q[:,1].max()-Q[:,1].min())*sc; cx=(Q[:,0].max()+Q[:,0].min())/2; cy=(Q[:,1].max()+Q[:,1].min())/2
IX=(Q[:,0]-cx)*k+bx; IY=by-(Q[:,1]-cy)*k; Z=Q[:,2]*k
# 深度緩衝（影像空間）
Hh,Hw=im.shape[:2]; zb=np.full((Hh,Hw),-1e9,np.float32)
def tri_iter(ax,ay,bx_,by_,cx_,cy_,W,Hg):
    x0=max(int(np.floor(min(ax,bx_,cx_))),0);x1=min(int(np.ceil(max(ax,bx_,cx_))),W-1);y0=max(int(np.floor(min(ay,by_,cy_))),0);y1=min(int(np.ceil(max(ay,by_,cy_))),Hg-1)
    if x1<x0 or y1<y0: return None
    X,Y=np.meshgrid(np.arange(x0,x1+1)+.5,np.arange(y0,y1+1)+.5)
    d=(by_-cy_)*(ax-cx_)+(cx_-bx_)*(ay-cy_)
    if abs(d)<1e-9: return None
    a=((by_-cy_)*(X-cx_)+(cx_-bx_)*(Y-cy_))/d; b=((cy_-ay)*(X-cx_)+(ax-cx_)*(Y-cy_))/d; c=1-a-b
    m=(a>=-.01)&(b>=-.01)&(c>=-.01)
    return x0,y0,a,b,c,m
for t in I:
    r=tri_iter(IX[t[0]],IY[t[0]],IX[t[1]],IY[t[1]],IX[t[2]],IY[t[2]],Hw,Hh)
    if r is None: continue
    x0,y0,a,b,c,m=r; z=a*Z[t[0]]+b*Z[t[1]]+c*Z[t[2]]
    sub=zb[y0:y0+m.shape[0],x0:x0+m.shape[1]]; w=m&(z>sub); sub[w]=z[w]
# 底圖
TS=1024
base=np.array(Image.open(H+'/out/heart.jpg').convert('RGB').resize((TS,TS),Image.LANCZOS)).astype(np.float32)/255
# 底圖（側背面）調成原圖的黑白印刷色，只留青線、紅漆與少量鏽色
lum=base.mean(2,keepdims=True); lum=np.clip((lum-.12)/.42,0,1)**1.25
paper=np.array([.86,.82,.74],np.float32); gray=lum*paper
bmx=base.max(2,keepdims=True); bmn=base.min(2,keepdims=True); bsat=(bmx-bmn)/np.maximum(bmx,1e-3)
keep=np.clip((bsat-.42)/.2,0,1)
rs=np.random.RandomState(7); grain=rs.normal(0,.045,(TS,TS,1)).astype(np.float32)
base=np.clip(gray*(1+grain)*(1-keep*.85)+base*1.15*keep*.85,0,1)
# 發光層
R,G,B=im[...,0],im[...,1],im[...,2]; mx=im[...,:3].max(2); mn=im[...,:3].min(2); sat=(mx-mn)/np.maximum(mx,1e-4)
blueish=(B>R*1.15)&(G>R*1.15)   # 青線：青綠通道主導，排除紅漆與鏽
mask=np.clip((sat-.28)/.3,0,1)*np.clip((mx-.35)/.25,0,1)*blueish*A
em=np.repeat(mask[...,None],3,2) # 白色遮罩：發光顏色由模型的 glow 決定，失誤才閃得出紅色
Image.fromarray((np.clip(em,0,1)*255).astype(np.uint8)).save(H+'/out/emit-img.png'); print('veins px',(mask>.5).sum())
alb=base.copy(); emit=np.zeros((TS,TS,3),np.float32); weight=np.zeros((TS,TS),np.float32)
def smooth(e0,e1,x): t=np.clip((x-e0)/(e1-e0),0,1); return t*t*(3-2*t)
for t in I:
    u=U[t,0]*TS; v=U[t,1]*TS
    r=tri_iter(u[0],v[0],u[1],v[1],u[2],v[2],TS,TS)
    if r is None: continue
    x0,y0,a,b,c,m=r
    if not m.any(): continue
    ix=a*IX[t[0]]+b*IX[t[1]]+c*IX[t[2]]; iy=a*IY[t[0]]+b*IY[t[1]]+c*IY[t[2]]; z=a*Z[t[0]]+b*Z[t[1]]+c*Z[t[2]]
    nz=a*Nq[t[0],2]+b*Nq[t[1],2]+c*Nq[t[2],2]
    jx=np.clip(ix.astype(int),0,Hw-1); jy=np.clip(iy.astype(int),0,Hh-1)
    vis=(z>=zb[jy,jx]-7)&A[jy,jx]
    w=smooth(.05,.35,nz)*vis*m
    tgt=(y0,x0)
    sl=(slice(y0,y0+m.shape[0]),slice(x0,x0+m.shape[1]))
    upd=w>weight[sl]
    if upd.any():
        ws=w[...,None]
        alb[sl][upd]=(base[sl]*(1-ws)+im[jy,jx,:3]*ws)[upd]
        emit[sl][upd]=(em[jy,jx]*ws)[upd]
        weight[sl][upd]=w[upd]
print('covered',(weight>.5).mean())
Image.fromarray((np.clip(alb,0,1)*255).astype(np.uint8)).save(H+'/out/alb.jpg',quality=85)
e=Image.fromarray((np.clip(emit,0,1)*255).astype(np.uint8)); e.save(H+'/out/emit.jpg',quality=85)
def d(p): return 'data:image/jpeg;base64,'+base64.b64encode(open(p,'rb').read()).decode()
open(H+'/out/heart-tex.js','w').write("window.__heartAlb='%s';window.__heartEmit='%s';"%(d(H+'/out/alb.jpg'),d(H+'/out/emit.jpg')))
import os; print(os.path.getsize(H+'/out/alb.jpg'),os.path.getsize(H+'/out/emit.jpg'))
