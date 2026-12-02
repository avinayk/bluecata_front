import os,sys,zlib,re,hashlib
BS=4096
fd=os.open('/dev/vda',os.O_RDONLY)
def rd(p,n=1): return os.pread(fd,BS*n,p*BS)
free=[(int(l.split('-')[0]),int(l.strip().split('-')[-1])) for l in open('free_ranges.txt')]
hdr=re.compile(rb'^(blob|tree|commit|tag) (\d+)\x00')
def log(*a): print(*a,flush=True)
def search(states):
    # states: list of decompressobj; return list of survivors per state
    res=[[] for _ in states]
    for a,b in free:
        pos=a
        while pos<=b:
            n=min(2048,b-pos+1); d=rd(pos,n)
            for t in range(n):
                blk=d[t*BS:(t+1)*BS]
                if blk[:8]==b'\0\0\0\0\0\0\0\0' and not any(blk[:64]): continue
                for si,st in enumerate(states):
                    x=st.copy()
                    try: o=x.decompress(blk)
                    except zlib.error: continue
                    if len(o)==0 and not x.eof: continue
                    if not good(o): continue
                    res[si].append(pos+t)
            pos+=n
    return res
done=0
KIND='text'
ent=re.compile(rb'\x00[\x00-\xff]{20}(100644|100755|40000|120000) [^\x00/]{1,200}\x00')
def good(o):
    if KIND=='tree':
        return len(ent.findall(o))>=max(1,len(o)//400)
    n=len(o)
    if n==0: return True
    bad=sum(1 for ch in o if ch<9 or (13<ch<32) or ch==127)
    if bad>n//200: return False
    try: o.decode('utf-8',errors='strict')
    except UnicodeDecodeError as e:
        if e.start<n-4 and e.start>4: return False
    return True
for l in open('failed.tsv'):
    off,typ,size=l.split('\t'); p0=int(off)//BS; size=int(size)
    blocks=[p0]  # physical blocks in order
    try: first=zlib.decompressobj().decompress(rd(p0))
    except zlib.error: log('FAILED first block',off); continue
    body=first[first.index(b'\0')+1:]
    if typ=='tree': KIND='tree'
    else:
        KIND='text'
        if not good(body): log('SKIP binary',off,typ,size); continue
    ok=False
    for it in range(12):
        d=zlib.decompressobj(); out=0; err=None
        for k,pb in enumerate(blocks):
            try: o=d.decompress(rd(pb)); out+=len(o)
            except zlib.error: err=k; break
            if d.eof: break
        while err is None and not d.eof:
            pb=blocks[-1]+1; blocks.append(pb)
            try: o=d.decompress(rd(pb)); out+=len(o)
            except zlib.error: err=len(blocks)-1
        if d.eof and err is None:
            ok=True; break
        # break at j in {err, err-1}
        cands=[j for j in range(err,max(0,err-6),-1) if j>=1]
        states=[]
        for j in cands:
            s=zlib.decompressobj()
            try:
                for pb in blocks[:j]: s.decompress(rd(pb))
                states.append((j,s))
            except zlib.error: pass
        res=search([s for j,s in states])
        pick=None
        for (j,s),sv in zip(states,res):
            # rank survivors by how far they continue
            best=None
            pre=b''.join(rd(pb) for pb in blocks[:j]); need=(size*2)//BS+8
            for c in sv[:3000]:
                x=zlib.decompressobj(); run=0
                try:
                    o=x.decompress(pre+rd(c,min(need,64)))
                    if not x.eof and need>64: o+=x.decompress(rd(c+64,need-64))
                    if x.eof and hdr.match(o[:40]) and len(o)-o.index(b'\0')-1==size: run=1000
                except zlib.error: pass
                if run and (best is None or run>best[0]): best=(run,c); break
            log('  ',off,typ,size,'iter',it,'break',j,'survivors',len(sv),'best',best)
            if best and (pick is None or best[0]>pick[0]): pick=(best[0],j,best[1])
        if not pick or pick[0]<1000: break
        blocks=blocks[:pick[1]]+[pick[2]]
    if ok:
        comp=b''.join(rd(pb) for pb in blocks); dd=zlib.decompressobj(); data=dd.decompress(comp)
        m=hdr.match(data[:40])
        if m and len(data)-m.end()==size:
            sha=hashlib.sha1(data).hexdigest(); dn=f'repo.git/objects/{sha[:2]}'; os.makedirs(dn,exist_ok=True)
            open(f'{dn}/{sha[2:]}','wb').write(comp[:len(comp)-len(dd.unused_data)]); done+=1
            log('RECOVERED',sha,typ,size,'fragments blocks',len(blocks))
        else: log('size mismatch',off,typ,size)
    else: log('FAILED',off,typ,size)
log('done',done)
