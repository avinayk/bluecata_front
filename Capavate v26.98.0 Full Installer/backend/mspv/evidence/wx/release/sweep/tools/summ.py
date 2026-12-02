import json,sys,os,re
# usage: summ.py <vitest json> <out tsv> ; prints a line of totals
src,dst=sys.argv[1:3]
R='/home/user/workspace/build/capavate/'
j=json.load(open(src))
rows=[]
def firstline(msgs):
    for m in msgs:
        for l in re.sub(r'\x1b\[[0-9;]*m','',m).splitlines():
            l=l.strip()
            if l: return l[:240]
    return ''
for f in j['testResults']:
    name=f['name'].replace(R,'')
    ar=f.get('assertionResults',[])
    n=len(ar); p=sum(1 for a in ar if a['status']=='passed'); fl=sum(1 for a in ar if a['status']=='failed'); sk=n-p-fl
    failed=[a['fullName'] for a in ar if a['status']=='failed']
    fl_msg=''
    for a in ar:
        if a['status']=='failed': fl_msg=firstline(a.get('failureMessages',[])); break
    if not fl_msg and f.get('status')=='failed' : fl_msg=firstline([f.get('message','')])
    fstat=f.get('status')
    rows.append((name,n,p,fl,sk,fstat,' | '.join(failed)[:2000],fl_msg))
rows.sort()
with open(dst,'w') as o:
    o.write('file\tcases\tpassed\tfailed\tskipped\tfilestatus\tfailed_cases\tfirst_failure_line\n')
    for r in rows: o.write('\t'.join(str(x).replace('\t',' ').replace('\n',' ') for x in r)+'\n')
tot=[sum(r[i] for r in rows) for i in (1,2,3,4)]
red=[r[0] for r in rows if r[3]>0 or r[5]=='failed']
print('files',len(rows),'cases',tot[0],'passed',tot[1],'failed',tot[2],'skipped',tot[3],'red files',len(red))
