import numpy as np, json, sys
SR=22050; HOP=256; N=1024
def flux(x, lo=None, hi=None):
    w=np.hanning(N); nf=(len(x)-N)//HOP
    fr=np.lib.stride_tricks.as_strided(x,(nf,N),(x.strides[0]*HOP,x.strides[0]))*w
    m=np.abs(np.fft.rfft(fr,axis=1)); f=np.fft.rfftfreq(N,1/SR)
    sel=np.ones_like(f,bool)
    if lo is not None: sel&=f>=lo
    if hi is not None: sel&=f<hi
    m=np.log1p(10*m[:,sel]); d=np.maximum(0,np.diff(m,axis=0)).sum(1)
    d=d-np.convolve(d,np.ones(16)/16,'same'); d=np.maximum(d,0)
    return d/(d.std()+1e-9)
def at(env,t):  # max within ±35ms
    i=t*SR/HOP; r=int(0.035*SR/HOP)
    out=[]
    for c in np.atleast_1d(i):
        c=int(round(c)); a=max(0,c-r); b=min(len(env),c+r+1)
        out.append(env[a:b].max() if b>a else 0)
    return np.array(out)
def gridscore(env,bpm,off,steps):
    st=60/bpm/4; t=off+np.arange(steps)*st
    t=t[t<len(env)*HOP/SR-0.1]; v=at(env,t); s=np.arange(len(v))%4
    return v[s==0].mean()/ (v[s!=0].mean()+1e-9), v
for id in sys.argv[1:]:
    c=json.load(open(f'{id}.json')); x=np.fromfile(f'{id}.raw',np.int16).astype(np.float32)/32768
    full=flux(x); low=flux(x,None,200); hi=flux(x,2000,None)
    bpm,off=c['bpm'],c['offset']
    g0,v=gridscore(full,bpm,off,c['totalSteps'])
    # search best offset within one beat, and bpm ±3%
    best=(0,0,0)
    for b in np.arange(bpm*0.97,bpm*1.03,0.25):
        for o in np.arange(0,60/b,0.005):
            g,_=gridscore(full,b,o,min(c['totalSteps'],600))
            if g>best[0]: best=(g,b,o)
    st=60/bpm/4; steps=np.arange(c['totalSteps']); allv=at(full,off+steps*st)
    thr=np.percentile(allv,60)
    res={}
    for tr in 'ASDF':
        ds=np.array([s for t,s in c['deals'] if t==tr])
        if len(ds)==0: continue
        env={'A':low}.get(tr,full)
        dv=at(env,off+ds*st); base=at(env,off+steps*st)
        res[tr]=(len(ds), round(dv.mean()/base.mean(),2), round(float((dv>np.percentile(base,60)).mean())*100))
    print(f"{id:8s} bpm {bpm} off {off:.3f} | 拍點強度比 {g0:.2f} | 最佳 bpm {best[1]:.2f} off {best[2]:.3f} 比 {best[0]:.2f} | 各軌(張數, 落點強度/平均, 落在強起音%) {res}")
