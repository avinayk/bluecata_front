import os,re
fd=os.open('/dev/vda',os.O_RDONLY); BS=4096
line=re.compile(rb'([0-9a-f]{40}) ([0-9a-f]{40}) ([^\n\t\0]{3,100}) (\d{10}) ([+-]\d{4})\t([^\n\0]*)\n')
seen={}; 
size=os.lseek(fd,0,os.SEEK_END); pos=0; CH=32*1024*1024
while pos<size:
    d=os.pread(fd,CH+8192,pos)
    for m in line.finditer(d):
        k=m.groups()
        if k not in seen: seen[k]=pos+m.start()
    pos+=CH
out=open('reflog_all.tsv','w')
for k,o in sorted(seen.items(),key=lambda x:(int(x[0][3]),x[1])):
    out.write('\t'.join(x.decode('utf8','replace') for x in k)+f'\t{o}\n')
print(len(seen))
