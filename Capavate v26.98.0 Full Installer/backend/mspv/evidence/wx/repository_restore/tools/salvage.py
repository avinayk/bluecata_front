import os,sys,zlib,pickle,hashlib
idx=pickle.load(open('idx.pkl','rb'))
sys.setrecursionlimit(10000)
TY={1:'commit',2:'tree',3:'blob',4:'tag'}
def delta_apply(base,delta):
    p=0
    def varint():
        nonlocal p; r=0;s=0
        while True:
            b=delta[p]; p+=1; r|=(b&0x7f)<<s; s+=7
            if not b&0x80: return r
    bs=varint(); rs=varint(); out=bytearray()
    assert bs==len(base)
    while p<len(delta):
        c=delta[p]; p+=1
        if c&0x80:
            o=0;n=0
            for i in range(4):
                if c&(1<<i): o|=delta[p]<<(8*i); p+=1
            for i in range(3):
                if c&(16<<i): n|=delta[p]<<(8*i); p+=1
            if n==0: n=0x10000
            out+=base[o:o+n]
        elif c: out+=delta[p:p+c]; p+=c
        else: raise ValueError
    assert len(out)==rs
    return bytes(out)
def run(packsum,fn):
    I=idx[packsum]; data=open(fn,'rb').read()
    byoff={o:(s) for o,s in zip(I['offs'],I['shas'])}; bysha={s:o for o,s in zip(I['offs'],I['shas'])}
    memo={}
    def get(off):
        if off in memo: return memo[off]
        b=data[off]; t=(b>>4)&7; size=b&15; sh=4; p=off+1
        while b&0x80: b=data[p]; p+=1; size|=(b&0x7f)<<sh; sh+=7
        if t==6:
            b=data[p]; p+=1; o=b&0x7f
            while b&0x80: b=data[p]; p+=1; o=((o+1)<<7)|(b&0x7f)
            bt,bd=get(off-o); d=zlib.decompress(data[p:p+size+ (size>>3)+4096] if False else data[p:]) if False else zlib.decompressobj().decompress(data[p:p+max(64,size*2+4096)])
            r=(bt,delta_apply(bd,d))
        elif t==7:
            bsha=data[p:p+20].hex(); p+=20
            if bsha not in bysha: raise KeyError('ext base '+bsha)
            bt,bd=get(bysha[bsha]); d=zlib.decompressobj().decompress(data[p:p+max(64,size*2+4096)])
            r=(bt,delta_apply(bd,d))
        else:
            dz=zlib.decompressobj(); d=dz.decompress(data[p:p+size+ (size>>2)+ 8192])
            if len(d)!=size: d+=dz.decompress(data[p+size+(size>>2)+8192:p+size*2+65536])
            assert len(d)==size
            r=(TY[t],d)
        if len(memo)<200000 and len(r[1])<2_000_000: memo[off]=r
        return r
    ok=0;bad=[]
    for off,sha in sorted(byoff.items()):
        try:
            t,d=get(off)
            full=t.encode()+b' '+str(len(d)).encode()+b'\0'+d
            if hashlib.sha1(full).hexdigest()!=sha: raise ValueError('sha mismatch')
            dn=f'repo.git/objects/{sha[:2]}'; fnn=f'{dn}/{sha[2:]}'
            if not os.path.exists(fnn):
                os.makedirs(dn,exist_ok=True); open(fnn,'wb').write(zlib.compress(full,1))
            ok+=1
        except Exception as e:
            bad.append((sha,off,repr(e)[:60]))
    print(packsum,'salvaged',ok,'bad',len(bad),flush=True)
    open(f'bad-{packsum}.tsv','w').write(''.join(f"{s}\t{o}\t{e}\n" for s,o,e in bad))
run(sys.argv[1],sys.argv[2])
