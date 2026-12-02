import subprocess,sys,hashlib,itertools,difflib,os,zlib
from derive_tree import read_tree,ser,h as th,have
G=['git','--git-dir=/dev/shm/rec/repo.git']
def git(*a): return subprocess.run(G+list(a),capture_output=True).stdout
def bh(d): return hashlib.sha1(b'blob '+str(len(d)).encode()+b'\0'+d).hexdigest()
newobj={}
def variants(a,d,mode_full):
    A=git('cat-file','blob',a).splitlines(keepends=True); D=git('cat-file','blob',d).splitlines(keepends=True)
    ops=difflib.SequenceMatcher(None,A,D,autojunk=False).get_opcodes()
    units=[]  # (opindex, kind, idx)
    for k,(tag,i1,i2,j1,j2) in enumerate(ops):
        if tag=='equal': continue
        for i in range(i1,i2): units.append((k,'del',i))
        for j in range(j1,j2): units.append((k,'ins',j))
    def build(S):
        out=[]
        for k,(tag,i1,i2,j1,j2) in enumerate(ops):
            if tag=='equal': out+=A[i1:i2]; continue
            for i in range(i1,i2):
                if (k,'del',i) not in S: out.append(A[i])
            for j in range(j1,j2):
                if (k,'ins',j) in S: out.append(D[j])
        return b''.join(out)
    res={}
    if mode_full and len(units)<=14:
        sets=[set(c) for r in range(len(units)+1) for c in itertools.combinations(units,r)]
    else:
        sets=[set(),set(units)]
        # contiguous ranges within the unit list
        n=len(units)
        if mode_full:
            for i in range(n):
                for j in range(i+1,n+1): sets.append(set(units[i:j]))
    for S in sets:
        data=build(S); s=bh(data)
        if s not in res: res[s]=data
    return res
def rebuild(tree_sha,repl):
    """repl: {tuple(path parts): (mode,sha_hex)}; returns new tree sha"""
    if tree_sha in newobj:
        d=newobj[tree_sha][1]; i=0; t={}
        while i<len(d):
            j=d.index(b' ',i); k=d.index(b'\0',j); t[d[j+1:k]]=(d[i:j],d[k+1:k+21]); i=k+21
    else: t=read_tree(tree_sha)
    if t is None: raise KeyError(tree_sha)
    ents=dict(t); sub={}
    for parts,v in repl.items():
        if len(parts)==1: ents[parts[0]]=(v[0],bytes.fromhex(v[1]))
        else: sub.setdefault(parts[0],{})[parts[1:]]=v
    for name,r in sub.items():
        s=rebuild(ents[name][1].hex(),r); ents[name]=(b'40000',bytes.fromhex(s))
    body=ser(ents); s=th(body); newobj[s]=('tree',body); return s
def wobj(s):
    t,body=newobj[s]; dn=f'repo.git/objects/{s[:2]}'; os.makedirs(dn,exist_ok=True)
    open(f'{dn}/{s[2:]}','wb').write(zlib.compress(t.encode()+b' '+str(len(body)).encode()+b'\0'+body,1))
rl=[l.rstrip('\n').split('\t') for l in open('reflog_all.tsv')]
def run(X,fullpaths,msg_extra=None):
    e=[f for f in rl if f[1].startswith(X) and f[5].startswith('commit')][0]
    X=e[1]; P=e[0]; ident=e[2]; ts=e[3]; tz=e[4]; subj=e[5].split(': ',1)[1]
    C=[f for f in rl if f[0]==X and f[5].startswith('commit')][0][1]
    tp=git('rev-parse',P+'^{tree}').decode().strip(); tc=git('rev-parse',C+'^{tree}').decode().strip()
    ents=[]
    for l in git('diff-tree','-r','--raw','--no-abbrev',tp,tc).decode().splitlines():
        meta,path=l.split('\t',1); f=meta.split(); ents.append((path,f[0][1:],f[1],f[2],f[3],f[4]))
    opts=[]; bodies={}
    for path,om,nm,osha,nsha,st in ents:
        if st=='M':
            v=variants(osha,nsha,path in fullpaths or fullpaths==['*'])
            bodies.update(v); opts.append([(path,nm.encode(),s) for s in v])
        elif st=='A': opts.append([(path,None,None),(path,nm.encode(),nsha)])
        else: print('unsupported status',st,path); return
    tot=1
    for o in opts: tot*=len(o)
    print('==',X[:10],subj[:70],'| paths',[(p[0][0].split('/')[-1],len(p)) for p in opts],'combos',tot)
    if tot>400000: print(' too many'); return
    msgs=[subj+'\n\nCo-authored-by: Perplexity <noreply@perplexity.ai>\n']
    for combo in itertools.product(*opts):
        repl={tuple(p.encode() for p in path.split('/')):(mode,s) for path,mode,s in combo if s}
        if any(s is None for _,_,s in combo): 
            # added paths not yet present: fine (omit)
            pass
        t=rebuild(tp,repl) if repl else tp
        for m in msgs:
            body=f'tree {t}\nparent {P}\nauthor {ident} {ts} {tz}\ncommitter {ident} {ts} {tz}\n\n{m}'.encode()
            if hashlib.sha1(b'commit '+str(len(body)).encode()+b'\0'+body).hexdigest()==X:
                # write blobs, trees, commit
                for path,mode,s in combo:
                    if s and s in bodies and s not in have: newobj[s]=('blob',bodies[s]); wobj(s)
                def wt(s):
                    if s in newobj and newobj[s][0]=='tree' and s not in have:
                        b=newobj[s][1]; i=0
                        while i<len(b):
                            j=b.index(b' ',i); k=b.index(b'\0',j); wt(b[k+1:k+21].hex()); i=k+21
                        wobj(s)
                wt(t); newobj[X]=('commit',body); wobj(X); print(' REBUILT commit',X); return True
    print(' not rebuilt')
run(sys.argv[1],sys.argv[2:])
