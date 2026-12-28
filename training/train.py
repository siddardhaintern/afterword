import json,sys,time,math,random,numpy as np,torch,torch.nn as nn,torch.nn.functional as F
name,BK,DM,HID,EP=sys.argv[1],int(sys.argv[2]),int(sys.argv[3]),int(sys.argv[4]),int(sys.argv[5]); torch.set_num_threads(5); torch.manual_seed(int(sys.argv[6]) if len(sys.argv)>6 else 1); random.seed(1)
cache={}
def feats(w):
    if w in cache: return cache[w]
    s="<"+w+">"; g=["="+w]+[s[i:i+n] for n in (2,3,4) for i in range(len(s)-n+1)]
    out=[]
    for x in g[:24]:
        h=2166136261
        for c in x: h=((h^ord(c))*16777619)&0xffffffff
        out.append(1+h%(BK-1))
    cache[w]=out; return out
class Net(nn.Module):
    def __init__(s):
        super().__init__(); s.e=nn.Embedding(BK,DM,padding_idx=0); nn.init.normal_(s.e.weight,0,.3); s.e.weight.data[0]=0
        s.c=nn.ModuleList([nn.Conv1d(DM if i==0 else HID,HID,3,padding=d,dilation=d) for i,d in enumerate((1,1,2,4,8))]); s.t=nn.Linear(HID,13); s.n=nn.Linear(HID,3); s.d=nn.Dropout(.15)
    def forward(s,x,m):
        k=(x>0).float().sum(-1,keepdim=True).clamp(min=1); h=(s.e(x).sum(-2)/k)*m[...,None]; h=s.d(h).transpose(1,2)
        for i,c in enumerate(s.c): y=F.relu(c(h))*m[:,None]; h=y if i==0 else h+y; 
        h=s.d(h.transpose(1,2)); return s.t(h),s.n(h)
def pack(D):
    T=max(len(d[0]) for d in D); x=np.zeros((len(D),T,24),np.int64); y=np.full((len(D),T),-1); n=np.full((len(D),T),-1); m=np.zeros((len(D),T),np.float32)
    for i,(t,a,b) in enumerate(D):
        for j,w in enumerate(t): f=feats(w); x[i,j,:len(f)]=f
        y[i,:len(t)]=a; n[i,:len(t)]=b; m[i,:len(t)]=1
    return [torch.from_numpy(z) for z in (x,y,n,m)]
def spans(y):
    o=[];s=None
    for i,v in enumerate(list(y)+[0]):
        if s and (v==0 or v%2==1 or (v+1)//2!=s[1]): o.append((s[0],i,s[1])); s=None
        if v and not s: s=(i,(v+1)//2)
    return o
def evaluate(net,D):
    net.eval(); tp=fp=fn=nk=nt=fa=0
    with torch.no_grad():
        for i in range(0,len(D),256):
            B=D[i:i+256]; x,y,n,m=pack(B); a,b=net(x,m); a=a.argmax(-1).numpy(); b=b.numpy()
            for j,d in enumerate(B):
                g=set(spans(d[1])); p=set(spans(a[j,:len(d[0])])); tp+=len(g&p); fp+=len(p-g); fn+=len(g-p); fa+=bool(p)
                for s in g&p:
                    if s[2]<=2: nt+=1; nk+=b[j,s[0]:s[1]].mean(0).argmax()==d[2][s[0]]
    net.train(); P=tp/max(1,tp+fp); Rr=tp/max(1,tp+fn); return dict(p=round(P,4),r=round(Rr,4),nom=round(float(nk)/max(1,nt),4),false_alarm=round(fa/len(D),4))
S=json.load(open("set.json",encoding="utf8")); D=S["train"]; val=D[:2000]; D=D[2000:]
net=Net(); opt=torch.optim.AdamW(net.parameters(),3e-3,weight_decay=.01); bs=192; total=EP*(len(D)//bs+1); it=0; t0=time.time()
for ep in range(EP):
    random.shuffle(D); C=[]
    for i in range(0,len(D),bs*20): C+=sorted(D[i:i+bs*20],key=lambda d:len(d[0]))
    Bs=[C[i:i+bs] for i in range(0,len(C),bs)]; random.shuffle(Bs)
    for B in Bs:
        for g in opt.param_groups: g["lr"]=3e-3*min(1,(it+1)/200)*(.02+.98*.5*(1+math.cos(math.pi*it/total)))
        x,y,n,m=pack(B); x=x*(torch.rand(x.shape)>.08); a,b=net(x,m); loss=F.cross_entropy(a.flatten(0,1),y.flatten(),ignore_index=-1)+.6*F.cross_entropy(b.flatten(0,1),n.flatten(),ignore_index=-1)
        opt.zero_grad(); loss.backward(); nn.utils.clip_grad_norm_(net.parameters(),1.); opt.step(); it+=1
    print(name,ep,round(loss.item(),4),"val",evaluate(net,val),"unseen",evaluate(net,S["held"][:1500]),"real",evaluate(net,S["real"])["false_alarm"],round(time.time()-t0),"s",flush=True); torch.save(net.state_dict(),name+".pt")
# int8 export: header json line, then raw bytes
W=[];hdr=dict(buckets=BK,dim=DM,hidden=HID,dil=[1,1,2,4,8],t=[]);raw=b""
for k,v in net.state_dict().items():
    v=v.numpy()
    if v.ndim==1: hdr["t"].append([k,list(v.shape),0]); raw+=v.astype("<f4").tobytes()
    else: s=float(np.abs(v).max()/127); hdr["t"].append([k,list(v.shape),s]); q=np.round(v/s).astype(np.int8).tobytes(); raw+=q+b"\0"*(-len(q)%4)
h=json.dumps(hdr).encode(); h+=b" "*(-(len(h)+4)%4); open(name+".bin","wb").write(len(h).to_bytes(4,"little")+h+raw); print("done",len(raw))
