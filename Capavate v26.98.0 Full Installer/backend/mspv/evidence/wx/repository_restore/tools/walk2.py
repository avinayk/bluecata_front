import subprocess,sys,collections,re
p=subprocess.Popen(['git','--git-dir=repo.git','cat-file','--batch'],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
def get(sha):
    p.stdin.write(sha.encode()+b'\n'); p.stdin.flush()
    h=p.stdout.readline().split()
    if len(h)<2: print('BAD',sha,h,flush=True); raise SystemExit
    if h[1]==b'missing': return None,None
    n=int(h[2]); d=p.stdout.read(n); p.stdout.read(1); return h[1].decode(),d
rl={}
for l in open('reflog_all.tsv'):
    f=l.rstrip('\n').split('\t'); rl.setdefault(f[1],[]).append(f)
starts=set(sys.argv[1:])
if not starts:
    starts=set(rl.keys())
    for fn in ['packedrefs_3402637.txt','packedrefs_3504369.txt']:
        for l in open(fn,errors='replace'):
            m=re.match(r'\^?([0-9a-f]{40})',l)
            if m: starts.add(m.group(1))
seen=set(starts); q=collections.deque((s,'commit','') for s in starts); missing={}; cnt=collections.Counter()
while q:
    sha,exp,path=q.popleft()
    if len(sha)!=40: print('skip',repr(sha),exp,path); continue
    t,d=get(sha)
    if t is None:
        missing[sha]=(exp,path)
        if exp=='commit' and sha in rl:
            for f in rl[sha]:
                if f[0] not in seen and f[5].startswith('commit'): seen.add(f[0]); q.append((f[0],'commit',''))
        continue
    cnt[t]+=1
    if t=='tag':
        s=d.split(b'\n')[0][7:].decode()
        if s not in seen: seen.add(s); q.append((s,'commit',''))
    elif t=='commit':
        for l in d.split(b'\n\n',1)[0].split(b'\n'):
            if l.startswith(b'tree '):
                s=l[5:].decode()
                if s not in seen: seen.add(s); q.append((s,'tree',''))
            elif l.startswith(b'parent '):
                s=l[7:].decode()
                if s not in seen: seen.add(s); q.append((s,'commit',''))
    elif t=='tree':
        i=0
        while i<len(d):
            j=d.index(b' ',i); k=d.index(b'\0',j); mode=d[i:j]; name=d[j+1:k].decode('utf8','replace'); s=d[k+1:k+21].hex(); i=k+21
            if mode==b'160000': continue
            if s not in seen: seen.add(s); q.append((s,'tree' if mode==b'40000' else 'blob',path+'/'+name))
print('reached',dict(cnt)); mc=collections.Counter(v[0] for v in missing.values()); print('missing',dict(mc))
open('reach.txt','w').write('\n'.join(seen))
open('missing_all.tsv','w').write(''.join(f"{k}\t{v[0]}\t{v[1]}\n" for k,v in missing.items()))
