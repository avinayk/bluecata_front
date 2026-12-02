import subprocess,sys,hashlib,itertools,difflib,os,zlib
G=['git','--git-dir=/dev/shm/rec/repo.git']
def git(*a): return subprocess.run(G+list(a),capture_output=True).stdout
def bh(d): return hashlib.sha1(b'blob '+str(len(d)).encode()+b'\0'+d).hexdigest()
def derive(T,a,d,maxu=6,cap=3_000_000):
    A=git('cat-file','blob',a).splitlines(keepends=True); D=git('cat-file','blob',d).splitlines(keepends=True)
    ops=difflib.SequenceMatcher(None,A,D,autojunk=False).get_opcodes()
    choices=[]
    for tag,i1,i2,j1,j2 in ops:
        if tag=='equal': choices.append([b''.join(A[i1:i2])]); continue
        opts=[b''.join(A[i1:i2]),b''.join(D[j1:j2])]
        dl=list(range(i1,i2)); il=list(range(j1,j2))
        if len(dl)+len(il)<=maxu:
            for r in range(len(dl)+1):
                for keep in itertools.combinations(dl,r):
                    for r2 in range(len(il)+1):
                        for ins in itertools.combinations(il,r2):
                            for order in (0,1):
                                x=[A[i] for i in keep]; y=[D[j] for j in ins]
                                o=b''.join(x+y) if order==0 else b''.join(y+x)
                                if o not in opts: opts.append(o)
        else:
            # prefixes/suffixes of inserted lines, with deleted lines kept or dropped
            for k in range(1,len(il)):
                for o in (b''.join(D[j1:j1+k]),b''.join(D[j1+k:j2]),b''.join(A[i1:i2])+b''.join(D[j1:j1+k]),b''.join(D[j1:j1+k])+b''.join(A[i1:i2])):
                    if o not in opts: opts.append(o)
        choices.append(opts)
    tot=1
    for c in choices: tot*=len(c)
    print(' ops',sum(1 for c in choices if len(c)>1),'combos',tot,flush=True)
    if tot>cap: return False
    for combo in itertools.product(*choices):
        data=b''.join(combo)
        if bh(data)==T:
            dn=f'repo.git/objects/{T[:2]}'; os.makedirs(dn,exist_ok=True)
            open(f'{dn}/{T[2:]}','wb').write(zlib.compress(b'blob '+str(len(data)).encode()+b'\0'+data,1)); print(' REBUILT blob',T); return True
    print(' not rebuilt',T); return False
derive(sys.argv[1],sys.argv[2],sys.argv[3],int(sys.argv[4]) if len(sys.argv)>4 else 6)
