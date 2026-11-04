# 把人聲滲漏從伴奏軌搬回人聲軌：逐頻帶、逐時段回歸 other 對 vocals 的同相成分。other'+vocals' == other+vocals，整首相加不變。
import numpy as np,scipy.signal as sg,subprocess,sys
R=48000;N=4096;H=1024;WIN=0.75;BANDS=64
def load(p):
    return np.frombuffer(subprocess.run(['ffmpeg','-v','error','-i',p,'-ac','2','-ar',str(R),'-f','f32le','-'],capture_output=True).stdout,dtype='<f4').reshape(-1,2).T.copy()
def save(x,p):
    subprocess.run(['ffmpeg','-v','error','-y','-f','f32le','-ar',str(R),'-ac','2','-i','-','-c:a','pcm_f32le',p],input=x.T.astype('<f4').tobytes(),check=True)
def run(o,v,strength=1.0):
    O2=np.zeros_like(o);V2=np.zeros_like(v);betas=[]
    for c in range(2):
        f,t,Oc=sg.stft(o[c],R,nperseg=N,noverlap=N-H);_,_,Vc=sg.stft(v[c],R,nperseg=N,noverlap=N-H)
        edges=np.unique(np.round(np.geomspace(3,N//2,BANDS+1)).astype(int));frames=max(1,int(WIN*R/H))
        G=np.zeros(Oc.shape)
        for lo,hi in zip(edges[:-1],edges[1:]):
            num=(Oc[lo:hi]*np.conj(Vc[lo:hi])).real.sum(0);den=(np.abs(Vc[lo:hi])**2).sum(0)
            k=np.ones(frames)/frames
            g=np.convolve(num,k,'same')/(np.convolve(den,k,'same')+1e-9)
            G[lo:hi]=np.clip(g,0,1.0)
        betas.append(G)
        G=G*strength
        O_=Oc-G*Vc;V_=Vc+G*Vc
        _,a=sg.istft(O_,R,nperseg=N,noverlap=N-H);_,b=sg.istft(V_,R,nperseg=N,noverlap=N-H)
        n=o.shape[1];O2[c]=np.pad(a,(0,max(0,n-len(a))))[:n];V2[c]=np.pad(b,(0,max(0,n-len(b))))[:n]
    return O2,V2,np.mean(betas)
if __name__=='__main__':
    # 用法：python3 tools/stem-debleed.py <分軌前綴> <輸出資料夾>；讀 <前綴>_other.m4a、<前綴>_vocals.m4a，輸出 other.wav、vocals.wav。需要 numpy、scipy、ffmpeg
    src,out=sys.argv[1],sys.argv[2]
    o=load(src+'_other.m4a');v=load(src+'_vocals.m4a');n=min(o.shape[1],v.shape[1])
    O2,V2,b=run(o[:,:n],v[:,:n])
    save(O2,out+'/other.wav');save(V2,out+'/vocals.wav')
    print('平均滲漏係數',round(float(b),3))
