import subprocess,sys,hashlib,itertools,difflib,os,zlib
G=['git','--git-dir=/dev/shm/rec/repo.git']
def git(*a): return subprocess.run(G+list(a),capture_output=True).stdout
def bh(d): return hashlib.sha1(b'blob '+str(len(d)).encode()+b'\0'+d).hexdigest()
targets=set(sys.argv[3].split(',')); a,d=sys.argv[1],sys.argv[2]
A=git('cat-file','blob',a).splitlines(keepends=True); D=git('cat-file','blob',d).splitlines(keepends=True)
ops=difflib.SequenceMatcher(None,A,D,autojunk=False).get_opcodes()
base=[]; split=[]
for tag,i1,i2,j1,j2 in ops:
    if tag=='equal': base.append([b''.join(A[i1:i2])]); split.append([]); continue
    a_=b''.join(A[i1:i2]); d_=b''.join(D[j1:j2]); base.append([a_,d_])
    ex=[]
    il=j2-j1; dl=i2-i1
    for k in range(0,il+1):
        for kk in range(0,dl+1):
            for o in (b''.join(A[i1:i1+kk])+b''.join(D[j1:j1+k]), b''.join(D[j1:j1+k])+b''.join(A[i1+kk:i2]), b''.join(A[i1:i1+kk])+b''.join(D[j1+k:j2]), b''.join(D[j1+k:j2])+b''.join(A[i1+kk:i2]), b''.join(D[j1:j1+k])+b''.join(A[i1:i1+kk]), b''.join(A[i1+kk:i2])+b''.join(D[j1+k:j2])):
                if o!=a_ and o!=d_ and o not in ex: ex.append(o)
    split.append(ex[:400])
var=[i for i,b in enumerate(base) if len(b)>1]
print('ops',len(var),'split options',[len(split[i]) for i in var],flush=True)
def check(parts):
    data=b''.join(parts); s=bh(data)
    if s in targets:
        dn=f'repo.git/objects/{s[:2]}'; os.makedirs(dn,exist_ok=True)
        open(f'{dn}/{s[2:]}','wb').write(zlib.compress(b'blob '+str(len(data)).encode()+b'\0'+data,1)); print('REBUILT blob',s,flush=True); targets.discard(s)
for si in var:
    others=[i for i in var if i!=si]
    for sopt in split[si]:
        for bits in itertools.product((0,1),repeat=len(others)):
            parts=[b[0] for b in base]; parts[si]=sopt
            for i,bt in zip(others,bits): parts[i]=base[i][bt]
            check(parts)
            if not targets: sys.exit(0)
    print(' op',si,'done',flush=True)
print('not rebuilt',targets)
