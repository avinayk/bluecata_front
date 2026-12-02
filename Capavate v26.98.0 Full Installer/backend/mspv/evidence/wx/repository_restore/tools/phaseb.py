import os,sys,zlib,pickle,hashlib,mmap,array,bisect,time
BS=4096
fd=os.open('/dev/vda',os.O_RDONLY)
idx=pickle.load(open('idx.pkl','rb'))
cf=open('cand.bin','rb'); cand=mmap.mmap(cf.fileno(),0,access=mmap.ACCESS_READ)
cnum=array.array('Q'); cnum.frombytes(open('cand.idx','rb').read()); NC=len(cnum)
def rd(p,n=1): return os.pread(fd,BS*n,p*BS)
def log(*a): print(*a,flush=True)
def run(packsum):
    I=idx[packsum]; N=I['N']
    objs=sorted(zip(I['offs'],I['crcs'],I['shas'])); offs=[o[0] for o in objs]
    data=bytearray(open(f'pack-{packsum}.partial','rb').read()); size=len(data)
    ends=offs[1:]+[size-20]
    phys,_,_=pickle.load(open(f'phys-{packsum}.pkl','rb'))
    nblk=(size+BS-1)//BS; phys=phys[:nblk]
    trusted=[False]*nblk
    ver=[False]*N
    def span(i): return offs[i]//BS,(ends[i]-1)//BS
    def mark(i):
        ver[i]=True; a,b=span(i)
        for k in range(a,b+1): trusted[k]=True
    for i in range(N):
        if zlib.crc32(data[offs[i]:ends[i]])==objs[i][1]: mark(i)
    # trailer block(s)
    for k in range((size-20)//BS,nblk): trusted[k]=True
    log(packsum,'objects',N,'unverified',ver.count(False),'untrusted blocks',trusted.count(False))
    def setb(k,p):
        phys[k]=p; blk=rd(p); data[k*BS:(k+1)*BS]=blk[:max(0,min(BS,len(data)-k*BS))]
    def tryfill(i,assign):
        a,b=span(i); old=[(k,phys[k],bytes(data[k*BS:(k+1)*BS])) for k in assign]
        for k,p in assign.items(): setb(k,p)
        if zlib.crc32(data[offs[i]:ends[i]])==objs[i][1]: mark(i); return True
        for k,p,d in old: phys[k]=p; data[k*BS:k*BS+len(d)]=d
        return False
    def search(i,k0,b):
        # blocks k0..b from candidate contiguous; bytes before k0*BS in data assumed right
        s=max(offs[i],k0*BS); pc=zlib.crc32(data[offs[i]:s]) if s>offs[i] else 0
        e=ends[i]; first_end=min(e,(k0+1)*BS); a0=s-k0*BS; b0=first_end-k0*BS; more=b-k0; tgt=objs[i][1]
        for ci in range(NC):
            c=zlib.crc32(cand[ci*BS+a0:ci*BS+b0],pc)
            if more:
                rest=rd(cnum[ci]+1,more)[:e-(k0+1)*BS]
                c=zlib.crc32(rest,c)
            if c==tgt: return cnum[ci]
        return None
    progress=True; rnd=0
    while progress:
        progress=False; rnd+=1
        for i in range(N):
            if ver[i]: continue
            a,b=span(i); ok=False
            if trusted[a] and not ok: ok=tryfill(i,{k:phys[a]+(k-a) for k in range(a+1,b+1) if not trusted[k]})
            if trusted[b] and not ok and phys[b]-(b-a)>=0: ok=tryfill(i,{k:phys[b]-(b-k) for k in range(a,b) if not trusted[k]})
            if trusted[a] and trusted[b] and not ok and b-a<=4000:
                for j in range(a+1,b+1):
                    asg={}
                    for k in range(a+1,b):
                        if trusted[k]: continue
                        asg[k]=phys[a]+(k-a) if k<j else phys[b]-(b-k)
                    if tryfill(i,asg): ok=True;break
            if ok: progress=True
        if progress: continue
        # candidate searches (expensive): one success then loop again
        for i in range(N):
            if ver[i]: continue
            a,b=span(i)
            if b-a>24: continue
            if trusted[a]:
                # prefix from a forward to j-1, candidate from j
                for j in range(a+1,b+1):
                    old=[(k,phys[k],bytes(data[k*BS:(k+1)*BS])) for k in range(a+1,j)]
                    for k in range(a+1,j): setb(k,phys[a]+(k-a))
                    c=search(i,j,b)
                    if c is not None and tryfill(i,{k:c+(k-j) for k in range(j,b+1)}):
                        log('  obj',i,'blocks',a,b,'break at',j,'->',c); progress=True; break
                    for k,p,d in old: phys[k]=p; data[k*BS:k*BS+len(d)]=d
            elif not trusted[b] or b==a:
                c=search(i,a,b)
                if c is not None and tryfill(i,{k:c+(k-a) for k in range(a,b+1)}):
                    log('  obj',i,'blocks',a,b,'island at',c); progress=True
            if progress: break
        if not progress:
            for i in range(N):
                if ver[i]: continue
                a,b=span(i)
                if b-a>8 or not trusted[b] or trusted[a]: continue
                # candidate for a..j-1, back from b for j..b
                for j in range(a+1,b+1):
                    for k in range(j,b): setb(k,phys[b]-(b-k))
                    tailcrc=None
                    e=j*BS; a0=offs[i]-a*BS; tgt=objs[i][1]; tail=bytes(data[e:ends[i]])
                    for ci in range(NC):
                        c=zlib.crc32(cand[ci*BS+a0:(ci+1)*BS])
                        if j-a>1: c=zlib.crc32(rd(cnum[ci]+1,j-a-1),c)
                        if zlib.crc32(tail,c)==tgt:
                            if tryfill(i,{k:cnum[ci]+(k-a) for k in range(a,j)}): log('  obj',i,'head island',cnum[ci],'join at',j); progress=True
                            break
                    if progress: break
                if progress: break
    unv=[i for i in range(N) if not ver[i]]
    log(packsum,'rounds',rnd,'still unverified',len(unv),[(i,)+span(i) for i in unv][:20])
    good=hashlib.sha1(bytes(data[:-20])).hexdigest()==packsum
    log('SHA_OK',good)
    open(f'pack-{packsum}.pack' if good else f'pack-{packsum}.partial2','wb').write(bytes(data))
    pickle.dump((phys,unv,trusted),open(f'physB-{packsum}.pkl','wb'))
for ps in sys.argv[1:]:
    try: run(ps)
    except Exception:
        import traceback; traceback.print_exc()
