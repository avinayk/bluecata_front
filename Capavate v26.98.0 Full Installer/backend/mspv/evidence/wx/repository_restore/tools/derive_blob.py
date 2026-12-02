import subprocess,sys,hashlib,itertools,difflib,os,zlib
G=['git','--git-dir=/dev/shm/rec/repo.git']
def git(*a): return subprocess.run(G+list(a),capture_output=True).stdout
def bh(d): return hashlib.sha1(b'blob '+str(len(d)).encode()+b'\0'+d).hexdigest()
def derive(T,a,d):
    A=git('cat-file','blob',a).splitlines(keepends=True); D=git('cat-file','blob',d).splitlines(keepends=True)
    ops=[o for o in difflib.SequenceMatcher(None,A,D,autojunk=False).get_opcodes()]
    fine=[]
    for tag,i1,i2,j1,j2 in ops:
        if tag=='equal': fine.append((tag,i1,i2,j1,j2))
        else:
            for i in range(i1,i2): fine.append(('delete',i,i+1,j1,j1))
            for j in range(j1,j2): fine.append(('insert',i2,i2,j,j+1))
    ops=fine
    var=[i for i,o in enumerate(ops) if o[0]!='equal']
    # split each non-equal op into finer per-line choices is not attempted; subset of ops
    print(' ops varying',len(var))
    if len(var)>22: return False
    for r in range(len(var)+1):
        for S in itertools.combinations(var,r):
            S=set(S); out=[]
            for i,(tag,i1,i2,j1,j2) in enumerate(ops):
                if tag=='equal' or i not in S: out+=A[i1:i2]
                else: out+=D[j1:j2]
            data=b''.join(out)
            if bh(data)==T:
                dn=f'repo.git/objects/{T[:2]}'; os.makedirs(dn,exist_ok=True)
                open(f'{dn}/{T[2:]}','wb').write(zlib.compress(b'blob '+str(len(data)).encode()+b'\0'+data,1)); print(' REBUILT blob',T); return True
    print(' not rebuilt',T); return False
derive(*sys.argv[1:4])
