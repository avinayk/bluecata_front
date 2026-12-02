import os,sys,hashlib,zlib,zipfile,io
want=set(l.split('\t')[0] for l in open('missing_all.tsv'))|set(l.strip() for l in open('bad_shas.txt'))
print('want',len(want)); found={}
def consider(data,src):
    h=hashlib.sha1(b'blob '+str(len(data)).encode()+b'\0'+data).hexdigest()
    if h in want and h not in found:
        found[h]=src; dn=f'repo.git/objects/{h[:2]}'; os.makedirs(dn,exist_ok=True)
        open(f'{dn}/{h[2:]}','wb').write(zlib.compress(b'blob '+str(len(data)).encode()+b'\0'+data,1))
def dozip(zf,src,depth=0):
    try: z=zipfile.ZipFile(zf)
    except Exception as e: return
    for n in z.namelist():
        if n.endswith('/'): continue
        try: d=z.read(n)
        except Exception: continue
        consider(d,src+'!'+n)
        if n.lower().endswith('.zip') and depth<2: dozip(io.BytesIO(d),src+'!'+n,depth+1)
for root in sys.argv[1:]:
    for dp,dn,fn in os.walk(root):
        dn[:]=[d for d in dn if d not in ('node_modules','.git')]
        for f in fn:
            p=os.path.join(dp,f)
            try:
                if os.path.islink(p) or not os.path.isfile(p): continue
                if os.path.getsize(p)>400*1024*1024: continue
                if f.lower().endswith('.zip'): dozip(p,p); 
                d=open(p,'rb').read() if os.path.getsize(p)<200*1024*1024 else b''
            except Exception: continue
            consider(d,p)
    print(root,'found so far',len(found),flush=True)
open('filled.tsv','a').write(''.join(f"{k}\t{v}\n" for k,v in found.items()))
