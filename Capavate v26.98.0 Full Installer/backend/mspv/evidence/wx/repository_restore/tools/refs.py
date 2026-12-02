import os,re
fd=os.open('/dev/vda',os.O_RDONLY); BS=4096
def rd(p,n=1): return os.pread(fd,BS*n,p*BS)
hexline=re.compile(rb'^[0-9a-f]{40}\n')
reflog=re.compile(rb'^[0-9a-f]{40} [0-9a-f]{40} [^\n]{3,80} \d{10} [+-]\d{4}\t')
out=open('refs_found.tsv','w')
n=0
for l in open('free_ranges.txt'):
    p=l.strip().split('-'); a=int(p[0]); b=int(p[-1]); pos=a
    while pos<=b:
        cnt=min(2048,b-pos+1); d=rd(pos,cnt)
        for i in range(cnt):
            blk=d[i*BS:i*BS+200]
            c=blk[0]
            if c==0x23 and blk.startswith(b'# pack-refs'): out.write(f"PACKEDREFS\t{pos+i}\n")
            elif c==0x72 and blk.startswith(b'ref: refs/'): out.write(f"HEADREF\t{pos+i}\t{blk[:80].split(b'\n')[0].decode('latin1')}\n")
            elif (48<=c<=57 or 97<=c<=102):
                if reflog.match(blk): out.write(f"REFLOG\t{pos+i}\t{blk[:41].decode()}\n")
                elif hexline.match(blk): out.write(f"REF\t{pos+i}\t{blk[:40].decode()}\t{len(d[i*BS:(i+1)*BS].rstrip(bytes(1)))}\n")
        pos+=cnt
out.close()
