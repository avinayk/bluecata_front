import glob,csv,sys
def rows(pat):
    d={}
    for f in sorted(glob.glob(pat)):
        for l in open(f).read().splitlines()[1:]:
            r=l.split('\t'); d[r[0]]=r
    return d
H=rows('/tmp/rl_sweep/part_??.tsv'); H.update(rows('/tmp/rl_sweep/scr_*.tsv'))
B=rows('/tmp/rl_sweep/base_[0-9][0-9].tsv'); B.update(rows('/tmp/rl_sweep/base_scr_*.tsv'))
out=[];stats={}
for f,h in sorted(H.items()):
    red=int(h[3])>0 or h[5]=='failed'
    if not red: continue
    b=B.get(f)
    if not b: out.append((f,'NO BASE RESULT',h,None)); continue
    bred=int(b[3])>0 or b[5]=='failed'
    if not bred: cls='RED ON HEAD, GREEN ON BASE'
    elif (h[1],h[3],h[4],h[6])==(b[1],b[3],b[4],b[6]) and h[7]==b[7]: cls='same'
    elif (h[1],h[3],h[4],h[6])==(b[1],b[3],b[4],b[6]): cls='same cases, first line differs'
    else: cls='differs'
    out.append((f,cls,h,b))
import collections
print(collections.Counter(c for _,c,_,_ in out))
for f,c,h,b in out:
    if c!='same':
        print(c,'|',f); print('   head',h[1:5],h[7][:150]); 
        if b: print('   base',b[1:5],b[7][:150])
