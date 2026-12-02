import os,re
fd=os.open('/dev/vda',os.O_RDONLY); BS=4096
line=re.compile(rb'([0-9a-f]{40}) ([0-9a-f]{40}) ([^\n\t]{3,100}) (\d{10}) ([+-]\d{4})\t([^\n]*)\n')
seen=set(); out=open('reflog_all.tsv','w')
for l in open('refs_found.tsv'):
    if not l.startswith('REFLOG'): continue
    b=int(l.split('\t')[1])
    d=os.pread(fd,BS*64,b*BS)   # read up to 64 blocks contiguous, stop at NUL
    z=d.find(b'\0'); d=d if z<0 else d[:z]
    for m in line.finditer(d):
        k=m.groups()
        if k in seen: continue
        seen.add(k); out.write('\t'.join(x.decode('utf8','replace') for x in k)+'\n')
out.close(); print(len(seen))
