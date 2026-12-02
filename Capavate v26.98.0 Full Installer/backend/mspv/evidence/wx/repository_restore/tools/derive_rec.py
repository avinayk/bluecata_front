import sys,itertools
from derive_tree import *
newbodies={}
_rt=read_tree
def read_tree(sha):
    if sha in newbodies:
        d=newbodies[sha]; i=0; out={}
        while i<len(d):
            j=d.index(b' ',i); k=d.index(b'\0',j); out[d[j+1:k]]=(d[i:j],d[k+1:k+21]); i=k+21
        return out
    return _rt(sha)
def write_rec(body):
    i=0
    while i<len(body):
        j=body.index(b' ',i); k=body.index(b'\0',j); sh=body[k+1:k+21].hex(); i=k+21
        if sh in newbodies and sh not in have: write_rec(newbodies[sh])
    write(body)
DT={}
for l in open('dangling.txt'):
    sh,t=l.split()
    if t=='tree':
        r=_rt(sh)
        if r is not None: DT[sh]=frozenset(r)
DB={}
import subprocess
for l in open('dangling.txt'):
    sh,t=l.split()
    if t=='blob':
        DB[sh]=int(subprocess.run(G+['cat-file','-s',sh],capture_output=True).stdout)
def bsize(sh):
    try: return int(subprocess.run(G+['cat-file','-s',sh],capture_output=True).stdout)
    except Exception: return None
def simblobs(ea,ed):
    out=[]
    for e in (ea,ed):
        if not e: continue
        n=bsize(e[1].hex())
        if not n: continue
        for sh,m in DB.items():
            if abs(m-n)<=max(200,n*0.05):
                x=(e[0],bytes.fromhex(sh))
                if x not in out: out.append(x)
    return out
def similar(shas):
    out=[]
    for x in shas:
        t=read_tree(x)
        if not t: continue
        nx=frozenset(t)
        for sh,ns in DT.items():
            if len(nx&ns)>=0.9*max(len(nx),len(ns)) and sh not in out: out.append(sh)
    return out
def cands(a,d,depth=0):
    """candidate tree shas at a sub path given neighbour versions a,d (either may be None)"""
    out=[x for x in (a,d) if x]
    ta=read_tree(a) if a else {}; td=read_tree(d) if d else {}
    if ta is None or td is None: return out
    names=set(ta)|set(td); var=[]; fixed={}
    for n in names:
        ea,ed=ta.get(n),td.get(n)
        if ea==ed: fixed[n]=ea
        else:
            o=[ea,ed]
            if ea and ed and ea[0]!=b'40000':
                for x in simblobs(ea,ed):
                    if x not in o: o.append(x)
            if ea and ed and ea[0]==b'40000' and ed[0]==b'40000':
                for s in cands(ea[1].hex(),ed[1].hex(),depth+1)+similar([ea[1].hex(),ed[1].hex()]):
                    e=(b'40000',bytes.fromhex(s))
                    if e not in o: o.append(e)
            var.append((n,o))
    tot=1
    for n,o in var: tot*=len(o)
    print('  cands depth',depth,'var',[(n.decode(),len(o)) for n,o in var],'tot',tot)
    if tot>200000: return out
    for combo in itertools.product(*[o for n,o in var]):
        ents=dict(fixed)
        for (n,o),e in zip(var,combo):
            if e is not None: ents[n]=e
        body=ser(ents); s=h(body)
        if s not in out:
            if s in have: out.append(s)
            elif tot<=150000: out.append(s); newbodies[s]=body
    return out
def top(T,a,d):
    ta=read_tree(a); td=read_tree(d); names=set(ta)|set(td); var=[]; fixed={}
    for n in names:
        ea,ed=ta.get(n),td.get(n)
        if ea==ed: fixed[n]=ea
        else:
            o=[ea,ed]
            if ea and ed and ea[0]!=b'40000':
                for x in simblobs(ea,ed):
                    if x not in o: o.append(x)
            if ea and ed and ea[0]==b'40000' and ed[0]==b'40000':
                for s in cands(ea[1].hex(),ed[1].hex())+similar([ea[1].hex(),ed[1].hex()]):
                    e=(b'40000',bytes.fromhex(s))
                    if e not in o: o.append(e)
            var.append((n,o))
    print(' varying',[(n.decode(),len(o)) for n,o in var])
    for combo in itertools.product(*[o for n,o in var]):
        ents=dict(fixed)
        for (n,o),e in zip(var,combo):
            if e is not None: ents[n]=e
        body=ser(ents)
        if h(body)==T: write_rec(body); print(' REBUILT',T); return True
    print(' not rebuilt',T); return False
top(sys.argv[1],sys.argv[2],sys.argv[3])
