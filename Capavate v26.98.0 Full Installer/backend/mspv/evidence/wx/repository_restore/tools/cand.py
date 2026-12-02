import os,sys,array
fd=os.open('/dev/vda',os.O_RDONLY)
out=open('cand.bin','wb'); nums=array.array('Q'); tot=0;kept=0
for l in open('free_ranges.txt'):
    p=l.strip().split('-'); a=int(p[0]); b=int(p[-1])
    pos=a
    while pos<=b:
        n=min(4096,b-pos+1)
        d=os.pread(fd,n*4096,pos*4096)
        for i in range(n):
            blk=d[i*4096:(i+1)*4096]; tot+=1
            if len(set(blk[:384]))>=150 and len(set(blk[-384:]))>=120:
                out.write(blk); nums.append(pos+i); kept+=1
        pos+=n
    if kept*4096>3000*1024*1024: print('CAP'); break
nums.tofile(open('cand.idx','wb')); print('total',tot,'kept',kept,kept*4096/1e6,'MB')
