import json,datetime as dt,sys,collections
S=json.load(open('stats.json'))
C=collections.Counter
d0,d1=dt.date.fromisoformat(S['first']),dt.date.fromisoformat(S['last'])
fmt=lambda d:f"{d:%b} {d.day}, {d.year}"
def big(n):
    for v,s in((1e9,'B'),(1e6,'M'),(1e3,'K')):
        if n>=v:return f"{n/v:.1f}{s}"
    return str(n)
# heatmap
daily=S['daily'];vals=sorted(daily.values());q=[vals[int(len(vals)*p)] for p in(.25,.5,.75)]
start=d0-dt.timedelta(days=(d0.weekday()+1)%7);cells='';months='';d=start;pm=None;w=0
while d<=d1:
    wk=(d-start).days//7;dow=(d.weekday()+1)%7
    if dow==0 and d.month!=pm and d+dt.timedelta(6)<=d1+dt.timedelta(6):
        months+=f'<text x="{wk*16}" y="10">{d:%b}</text>';pm=d.month
    if d>=d0:
        n=daily.get(d.isoformat(),0);l=0 if not n else 1+sum(n>x for x in q)
        tip=f"{fmt(d)}: {n:,} Claude responses"
        cells+=f'<rect x="{wk*16}" y="{18+dow*16}" width="13" height="13" rx="3" class="l{l}" data-t="{tip}"><title>{tip}</title></rect>'
    d+=dt.timedelta(1);w=wk
heat=f'<svg width="{(w+1)*16}" height="130" role="img" aria-label="Daily Claude activity">{months}{cells}</svg>'
def bars(rows,unit,total=None):
    m=max(v for _,v in rows);o=''
    for k,v in rows:
        pct=f' · {v/total*100:.0f}%' if total else ''
        o+=f'<div class="row" data-t="{k}: {v:,} {unit}"><span>{k}</span><div class="t"><i style="width:{v/m*100:.1f}%"></i></div><b>{v:,}{pct}</b></div>'
    return o
def fam(m):
    p=m.replace('claude-','').split('-');return p[0].title()+' '+'.'.join(p[1:])
models=[(fam(k),v) for k,v in S['models']]
mr=models[:8]+[('Other models',sum(v for _,v in models[8:]))]
langs={'JavaScript':['.js','.jsx','.mjs','.cjs'],'HTML':['.html'],'TypeScript':['.ts','.tsx'],'CSS':['.css'],'Python':['.py'],'C#':['.cs','.csproj'],'Kotlin / Gradle':['.kt','.kts','.gradle'],'Shell / PowerShell':['.sh','.ps1','.bat','.cmd'],'C / C++':['.c','.cpp','.h'],'Swift':['.swift']}
ext=dict(S['ext']);lr=sorted([(k,sum(ext.get(e,0) for e in v)) for k,v in langs.items()],key=lambda x:-x[1]);lt=sum(v for _,v in lr)
cat=C()
for n,v in S['toolTop']:
    if n in('Bash','PowerShell'):k='Terminal commands'
    elif n in('Edit','Write','NotebookEdit'):k='Code and file edits'
    elif n in('Read','Grep','Glob'):k='Code reading and search'
    elif any(s in n for s in('Browser','chrome','Preview','computer-use')):k='Browser and desktop testing'
    elif n in('WebSearch','WebFetch'):k='Web research'
    else:k='Planning, agents and integrations'
    cat[k]+=v
