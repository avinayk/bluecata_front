import subprocess,re,os,sys,fnmatch
R='/home/user/workspace/build/capavate'
os.chdir(R)
def sh(c): return subprocess.run(c,shell=True,capture_output=True,text=True).stdout.splitlines()
allfiles=sh("git ls-files")
def in_root(p):
    if not re.search(r'\.test\.tsx?$',p): return False
    if p.startswith('packages/'): return bool(re.match(r'packages/[^/]+/test/.*\.test\.ts$',p))
    if p.startswith('client/src/'): return True
    if p.startswith('shared/') or p.startswith('server/'): return p.endswith('.test.ts')
    return False
tests=[p for p in allfiles if in_root(p) and os.path.exists(p)]
S=set(tests)
print('root-config test files in repo:',len(tests))
A=[l.strip() for l in open('mspv/evidence/wv/regression_sweep/FILES.txt') if l.strip()]
A=[p for p in A if p in S]
B=[l.split('\t')[0] for l in open('mspv/evidence/ww/release/notes/SWEEP_BASE_VS_HEAD_FILES.txt') if not l.startswith('#') and l.strip()]
B=[p for p in B if p in S]
C=[p for p in tests if re.search(r'(^|/)r97_[^/]*\.test\.tsx?$',p)]
D=[p for p in tests if re.search(r'(^|/)r98_[^/]*\.test\.tsx?$',p)]
ch=[l.split('\t') for l in sh("git diff --name-status 5a2f0367 f2fa01ce -- server client shared migrations packages scripts")]
E=[c[1] for c in ch if c[1] in S]
src=[c[1] for c in ch if not re.search(r'\.test\.|__tests__/|__fixtures__',c[1]) and re.search(r'\.(ts|tsx|sql|json|mjs|js)$',c[1]) and c[0]!='D']
generic={'index','types','utils','schema','routes','store','constants','config','db','api','helpers','shared','client','main','app','log','logger'}
names={}
for s in src:
    b=os.path.basename(s); stem=re.sub(r'\.[^.]+$','',b)
    key=stem
    if stem in generic or len(stem)<5:
        key=None
    names[s]=key
texts={}
for t in tests:
    try: texts[t]=open(t,encoding='utf-8',errors='replace').read()
    except: texts[t]=''
F=set(); reason={}
for s,k in names.items():
    pats=[s, re.sub(r'\.[^.]+$','',s)]
    for t,x in texts.items():
        hit=False
        for p in pats:
            if p in x: hit=True;break
        if not hit and k:
            if re.search(r'/'+re.escape(k)+r'(\.(js|ts|tsx|mjs))?["\'`]',x): hit=True
        if hit:
            F.add(t); reason.setdefault(t,[]).append(s)
print('A prior sweep list present:',len(A),'B ww red:',len(B),'C r97:',len(C),'D r98:',len(D),'E changed tests:',len(E),'F import changed:',len(F))
L=sorted(set(A)|set(B)|set(C)|set(D)|set(E)|F)
print('union',len(L))
from collections import Counter
cnt=Counter(s for r in reason.values() for s in r)
print(cnt.most_common(25))
open('/tmp/rl_sweep/list_all.txt','w').write('\n'.join(L)+'\n')
for n,x in (('A',A),('B',B),('C',C),('D',D),('E',E),('F',sorted(F))): open('/tmp/rl_sweep/src_%s.txt'%n,'w').write('\n'.join(x)+'\n')
import json; json.dump({t:r[:3] for t,r in reason.items()},open('/tmp/rl_sweep/F_reasons.json','w'))
