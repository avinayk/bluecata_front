import subprocess,sys,hashlib,itertools,os
G=['git','--git-dir=/dev/shm/rec/repo.git']
env=dict(os.environ,GIT_INDEX_FILE='/dev/shm/rec/tmpidx2')
def git(*a,inp=None):
    return subprocess.run(G+list(a),input=inp,capture_output=True,env=env)
rl=[l.rstrip('\n').split('\t') for l in open('reflog_all.tsv')]
def info(x):
    e=[f for f in rl if f[1].startswith(x) and f[5].startswith('commit')][0]
    ch=[f for f in rl if f[0]==e[1] and f[5].startswith('commit')]
    return e,ch
def tree_of(c): return git('rev-parse',c+'^{tree}').stdout.decode().strip()
def try_commit(X):
    e,ch=info(X); X=e[1]; P=e[0]; ident=e[2]; ts=e[3]; tz=e[4]; subj=e[5].split(': ',1)[1]
    print('==',X[:10],'parent',P[:10],'children',[c[1][:10] for c in ch],subj[:80])
    if not ch: print('no child'); return
    C=ch[0][1]
    tp=tree_of(P); tc=tree_of(C)
    if not tp or not tc: print('parent or child tree unavailable',tp,tc); return
    d=git('diff-tree','-r','--raw','--no-abbrev',tp,tc)
    if d.returncode: print('diff failed',d.stderr[:300]); return
    ents=[]
    for l in d.stdout.decode().splitlines():
        meta,path=l.split('\t',1); f=meta.split(); ents.append((path,f[1],f[3],f[4]))  # newmode,newsha,status
    print(' changed paths P..C:',len(ents),[p for p,_,_,_ in ents][:12])
    if len(ents)>18: print('too many'); return
    msgs=[subj+'\n\nCo-authored-by: Perplexity <noreply@perplexity.ai>\n',subj+'\n']
    for r in range(0,len(ents)+1):
        for S in itertools.combinations(ents,r):
            git('read-tree',tp)
            for path,mode,sha,st in S:
                if st=='D': git('update-index','--force-remove','--',path)
                else: git('update-index','--add','--cacheinfo',f'{mode},{sha},{path}')
            t=git('write-tree').stdout.decode().strip()
            for m in msgs:
                body=f'tree {t}\nparent {P}\nauthor {ident} {ts} {tz}\ncommitter {ident} {ts} {tz}\n\n{m}'.encode()
                h=hashlib.sha1(b'commit '+str(len(body)).encode()+b'\0'+body).hexdigest()
                if h==X:
                    w=git('hash-object','-t','commit','-w','--stdin',inp=body).stdout.decode().strip()
                    print(' REBUILT',w,'paths taken from child side:',[p for p,_,_,_ in S]); return True
    print(' not rebuilt')
for x in sys.argv[1:]: try_commit(x)
