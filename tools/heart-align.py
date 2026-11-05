# W26c 機械聖心：對準原圖輪廓。用法：python3 tools/heart-align.py <工作目錄（含 out/prop-heart.js）> <去背原圖.png>
import re,base64,sys,numpy as np
from PIL import Image
H=sys.argv[1]
src=open(H+'/out/prop-heart.js').read()
g=lambda k:base64.b64decode(re.search(k+r": '([^']+)'",src).group(1))
size=eval(re.search(r"size: (\[[^\]]+\])",src).group(1)); mx=max(size)
P=np.frombuffer(g('pos'),np.int16).reshape(-1,3)/32767*.5*mx
N=np.frombuffer(g('nrm'),np.int8).reshape(-1,3)/127
U=np.frombuffer(g('uv'),np.uint16).reshape(-1,2)/65535
I=np.frombuffer(g('idx'),np.uint16).reshape(-1,3)
np.savez(H+'/mesh.npz',P=P,N=N,U=U,I=I)
im=Image.open(sys.argv[2]).convert('RGBA'); print('img',im.size)
A=np.array(im)[...,3]>128; ys,xs=np.where(A); print('bbox',xs.min(),xs.max(),ys.min(),ys.max(), 'aspect',(xs.max()-xs.min())/(ys.max()-ys.min()))
x0,x1,y0,y1=xs.min(),xs.max(),ys.min(),ys.max(); crop=A[y0:y1+1,x0:x1+1]; T=256; h=T; w=int(T*crop.shape[1]/crop.shape[0])
tm=np.array(Image.fromarray(crop.astype(np.uint8)*255).resize((w,h)))>128
pad=30; TM=np.zeros((h+2*pad,w+2*pad),bool); TM[pad:pad+h,pad:pad+w]=tm
from PIL import ImageDraw
def sil(yaw,pitch,roll,scale=1,dx=0,dy=0):
    # 轉到畫面：x'=-z, y'=y, z'=x 之後再 yaw/pitch/roll
    Q=np.stack([-P[:,2],P[:,1],P[:,0]],1)
    c,s=np.cos(yaw),np.sin(yaw); Q=np.stack([c*Q[:,0]+s*Q[:,2],Q[:,1],-s*Q[:,0]+c*Q[:,2]],1)
    c,s=np.cos(pitch),np.sin(pitch); Q=np.stack([Q[:,0],c*Q[:,1]-s*Q[:,2],s*Q[:,1]+c*Q[:,2]],1)
    c,s=np.cos(roll),np.sin(roll); Q=np.stack([c*Q[:,0]-s*Q[:,1],s*Q[:,0]+c*Q[:,1],Q[:,2]],1)
    # 依高度正規化到模板
    k=h/(Q[:,1].max()-Q[:,1].min())*scale
    X=(Q[:,0]-(Q[:,0].max()+Q[:,0].min())/2)*k+TM.shape[1]/2+dx; Y=TM.shape[0]/2-(Q[:,1]-(Q[:,1].max()+Q[:,1].min())/2)*k+dy
    img=Image.new('L',(TM.shape[1],TM.shape[0]),0); d=ImageDraw.Draw(img)
    for t in I[::1]:
        d.polygon([(X[t[0]],Y[t[0]]),(X[t[1]],Y[t[1]]),(X[t[2]],Y[t[2]])],fill=255)
    return np.array(img)>0
def iou(a,b): return (a&b).sum()/(a|b).sum()
best=(0,)
for yaw in np.radians(np.arange(-40,41,5)):
  for pitch in np.radians([-15,-7,0,7,15]):
    for roll in np.radians([-10,0,10]):
      v=iou(sil(yaw,pitch,roll),TM)
      if v>best[0]: best=(v,yaw,pitch,roll)
print('coarse',best[0],np.degrees(best[1:]))
_,y0_,p0_,r0_=best
for yaw in y0_+np.radians([-4,-2,0,2,4]):
  for pitch in p0_+np.radians([-4,-2,0,2,4]):
    for roll in r0_+np.radians([-4,-2,0,2,4]):
      for sc in (.96,1,1.04):
        v=iou(sil(yaw,pitch,roll,sc),TM)
        if v>best[0]: best=(v,yaw,pitch,roll,sc)
print('fine',best[0],np.degrees(best[1:4]),best[4:])
b=best; m=sil(b[1],b[2],b[3],b[4] if len(b)>4 else 1)
out=np.zeros(TM.shape+(3,),np.uint8); out[...,0]=TM*255; out[...,1]=m*255; Image.fromarray(out).save(H+'/align.png')
np.save(H+'/align.npy',np.array([b[1],b[2],b[3],b[4] if len(b)>4 else 1]))
