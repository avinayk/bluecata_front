import os,sys,zlib,pickle,hashlib,mmap,array,bisect,time
BS=4096
fd=os.open('/dev/vda',os.O_RDONLY)
idx=pickle.load(open('idx.pkl','rb'))
cf=open('cand.bin','rb'); cand=mmap.mmap(cf.fileno(),0,access=mmap.ACCESS_READ)
cnum=array.array('Q'); cnum.frombytes(open('cand.idx','rb').read()); NC=len(cnum)
free=[(int(l.split('-')[0]),int(l.strip().split('-')[-1])) for l in open('free_ranges.txt')]
def rd(p,n=1): return os.pread(fd,BS*n,p*BS)
def log(*a): print(*a,flush=True)
def zstart(data,off):
    b=data[off]; t=(b>>4)&7; p=off+1
    while b&0x80: b=data[p]; p+=1
    if t==6:
        b=data[p]; p+=1
        while b&0x80: b=data[p]; p+=1
    elif t==7: p+=20
    return p
def run(packsum,P0):
    I=idx[packsum]; N=I['N']
    objs=sorted(zip(I['offs'],I['crcs'],I['shas']))
    offs=[o[0] for o in objs]; ends=offs[1:]+[None]
    data=bytearray(); phys=[]; lostobj=[]; lostblk=[]
    def within(k):
        i=bisect.bisect_left(offs,k*BS); r=[]
        while i<N and ends[i] is not None and ends[i]<=(k+1)*BS: r.append(i); i+=1
        return r
    def vblk(k,blk,w):
        for i in w:
            if zlib.crc32(blk[offs[i]-k*BS:ends[i]-k*BS])!=objs[i][1]: return False
        return True
    def searchT1(k,w):
        i0=w[0]; a=offs[i0]-k*BS; b=ends[i0]-k*BS; c0=objs[i0][1]
        for ci in range(NC):
            if zlib.crc32(cand[ci*BS+a:ci*BS+b])==c0 and vblk(k,cand[ci*BS:(ci+1)*BS],w): return cnum[ci]
        # fallback: all free blocks
        for a0,b0 in free:
            pos=a0
            while pos<=b0:
                n=min(2048,b0-pos+1); d=rd(pos,n)
                for t in range(n):
                    if zlib.crc32(d[t*BS+a:t*BS+b])==c0 and vblk(k,d[t*BS:(t+1)*BS],w): return pos+t
                pos+=n
        return None
    def setblk(k,p,blk):
        if k==len(phys): phys.append(p); data.extend(blk)
        else: phys[k]=p; data[k*BS:(k+1)*BS]=blk
    def okobj(i): return zlib.crc32(data[offs[i]:ends[i]])==objs[i][1]
    setblk(0,P0,rd(P0))
    lv=-1; vi=0; t0=time.time(); k=0; lastoff=offs[-1]; nb=0
    while True:
        if k>0:
            g=phys[-1]+1; setblk(k,g,rd(g))
        w=within(k)
        if w or k*BS>lastoff-BS:
            pend_hi=bisect.bisect_right(ends[:N-1],(k+1)*BS)  # objects with end<= (k+1)*BS
            def pend_ok(): return all(okobj(i) for i in range(vi,pend_hi))
            if w and not vblk(k,data[k*BS:(k+1)*BS],w):
                c=searchT1(k,w); nb+=1
                log(' break: block',k,'->',c,'(lv',lv,')')
                if c is None:
                    lostblk.append(k); k+=1
                    if k*BS>lastoff: break
                    continue
                setblk(k,c,rd(c))
                done=pend_ok(); j=k
                while not done and j-1>lv and c-(k-(j-1))>=0:
                    j-=1; setblk(j,c-(k-j),rd(c-(k-j))); done=pend_ok()
                if done: log('   extent starts at block',j)
                else:
                    bad=[i for i in range(vi,pend_hi) if not okobj(i)]
                    log('   UNRESOLVED objects',len(bad)); lostobj+=bad
                lv=k; vi=pend_hi
            elif w:
                if pend_ok(): lv=k; vi=pend_hi
                else:
                    bad=[i for i in range(vi,pend_hi) if not okobj(i)]
                    log(' anomaly at block',k,'bad pending',len(bad),'(lv',lv,')'); lostobj+=bad; lv=k; vi=pend_hi
        if (k+1)*BS>lastoff: break
        k+=1
    # last object
    end=None
    for attempt in range(4096):
        zs=zstart(data,offs[-1]); d=zlib.decompressobj()
        try: d.decompress(bytes(data[zs:]))
        except zlib.error: log(' last object inflate error'); break
        if d.eof: end=len(data)-len(d.unused_data); break
        g=phys[-1]+1; setblk(len(phys),g,rd(g))
    if end is None:
        open(f'pack-{packsum}.partial','wb').write(bytes(data)); pickle.dump((phys,lostobj,lostblk),open(f'phys-{packsum}.pkl','wb')); log('PARTIAL (last object)',packsum); return
    while len(data)<end+20: g=phys[-1]+1; setblk(len(phys),g,rd(g))
    pack=bytes(data[:end+20]); trailer=pack[-20:].hex()
    good=hashlib.sha1(pack[:-20]).hexdigest()==packsum
    log(packsum,'N',N,'size',len(pack),'blocks',len(phys),'breaks',nb,'lostobj',len(lostobj),'lostblk',lostblk,'trailer_ok',trailer==packsum,'SHA_OK',good,int(time.time()-t0),'s')
    open(f'pack-{packsum}.pack' if good else f'pack-{packsum}.partial','wb').write(pack)
    pickle.dump((phys,lostobj,lostblk),open(f'phys-{packsum}.pkl','wb'))
for ps,p0 in [a.split(':') for a in sys.argv[1:]]:
    log('== pack',ps,'P0',p0)
    try: run(ps,int(p0)//BS)
    except Exception:
        import traceback; traceback.print_exc()
