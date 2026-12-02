import sys,glob,re
R='/home/user/workspace/build/capavate/'
base={}
for l in open(R+'mspv/evidence/ww/release/notes/SWEEP_BASE_VS_HEAD_FILES.txt'):
    if l.startswith('#') or '\t' not in l: continue
    f=l.split('\t')[0]; m=re.search(r'head: (\d+) cases, (\d+) failed',l)
    base[f]=(int(m.group(1)),int(m.group(2))) if m else None
touch=set()
for s in 'DEF': touch|=set(open(f'/tmp/rl_sweep/src_{s}.txt').read().split())
parts=sys.argv[1:]
tot=[0,0,0,0,0]
new=[]
print('part\tfiles\tcases\tpassed\tfailed\tskipped\tred_files\tred_at_26.97.0\tnew_red')
for p in parts:
    rows=[l.rstrip('\n').split('\t') for l in open(f'/tmp/rl_sweep/part_{p}.tsv')][1:]
    c=sum(int(r[1]) for r in rows);pa=sum(int(r[2]) for r in rows);fa=sum(int(r[3]) for r in rows);sk=sum(int(r[4]) for r in rows)
    red=[r for r in rows if int(r[3])>0 or r[5]=='failed']
    old=[r for r in red if r[0] in base]; nw=[r for r in red if r[0] not in base]
    print(f'{p}\t{len(rows)}\t{c}\t{pa}\t{fa}\t{sk}\t{len(red)}\t{len(old)}\t{len(nw)}')
    for r in nw: new.append((p,r))
    for i,x in enumerate((len(rows),c,pa,fa,sk)): tot[i]+=x
print('total files %d cases %d passed %d failed %d skipped %d'%tuple(tot))
print('NEW RED:')
for p,r in new: print(' ',p,r[0],'cases',r[1],'failed',r[3],'touched' if r[0] in touch else 'not-touched','|',r[7][:160])
print('RED AT BASE BUT DIFFERENT COUNT:')
for p in parts:
    for l in open(f'/tmp/rl_sweep/part_{p}.tsv').read().splitlines()[1:]:
        r=l.split('\t')
        if r[0] in base and base[r[0]] and (int(r[1]),int(r[3]))!=base[r[0]] and (int(r[3])>0 or r[5]=='failed'): print(' ',r[0],'now',r[1],r[3],'at 26.97.0 head',base[r[0]])
