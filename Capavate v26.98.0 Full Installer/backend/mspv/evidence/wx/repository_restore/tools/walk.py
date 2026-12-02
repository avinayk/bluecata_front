import subprocess,sys,collections
p=subprocess.Popen(['git','--git-dir=repo.git','cat-file','--batch'],stdin=subprocess.PIPE,stdout=subprocess.PIPE)
def get(sha):
    p.stdin.write(sha.encode()+b'\n'); p.stdin.flush()
    h=p.stdout.readline().split()
    if h[1]==b'missing': return None,None
    n=int(h[2]); d=p.stdout.read(n); p.stdout.read(1); return h[1].decode(),d
start=sys.argv[1]
seen=set([start]); q=collections.deque([(start,'commit','')]); missing={}; cnt=collections.Counter(); commits_ok=[]
while q:
    sha,exp,path=q.popleft()
    t,d=get(sha)
    if t is None: missing[sha]=(exp,path); continue
    cnt[t]+=1
    if t=='commit':
        commits_ok.append(sha)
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
            if s not in seen:
                seen.add(s); q.append((s,'tree' if mode==b'40000' else 'blob',path+'/'+name))
print('reached',dict(cnt)); mc=collections.Counter(v[0] for v in missing.values()); print('missing',dict(mc))
open('missing.tsv','w').write(''.join(f"{k}\t{v[0]}\t{v[1]}\n" for k,v in missing.items()))
open('commits_ok.txt','w').write('\n'.join(commits_ok))
