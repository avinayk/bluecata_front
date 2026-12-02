import subprocess,sys,hashlib,itertools,os,zlib
G=['git','--git-dir=/dev/shm/rec/repo.git']
have=set(l.split()[0] for l in open('allobj.txt'))
def git(*a,inp=None): return subprocess.run(G+list(a),input=inp,capture_output=True)
def read_tree(sha):
    if sha not in have: return None
    d=git('cat-file','tree',sha).stdout; i=0; out={}
    while i<len(d):
        j=d.index(b' ',i); k=d.index(b'\0',j); out[d[j+1:k]]=(d[i:j],d[k+1:k+21]); i=k+21
    return out
def ser(ents):
    def key(n): return n+(b'/' if ents[n][0]==b'40000' else b'')
    return b''.join(ents[n][0]+b' '+n+b'\0'+ents[n][1] for n in sorted(ents,key=key))
def h(body): return hashlib.sha1(b'tree '+str(len(body)).encode()+b'\0'+body).hexdigest()
def write(body):
    s=h(body); dn=f'repo.git/objects/{s[:2]}'; os.makedirs(dn,exist_ok=True)
    open(f'{dn}/{s[2:]}','wb').write(zlib.compress(b'tree '+str(len(body)).encode()+b'\0'+body,1)); have.add(s); return s
def sub(commit,path):
    r=git('rev-parse','--verify','-q',f'{commit}:{path}').stdout.decode().strip()
    return r or None
def versions(commits,path):
    seen=[]; 
    for c in commits:
        s=sub(c,path)
        if s and s in have and s not in seen: seen.append(s)
    return seen
def derive(T,path,commits):
    # commits: list of commits around (ancestors and descendants) to draw versions from
    vs=[read_tree(s) for s in versions(commits,path)]
    vs=[v for v in vs if v is not None]
    if not vs: print(' no neighbour versions for',path); return False
    names=set().union(*[set(v) for v in vs])
    opts={}
    for n in names:
        o=[]
        for v in vs:
            e=v.get(n)
            if e not in o: o.append(e)
        opts[n]=o
    var=[n for n in names if len(opts[n])>1]; fixed={n:opts[n][0] for n in names if len(opts[n])==1 and opts[n][0] is not None}
    total=1
    for n in var: total*=len(opts[n])
    print(' ',path,'neighbour versions',len(vs),'varying entries',len(var),'combos',total)
    if total>3_000_000: print(' too many'); return False
    for combo in itertools.product(*[opts[n] for n in var]):
        ents=dict(fixed)
        for n,e in zip(var,combo):
            if e is not None: ents[n]=e
        body=ser(ents)
        if h(body)==T: write(body); print(' REBUILT tree',T,path); return True
    print(' not rebuilt',T,path); return False
if __name__=='__main__':
    T,path=sys.argv[1],sys.argv[2]; commits=sys.argv[3:]
    derive(T,path,commits)
