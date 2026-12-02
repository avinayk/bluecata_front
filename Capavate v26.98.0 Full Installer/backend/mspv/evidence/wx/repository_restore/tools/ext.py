import os,struct,sys
fd=os.open('/dev/vda',os.O_RDONLY)
packs={int(l.split('\t')[1])//4096:int(l.split('\t')[2]) for l in open('special.tsv') if l.startswith('PACK')}
leaves=[]
for l in open('special.tsv'):
    if not l.startswith('EXT'): continue
    off=int(l.split('\t')[1]); b=os.pread(fd,4096,off)
    magic,entries,mx,depth,gen=struct.unpack('<HHHHI',b[:12])
    if depth!=0 or entries>340 or mx!=340: 
        continue
    ex=[]
    for i in range(mx):
        blk,ln,hi,lo=struct.unpack('<IHHI',b[12+i*12:24+i*12])
        ex.append((blk,ln,(hi<<32)|lo))
    leaves.append((off//4096,entries,ex))
print('leaves',len(leaves))
for pb,n in packs.items():
    for lb,entries,ex in leaves:
        for j,(blk,ln,ps) in enumerate(ex):
            if ps==pb and ln>0:
                print('pack',pb*4096,n,'leaf',lb,'entries',entries,'idx',j,'logical',blk,'len',ln)
                print('   ',[e for e in ex if e[1]>0][:12])
