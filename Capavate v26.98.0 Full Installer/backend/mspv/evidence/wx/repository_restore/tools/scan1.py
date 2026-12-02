import os, sys, zlib, re, hashlib, json, time
DEV='/dev/vda'; BS=4096; CH=64*1024*1024
OUT='/dev/shm/rec'
objdir=os.path.join(OUT,'objects'); os.makedirs(objdir,exist_ok=True)
hdr=re.compile(rb'^(blob|tree|commit|tag) (\d+)\x00')
fd=os.open(DEV,os.O_RDONLY)
size=os.lseek(fd,0,os.SEEK_END)
log=open(os.path.join(OUT,'scan1.log'),'a')
found=open(os.path.join(OUT,'found.tsv'),'a')
special=open(os.path.join(OUT,'special.tsv'),'a')
failed=open(os.path.join(OUT,'failed.tsv'),'a')
seen=set(); stats={'ok':0,'fail':0,'dup':0}
def extract(off, typ, n):
    d=zlib.decompressobj(); out=[]; tot=0; pos=off; comp=[]
    cap=n+64
    while True:
        blk=os.pread(fd, 1<<20 if n>(1<<18) else 65536, pos)
        if not blk: return None
        try: o=d.decompress(blk)
        except zlib.error: return None
        tot+=len(o); out.append(o)
        if d.eof:
            used=len(blk)-len(d.unused_data); comp.append(blk[:used]); break
        comp.append(blk); pos+=len(blk)
        if tot>cap+ (1<<20): return None
    data=b''.join(out)
    m=hdr.match(data[:40])
    if not m or len(data)-m.end()!=n: return None
    return hashlib.sha1(data).hexdigest(), b''.join(comp), data
t0=time.time(); pos=0
start=int(sys.argv[1]) if len(sys.argv)>1 else 0
pos=start
while pos<size:
    chunk=os.pread(fd,CH,pos)
    if not chunk: break
    L=len(chunk)
    for i in range(0,L,BS):
        b0=chunk[i]
        if b0==0x78:
            b1=chunk[i+1]
            if ((b0<<8)|b1)%31: continue
            try:
                h=zlib.decompressobj().decompress(chunk[i:i+BS],64)
            except zlib.error: continue
            m=hdr.match(h)
            if not m: continue
            typ=m.group(1).decode(); n=int(m.group(2))
            off=pos+i
            r=extract(off,typ,n)
            if r is None:
                stats['fail']+=1; failed.write(f"{off}\t{typ}\t{n}\n"); continue
            sha,comp,data=r
            if sha in seen: stats['dup']+=1; continue
            seen.add(sha)
            p=os.path.join(objdir,sha[:2]); os.makedirs(p,exist_ok=True)
            with open(os.path.join(p,sha[2:]),'wb') as f: f.write(comp)
            found.write(f"{sha}\t{typ}\t{n}\t{off}\n"); stats['ok']+=1
        elif b0==0x50 and chunk[i:i+8]==b'PACK\x00\x00\x00\x02':
            special.write(f"PACK\t{pos+i}\t{int.from_bytes(chunk[i+8:i+12],'big')}\n")
        elif b0==0xff and chunk[i:i+8]==b'\xfftOc\x00\x00\x00\x02':
            special.write(f"IDX\t{pos+i}\n")
        elif b0==0x44 and chunk[i:i+4]==b'DIRC':
            special.write(f"DIRC\t{pos+i}\t{int.from_bytes(chunk[i+4:i+8],'big')}\t{int.from_bytes(chunk[i+8:i+12],'big')}\n")
        elif b0==0x0a and chunk[i+1]==0xf3:
            special.write(f"EXT\t{pos+i}\t{int.from_bytes(chunk[i+2:i+4],'little')}\t{int.from_bytes(chunk[i+6:i+8],'little')}\n")
    pos+=L
    found.flush(); special.flush(); failed.flush()
    log.write(f"{pos}\t{pos*100//size}%\t{stats}\t{int(time.time()-t0)}s\n"); log.flush()
log.write("DONE\n"); log.close()