mn=lambda m:dt.date.fromisoformat(m+'-01').strftime('%b %Y')
cm=[(mn(m),v) for m,v in S['commitMonths']]
h=S['hourly'];hm=max(h)
hours=''.join(f'<div data-t="{i:02d}:00: {v:,} prompts"><i style="height:{v/hm*100:.1f}%"></i><s>{i if i%6==0 else ""}</s></div>' for i,v in enumerate(h))
t=S['tok'];total=sum(t.values())
kpi=lambda rows:''.join(f'<div class="k"><b>{a}</b><span>{b}</span></div>' for a,b in rows)
top=kpi([(f"{S['commits']:,}",'commits co-authored with Claude'),(f"{S['prompts']:,}",'prompts written'),(f"{S['hours']}",'hours of active sessions'),(f"{S['activeDays']}",'active days'),(f"{S['streak']}",'day longest streak'),(str(S['projects']),'projects worked in')])
page=f'''<!DOCTYPE html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>Claude usage profile</title>
<meta name="claude:search" content="A developer's Claude Code activity profile, similar to a GitHub profile. Shows a daily activity heatmap, commits co-authored with Claude, models, languages, tool use and token volume.">
<style>
:root{{--bg:#f9f9f7;--card:#fcfcfb;--ink:#0b0b0b;--mute:#52514e;--line:#e1e0d9;--a:#2a78d6;--l0:#ebeae5;--l1:#b7d3f6;--l2:#6da7ec;--l3:#2a78d6;--l4:#104281}}
@media(prefers-color-scheme:dark){{:root{{--bg:#0d0d0d;--card:#1a1a19;--ink:#fff;--mute:#c3c2b7;--line:#2c2c2a;--a:#3987e5;--l0:#2c2c2a;--l1:#0d366b;--l2:#1c5cab;--l3:#3987e5;--l4:#9ec5f4}}}}
*{{box-sizing:border-box}}body{{margin:0;background:var(--bg);color:var(--ink);font:14px/1.5 system-ui,sans-serif}}
main{{max-width:980px;margin:auto;padding:32px 16px}}h1{{margin:0;font-size:28px}}h2{{font-size:15px;margin:0 0 12px}}p{{color:var(--mute);margin:4px 0}}
section{{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:18px;margin-top:16px;min-width:0}}
.kpis{{display:grid;grid-template-columns:repeat(auto-fit,minmax(145px,1fr));gap:12px;margin-top:20px}}
.k{{background:var(--card);border:1px solid var(--line);border-radius:10px;padding:14px}}.k b{{display:block;font-size:28px}}.k span{{color:var(--mute)}}
.two{{display:grid;grid-template-columns:repeat(auto-fit,minmax(360px,1fr));gap:0 16px}}@media(max-width:480px){{.two{{grid-template-columns:1fr}}}}
.scroll{{overflow-x:auto}}text,.legend{{fill:var(--mute);color:var(--mute);font-size:11px}}
.l0{{fill:var(--l0);background:var(--l0)}}.l1{{fill:var(--l1);background:var(--l1)}}.l2{{fill:var(--l2);background:var(--l2)}}.l3{{fill:var(--l3);background:var(--l3)}}.l4{{fill:var(--l4);background:var(--l4)}}
.legend i{{display:inline-block;width:11px;height:11px;border-radius:3px;margin:0 2px;vertical-align:-1px}}
.row{{display:grid;grid-template-columns:minmax(100px,38%) 1fr 76px;gap:8px;align-items:center;margin:6px 0}}.row b{{font-weight:500;text-align:right;font-variant-numeric:tabular-nums}}
.t i{{display:block;height:10px;background:var(--a);border-radius:0 4px 4px 0;min-width:2px}}
.hours{{display:flex;gap:2px;height:120px;margin-bottom:18px}}.hours div{{flex:1;display:flex;flex-direction:column;justify-content:flex-end;position:relative}}.hours i{{background:var(--a);border-radius:4px 4px 0 0}}.hours s{{position:absolute;bottom:-18px;text-decoration:none;font-size:11px;color:var(--mute)}}
#tip{{position:fixed;display:none;background:var(--ink);color:var(--bg);padding:4px 8px;border-radius:6px;font-size:12px;pointer-events:none;white-space:nowrap}}
</style></head><body><main>
<h1>Claude usage profile</h1>
<p>AI-assisted software development with Claude Code · {fmt(d0)} to {fmt(d1)}</p>
<div class="kpis">{top}</div>
<section><h2>Daily activity</h2><div class="scroll">{heat}</div>
<div class="legend">Less <i class="l0"></i><i class="l1"></i><i class="l2"></i><i class="l3"></i><i class="l4"></i> More (Claude responses per day)</div></section>
<div class="two">
<section><h2>Commits co-authored with Claude, by month</h2>{bars(cm,"commits")}<p>{S['commits']:,} commits across {S['commitRepos']} repositories, earliest {fmt(dt.date.fromisoformat(S['commitFirst']))}.</p></section>
<section><h2>Languages: file edits made through Claude</h2>{bars(lr,"file edits",lt)}<p>Share of edits to source files in these languages.</p></section>
<section><h2>Models used, by responses</h2>{bars(mr,"responses",S['responses'])}</section>
<section><h2>How Claude was put to work</h2>{bars(cat.most_common(),"tool calls",S['tools'])}<p>{S['tools']:,} tool calls in total.</p></section>
</div>
<section><h2>Prompts by hour of day (local time)</h2><div class="hours">{hours}</div></section>
<section><h2>Scale</h2>{bars([("Cache reads",t['cread']),("Cache writes",t['cwrite']),("Output",t['out']),("New input",t['in'])],"tokens")}
<p>{big(total)} tokens processed, mostly re-read context served from cache. {S['sessions']} sessions, {S['responses']:,} model responses, {S['agents']} subagents launched.</p></section>
<section><h2>Method and limits</h2>
<p>Self-reported. Compiled on {fmt(d1)} from Claude Code session logs on one Windows computer, and from git history in local clones of the author's GitHub repositories.</p>
<p>Not included: claude.ai chats, other computers, and any logs already deleted.</p>
<p>Commits are those with a "Co-Authored-By: Claude" line, counted once each. Active hours add up gaps of 5 minutes or less between log entries, so time when several sessions ran at once counts once. Volume measures activity, not code quality. This is not an Anthropic-issued or verified record.</p></section>
</main><div id="tip"></div>
<script>
const tip=document.getElementById('tip');
addEventListener('pointermove',e=>{{const t=e.target.closest('[data-t]');if(!t){{tip.style.display='none';return}}t.querySelector('title')?.remove();tip.textContent=t.dataset.t;tip.style.display='block';tip.style.left=Math.max(4,Math.min(e.clientX+12,innerWidth-tip.offsetWidth-4))+'px';tip.style.top=(e.clientY+14)+'px'}});
</script></body></html>'''
open(sys.argv[1],'w',encoding='utf-8').write(page)
