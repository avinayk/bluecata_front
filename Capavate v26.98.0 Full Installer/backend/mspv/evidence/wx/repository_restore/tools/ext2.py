import os,struct,pickle,glob
fd=os.open('/dev/vda',os.O_RDONLY)
want={}
for f in glob.glob('phys-*.pkl'):
    phys,lo,lb=pickle.load(open(f,'rb'))
    # extent starts: positions where phys[k]!=phys[k-1]+1
    for k in range(len(phys)):
        if k==0 or phys[k]!=phys[k-1]+1: want[phys[k]]=(f[5:13],k)
tot=0;hit=0
for l in open('special.tsv'):
    if not l.startswith('EXT'): continue
    tot+=1
    off=int(l.split('\t')[1]); b=os.pread(fd,4096,off)
    magic,entries,mx,depth,gen=struct.unpack('<HHHHI',b[:12])
    for i in range(340):
        blk,ln,hi,lo=struct.unpack('<IHHI',b[12+i*12:24+i*12])
        ps=(hi<<32)|lo
        if ps in want and ln>0:
            hit+=1; print('leaf',off//4096,'entries',entries,'max',mx,'depth',depth,'slot',i,'logical',blk,'len',ln,'phys',ps,'want',want[ps])
print('ext blocks',tot,'hits',hit)
