import json,glob,os,collections,datetime,subprocess,re
C=collections.Counter
root=os.path.expanduser('~/.claude/projects')
ids=set();days=C();hours=C();tools=C();msgs={};stamps=[];sessions=set();prompts=0;ext=C();agents=0;projs=set()
for f in glob.glob(root+'/**/*.jsonl',recursive=True):
    sub='subagents' in f
    for l in open(f,encoding='utf-8',errors='replace'):
        try:d=json.loads(l)
        except:continue
        if d.get('type') not in('user','assistant') or d.get('uuid') in ids:continue
        ids.add(d.get('uuid'));m=d.get('message') or {};c=m.get('content')
        x=datetime.datetime.fromisoformat(d['timestamp'].replace('Z','+00:00')).astimezone()
        stamps.append(x)
        if not sub and d.get('sessionId'):sessions.add(d['sessionId'])
        cwd=d.get('cwd') or ''
        g=re.search(r'Documents\\GitHub\\([^\\]+)',cwd)
        if g:projs.add(g.group(1))
        if d['type']=='user':
            if sub or d.get('isSidechain') or d.get('isMeta') or 'toolUseResult' in d or d.get('isCompactSummary'):continue
            t=c if isinstance(c,str) else ' '.join(b.get('text','') for b in c or [] if b.get('type')=='text')
            o=d.get('origin');o=o.get('kind') if isinstance(o,dict) else o
            if t and o in(None,'human') and not t.startswith(('<command','<local-command','[Request interrupted','<task-notification')):
                prompts+=1;days[x.date()]+=1;hours[x.hour]+=1
        else:
            if m.get('model')!='<synthetic>' and m.get('usage'):msgs[m['id']]=(m['model'],m['usage'],x)
            for b in c if isinstance(c,list) else []:
                if b.get('type')=='tool_use':
                    tools[b['name']]+=1
                    if b['name']=='Agent':agents+=1
                    if b['name'] in('Edit','Write'):ext[os.path.splitext((b.get('input') or {}).get('file_path',''))[1].lower()]+=1
stamps.sort()
hrs=sum(g for g in((b-a).total_seconds() for a,b in zip(stamps,stamps[1:])) if g<=300)/3600
active={s.date() for s in stamps}
def streak(ds):
    best=run=0;prev=None
    for d in sorted(ds):
        run=run+1 if prev and (d-prev).days==1 else 1;best=max(best,run);prev=d
    return best
models=C();tok=C()
for mo,u,x in msgs.values():
    models[re.sub(r'-\d{8}$','',mo)]+=1
    for k,key in(('in','input_tokens'),('out','output_tokens'),('cread','cache_read_input_tokens'),('cwrite','cache_creation_input_tokens')):tok[k]+=u.get(key) or 0
# git: repos under the user's own GitHub accounts, commits deduped by hash
commits={};repos=set()
for r in glob.glob(os.path.expanduser('~/Documents/GitHub/*')):
    def git(*a):return subprocess.run(['git','-C',r,*a],capture_output=True,text=True,encoding='utf-8',errors='replace').stdout
    url=git('remote','get-url','origin').strip()
    if url and not re.search(r'github\.com/(illmedicine|IllyRobotics)/',url):continue
    for l in git('log','--all','-i','--grep=Co-Authored-By: Claude','--format=%H %aI').split('\n'):
        if l:
            h,dt=l.split();commits[h]=dt[:10];repos.add(url or r)
daily=C(x.date() for _,_,x in msgs.values())
hrs10=sum(g for g in((b-a).total_seconds() for a,b in zip(stamps,stamps[1:])) if g<600)/3600
S=dict(hours10=round(hrs10),first=min(active).isoformat(),last=max(active).isoformat(),activeDays=len(active),streak=streak(active),hours=round(hrs),sessions=len(sessions),prompts=prompts,responses=len(msgs),tools=sum(tools.values()),agents=agents,projects=len(projs),tok=tok,models=models.most_common(),
 daily={d.isoformat():n for d,n in daily.items()},hourly=[hours[h] for h in range(24)],ext=ext.most_common(),toolTop=tools.most_common(),
 commits=len(commits),commitRepos=len(repos),commitFirst=min(commits.values()),commitMonths=sorted(C(v[:7] for v in commits.values()).items()))
json.dump(S,open('stats.json','w'))
print(json.dumps({k:v for k,v in S.items() if k not in('daily','toolTop')}))
print(len(tools),tools.most_common(12))
