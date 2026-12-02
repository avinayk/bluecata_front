import os,sys,zlib,pickle,hashlib,mmap,array,bisect,time
BS=4096
fd=os.open('/dev/vda',os.O_RDONLY)
idx=pickle.load(open('idx.pkl','rb'))
cf=open('cand.bin','rb'); cand=mmap.mmap(cf.fileno(),0,access=mmap.ACCESS_READ)
cnum=array.array('Q'); cnum.frombytes(open('cand.idx','rb').read()); NC=len(cnum)
def rd(p,n=1): return os.pread(fd,BS*n,p*BS)
def log(*a): print(*a,flush=True)
def zstart(data,off):
    b=data[off]; t=(b>>4)&7; p=off+1
    while b&0x80: b=data[p]; p+=1
    if t==6:
        b=data[p]; p+=1
        while b&0x80: b=data[p]; p+=1
    elif t==7: p+=20
    return p,t
def run(packsum,P0):
    I=idx[packsum]; N=I['N']
    objs=sorted(zip(I['offs'],I['crcs'],I['shas']))
    offs=[o[0] for o in objs]
    ends=offs[1:]+[None]
    data=bytearray(); phys=[]; lost=[]
    def within(k):
        lo=bisect.bisect_left(offs,k*BS); r=[]
        i=lo
        while i<N and ends[i] is not None and ends[i]<=(k+1)*BS:
            r.append(i); i+=1
        return r
    def vblk(k,blk,w):
        for i in w:
            if zlib.crc32(blk[offs[i]-k*BS:ends[i]-k*BS])!=objs[i][1]: return False
        return True
    def searchT1(k,w):
        i0=w[0]; a=offs[i0]-k*BS; b=ends[i0]-k*BS; c0=objs[i0][1]
        for ci in range(NC):
            if zlib.crc32(cand[ci*BS+a:ci*BS+b])==c0:
                blk=cand[ci*BS:(ci+1)*BS]
                if vblk(k,blk,w): return cnum[ci]
        return None
    def setblk(k,p,blk):
        if k==len(phys): phys.append(p); data.extend(blk)
        else: phys[k]=p; data[k*BS:(k+1)*BS]=blk
    def spancrc(i): return zlib.crc32(bytes(data[offs[i]:ends[i]]))==objs[i][1]
    def inflate_err(i,upto):
        zs,_=zstart(data,offs[i]); d=zlib.decompressobj(); pos=zs
        while pos<upto:
            n=min(BS-(pos%BS),upto-pos)
            try: d.decompress(bytes(data[pos:pos+n]))
            except zlib.error: return pos//BS
            if d.eof: return None
            pos+=n
        return None
    def state_at(i,boundary):
        zs,_=zstart(data,offs[i]); d=zlib.decompressobj()
        d.decompress(bytes(data[zs:boundary])); return d
    def resolve_span(i,e,endknown=True):
        s=offs[i]//BS
        # 1) back-extension of block e's extent
        if endknown:
            save=(bytes(data[(s+1)*BS:(e+1)*BS]),phys[s+1:e+1])
            for j in range(e-1,s,-1):
                p=phys[e]-(e-j)
                if p<0: break
                setblk(j,p,rd(p))
                if spancrc(i): log('  span fixed by back-extension from',j); return True
            data[(s+1)*BS:(e+1)*BS]=save[0]; phys[s+1:e+1]=save[1]
        eb=inflate_err(i,(e+1)*BS)
        jmax=e if eb is None else min(e,eb)
        for j in range(jmax,s,-1):
            if zstart(data,offs[i])[0]>=j*BS: continue
            try: st=state_at(i,j*BS)
            except zlib.error: continue
            surv=[]
            for ci in range(NC):
                d=st.copy()
                try: d.decompress(cand[ci*BS:(ci+1)*BS])
                except zlib.error: continue
                surv.append(ci)
            log('  span obj',i,'break@',j,'survivors',len(surv))
            for ci in surv:
                p=cnum[ci]
                if endknown:
                    blks=rd(p,e-j+1)
                    old=(bytes(data[j*BS:(e+1)*BS]),phys[j:e+1])
                    data[j*BS:(e+1)*BS]=blks; phys[j:e+1]=list(range(p,p+e-j+1))
                    if spancrc(i) and all(vblk(k,data[k*BS:(k+1)*BS],within(k)) for k in range(j,e+1)): return True
                    data[j*BS:(e+1)*BS]=old[0]; phys[j:e+1]=old[1]
                else:
                    # unknown end: accept if inflate continues 8 blocks or reaches eof
                    d=st.copy(); ok=True; q=p
                    for t in range(16):
                        try: d.decompress(rd(q))
                        except zlib.error: ok=False;break
                        if d.eof: break
                        q+=1
                    if ok:
                        del data[j*BS:]; del phys[j:]
                        setblk(j,p,rd(p)); return True
        return False
    setblk(0,P0,rd(P0)); k=1
    lastoff=offs[-1]
    t0=time.time()
    while k*BS<=lastoff:
        g=phys[-1]+1; blk=rd(g); w=within(k)
        if w and not vblk(k,blk,w):
            c=searchT1(k,w)
            log(' break at block',k,'guess',g,'->',c)
            if c is None:
                lost.append(k); blk=b'\0'*BS  # hole
                # keep guess as phys for next tries
            else: g=c; blk=rd(c)
        setblk(k,g,blk)
        # spanning object ending in this block
        lo=bisect.bisect_left(offs,k*BS)-1
        if lo>=0 and offs[lo]<k*BS and ends[lo] is not None and k*BS<ends[lo]<=(k+1)*BS:
            if not spancrc(lo):
                ok=resolve_span(lo,k)
                log(' span crc fail obj',lo,'blocks',offs[lo]//BS,'..',k,'resolved',ok)
                if not ok: lost.append(('span',lo))
        k+=1
    # last object: inflate to find end
    i=N-1
    while True:
        zs,_=zstart(data,offs[i]); d=zlib.decompressobj()
        try:
            d.decompress(bytes(data[zs:]))
        except zlib.error:
            ok=resolve_span(i,len(phys)-1,endknown=False); log(' last obj inflate error; resolved',ok)
            if not ok: lost.append('last'); break
            continue
        if d.eof:
            end=len(data)-len(d.unused_data); break
        g=phys[-1]+1; setblk(len(phys),g,rd(g))
    else: end=None
    if 'last' in lost: log('LOST last'); return None
    while len(data)<end+20:
        g=phys[-1]+1; setblk(len(phys),g,rd(g))
    trailer=bytes(data[end:end+20]).hex()
    pack=bytes(data[:end+20])
    good=hashlib.sha1(pack[:-20]).hexdigest()==packsum and trailer==packsum
    log(packsum,'size',len(pack),'blocks',len(phys),'lost',lost,'trailer_ok',trailer==packsum,'SHA_OK',good,int(time.time()-t0),'s')
    open(f'pack-{packsum}.pack'+('' if good else '.partial'),'wb').write(pack)
    pickle.dump(phys,open(f'phys-{packsum}.pkl','wb'))
    return good
for ps,p0 in [a.split(':') for a in sys.argv[1:]]:
    log('== pack',ps,'P0',p0); 
    try: run(ps,int(p0)//BS)
    except Exception as ex:
        import traceback; traceback.print_exc()
