import os,struct,hashlib,pickle
fd=os.open('/dev/vda',os.O_RDONLY)
res={}
for l in open('special.tsv'):
    if not l.startswith('IDX'): continue
    off=int(l.split('\t')[1]); h=os.pread(fd,8+1024,off)
    fan=struct.unpack('>256I',h[8:])
    N=fan[255]
    if N>2000000 or any(fan[i]>fan[i+1] for i in range(255)): print(off,'bad fanout'); continue
    size=8+1024+N*28+40
    d=os.pread(fd,size+8*64,off)
    ok=None
    # allow up to 64 8-byte entries
    for extra in range(0,65):
        s=size+extra*8
        if hashlib.sha1(d[:s-20]).digest()==d[s-20:s]: ok=s;break
    packsum=d[ok-40:ok-20].hex() if ok else None
    print(off,'N',N,'size',size,'valid',ok is not None,'pack',packsum)
    if ok:
        shas=[d[1032+i*20:1052+i*20].hex() for i in range(N)]
        crcs=struct.unpack(f'>{N}I',d[1032+N*20:1032+N*24])
        offs=struct.unpack(f'>{N}I',d[1032+N*24:1032+N*28])
        res[packsum]=dict(N=N,shas=shas,crcs=crcs,offs=offs,idxoff=off)
pickle.dump(res,open('idx.pkl','wb'))
