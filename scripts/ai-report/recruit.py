"""Recruiter view: standout highlights, app/page/release meters, role fit, LinkedIn and resume buttons, theme."""
import sys, os, json
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))  # -I leaves the script folder off the path
from roles import ROLES, SOURCES

p = sys.argv[1]
s = open(p, encoding='utf-8').read()
C = json.load(open('counts.json'))
S = json.load(open('stats.json'))
root = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

def sub(a, b):
    global s
    assert s.count(a) == 1, a
    s = s.replace(a, b)

# ---- LinkedIn and resume buttons
IN = ('<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><rect width="24" height="24" rx="4" fill="#0a66c2"/>'
      '<path fill="#fff" d="M5 9.5h2.9V19H5zM6.45 5a1.7 1.7 0 1 1 0 3.4 1.7 1.7 0 0 1 0-3.4zM10 9.5h2.8v1.3c.4-.8 1.4-1.55 2.9-1.55 3 0 3.5 1.95 3.5 4.5V19h-2.9v-4.7c0-1.1 0-2.5-1.55-2.5s-1.8 1.2-1.8 2.45V19H10z"/></svg>')
P, Co = 'https://www.linkedin.com/in/demarkus-wilson-7701a818/', 'https://www.linkedin.com/company/111287499'
def btn(u, t, extra=''):
    return f'<a class="btn" href="{u}" target="_blank" rel="noopener"{extra}>{t}</a>'
resume = next((f'resume.{x}' for x in ('pdf', 'docx') if os.path.exists(os.path.join(root, 'site-next/public/AIREPORT', 'resume.' + x))), None)
resume_btn = (f'<a class="btn gold" href="/AIREPORT/{resume}" download="DeMarkus-Wilson-resume.{resume.split(".")[1]}">&#11015; Download résumé</a>'
              if resume else '')  # no button until a resume file is added
start = s.index('<p><a href="' + P)
end = s.index('</p>', start) + 4
s = s[:start] + f'<div class="btns">{btn(P, IN + " LinkedIn profile")}{btn(Co, IN + " Company page")}{resume_btn}<a class="btn" href="#rolefit">Role fit</a></div>' + s[end:]

# ---- what sets him apart: each line tied to a figure on this page or labelled self-reported
stand = [
    ('&#128640;', 'Ships to real stores', '6 + 1', 'Google Play apps and a Microsoft Store product, plus live websites.'),
    ('&#9889;', 'Idea to deployed, fast', '&lt;2 hrs', 'First commit to automated deploy on the three newest projects checked.'),
    ('&#127912;', 'Range and creativity', f'{C["apps"]}', 'public app repositories: sensing, AR, AI companions, freight, property, food and more.'),
    ('&#9729;', 'Cloud depth', '113', 'Cloud Functions across 12 Firebase projects, plus Azure and Microsoft 365 work.'),
    ('&#127963;', 'Enterprise seasoning', '20 yrs', 'Architecture and delivery roles since 2006, including banking (self-reported).'),
    ('&#129302;', 'AI-native workflow', f'{S["tools"] / 1000:,.0f}K', f'agent tool calls from {S["prompts"]:,} prompts across {len(S["models"])} Claude model versions.'),
]
standout = ('<section class="stand"><h2>What sets DeMarkus apart</h2><p class="lede">An architect with enterprise history who still ships, quickly, across web, mobile and cloud.</p><div class="cards">'
            + ''.join(f'<div class="card"><span class="ico" aria-hidden="true">{i}</span><h3>{t}</h3><b>{n}</b><p>{x}</p></div>' for i, t, n, x in stand)
            + '</div></section>\n')
sub('<section class="reportcard">', standout + '<section class="reportcard">')

# ---- apps, pages, releases
def meter(label, n, part, of, note):
    return (f'<div class="bench"><div><b>{label}: {n:,}</b><span>{note}</span></div>'
            f'<div class="range fill" role="img" aria-label="{part:,} of {of:,}"><i style="width:{part / of:.0%}"></i></div></div>')
meters = ('<h3 class="sub">Apps, pages and releases</h3>'
          + meter('Public apps', C['apps'], C['deployed'], C['apps'], f'{C["deployed"]} of them ({C["deployed"] / C["apps"]:.0%}) have a recorded deployment')
          + meter('Pages and screens', C['pages'], C['paged'], C['apps'], f'HTML and page files in public repos; {C["paged"]} of {C["apps"]} apps have at least one')
          + meter('Releases', C['releases'], C['claude'], C['releases'], f'commits; {C["claude"]:,} ({C["claude"] / C["releases"]:.0%}) co-authored with Claude')
          + '<p>No published figure exists for apps, pages or releases per Claude user, so these bars show proportions of his own work, not a ranking.</p>')
sub('and a cache write as 1.25.</p>', 'and a cache write as 1.25.</p>' + meters)

# ---- role fit
BANDS = [(85, 'Strong candidate choice'), (75, 'Good fit for this role'), (65, 'Worth contacting'), (55, 'Possible fit, check the gaps'), (0, 'Likely mismatch with career direction')]
data = [dict(t=t, f=f, n=n, v=next(v for m, v in BANDS if n >= m), i=i) for t, f, n, i in ROLES]
assert len(data) >= 50
blob = json.dumps(dict(roles=data, src=SOURCES), separators=(',', ':')).replace('<', '\\u003c')
rolefit = (f'<section id="rolefit"><h2>Role fit for recruiters: {len(data)} titles</h2>'
           '<p>Claude\'s estimate on Dec 26, 2026 of how well the evidence on this page and the self-reported history suit each title. It is an opinion, '
           'not a hiring test. Source links show what employers typically ask; those sites did not rate DeMarkus.</p>'
           '<div class="btns left"><input id="rq" type="search" placeholder="Search a title" aria-label="Search a title">'
           '<button type="button" id="rnow">Show a match</button><button type="button" id="rpause" aria-pressed="false">Pause popups</button></div>'
           '<div id="rgrid" class="roles"></div><button type="button" id="rmore">Show all titles</button></section>\n'
           '<aside id="toast" role="status" aria-live="polite" hidden></aside>\n'
           f'<script type="application/json" id="roledata">{blob}</script>\n')
sub('<section><h2>Publicly verifiable', rolefit + '<section><h2>Publicly verifiable')

js = '''<script>
(()=>{
const D=JSON.parse(document.getElementById('roledata').textContent),$=id=>document.getElementById(id);
const el=(t,c,x)=>{const e=document.createElement(t);if(c)e.className=c;if(x!=null)e.textContent=x;return e};
const gauge=n=>{const a=Math.PI*(1-n/100),id='g'+Math.random().toString(36).slice(2);const d=document.createElement('div');d.className='gauge';
d.innerHTML=`<svg viewBox="0 0 120 70" role="img" aria-label="Fit ${n} out of 100"><defs><linearGradient id="${id}"><stop offset="0" stop-color="#ff4d6d"/><stop offset=".35" stop-color="#ffb02e"/><stop offset=".65" stop-color="#46d369"/><stop offset="1" stop-color="#2fb7ff"/></linearGradient></defs><path d="M10 60A50 50 0 0 1 110 60" fill="none" stroke="url(#${id})" stroke-width="12" stroke-linecap="round"/><path d="M60 60L${60+40*Math.cos(a)} ${60-40*Math.sin(a)}" stroke="currentColor" stroke-width="3" stroke-linecap="round"/><circle cx="60" cy="60" r="5" fill="currentColor"/></svg><b>${n}</b>`;return d};
const card=r=>{const d=el('div','role-card'),[name,url]=D.src[r.f];const a=el('a','',name);a.href=url;a.target='_blank';a.rel='noopener';
d.append(el('h3','',r.t),gauge(r.n),el('strong',r.n>=75?'hi':r.n>=55?'mid':'lo',r.v),el('p','',r.i),a);return d};
let all=false;
function draw(){const q=$('rq').value.trim().toLowerCase();let list=D.roles.filter(r=>r.t.toLowerCase().includes(q));
if(!q&&!all)list=[...list].sort((a,b)=>b.n-a.n).slice(0,8);$('rgrid').replaceChildren(...list.map(card));if(!list.length)$('rgrid').textContent='No title matches.';$('rmore').hidden=!!q;$('rmore').textContent=all?'Show top matches only':`Show all ${D.roles.length} titles`}
$('rq').oninput=draw;$('rmore').onclick=()=>{all=!all;draw()};draw();
let i=0,timer,paused=false,hide;const t=$('toast');
function pop(){const r=D.roles[i++%D.roles.length];t.replaceChildren();const x=el('button','x','\u00d7');x.type='button';x.setAttribute('aria-label','Close');x.onclick=()=>t.hidden=true;
t.append(x,el('small','','Hiring for this title?'),card(r));const off=el('button','link','Stop popups');off.type='button';off.onclick=()=>{setPause(true);t.hidden=true};t.append(off);t.hidden=false;expire()}
function expire(){clearTimeout(hide);hide=setTimeout(()=>{if(t.matches(':hover,:focus-within'))expire();else t.hidden=true},15000)}
function start(){clearInterval(timer);timer=setInterval(()=>{if(!paused&&!document.hidden&&!t.matches(':hover,:focus-within'))pop()},60000)}
function setPause(v){paused=v;$('rpause').textContent=v?'Resume popups':'Pause popups';$('rpause').setAttribute('aria-pressed',v)}
$('rpause').onclick=()=>{setPause(!paused);if(paused)t.hidden=true};$('rnow').onclick=()=>{pop();start()};
setTimeout(()=>{if(!paused){pop();start()}},12000);
})();
</script>'''
sub('</body>', js + '</body>')

css = '''
:root{--g:linear-gradient(90deg,#2fb7ff,#7c5cff,#ff5ca8)}
body{background:radial-gradient(900px 500px at 10% -5%,rgba(47,183,255,.22),transparent 70%),radial-gradient(800px 500px at 95% 8%,rgba(255,92,168,.18),transparent 70%),radial-gradient(900px 700px at 50% 60%,rgba(124,92,255,.10),transparent 70%),var(--bg);background-attachment:fixed}
.hero{background:linear-gradient(125deg,#081436,#173b8f 45%,#5b2fa8 75%,#a1316f);box-shadow:0 18px 50px rgba(91,47,168,.35)}
.hero h1{font-size:clamp(34px,7vw,56px);letter-spacing:-.02em}.eyebrow{font-weight:700;font-size:14px}
section{position:relative;border-radius:18px!important;overflow:hidden}section::before{content:"";position:absolute;left:0;right:0;top:0;height:3px;background:var(--g)}
section h2{font-size:21px;letter-spacing:-.01em}.sub{margin:22px 0 0}
.btns{display:flex;flex-wrap:wrap;gap:10px;margin-top:14px;justify-content:flex-start}.btn{display:inline-flex;align-items:center;gap:8px;background:#fff;color:#0c1a2e!important;font-weight:700;border-radius:999px;padding:10px 16px;text-decoration:none;box-shadow:0 4px 14px rgba(0,0,0,.25)}.btn.gold{background:#ffd166}.btn:hover{transform:translateY(-2px)}
.stand .lede{font-size:18px}.stand .card{border:1px solid var(--line);border-top:4px solid #7c5cff;background:linear-gradient(160deg,rgba(124,92,255,.14),transparent)}.stand .card b{display:block;font-size:40px;line-height:1.15;background:var(--g);-webkit-background-clip:text;background-clip:text;color:transparent}.ico{font-size:26px}
.range.fill i{left:0;background:var(--g);border-radius:7px}
.roles{display:grid;grid-template-columns:repeat(auto-fill,minmax(230px,1fr));gap:12px;margin:14px 0}
.role-card{border:1px solid var(--line);border-radius:14px;padding:12px;text-align:center;background:var(--card);color:var(--ink)}.role-card h3{font-size:14px;margin:0 0 4px}.role-card p{font-size:13px;margin:6px 0}.role-card a{font-size:12px}
.gauge{position:relative;width:150px;margin:auto}.gauge b{display:block;font-size:26px;line-height:1.1}.gauge svg{width:100%;display:block}
.role-card strong{display:block;font-size:13px}.hi{color:#1fa75a}.mid{color:#c98400}.lo{color:#e0435c}
#rq{font:inherit;padding:9px 12px;border-radius:8px;border:1px solid var(--line);background:var(--card);color:var(--ink);min-width:200px}
#toast{position:fixed;left:14px;bottom:14px;z-index:30;width:290px;max-width:calc(100vw - 28px);max-height:calc(100vh - 28px);overflow:auto;background:var(--card);color:var(--ink);border:2px solid #7c5cff;border-radius:18px;padding:12px;box-shadow:0 18px 50px rgba(0,0,0,.4);animation:rise .5s ease}
#toast[hidden]{display:none}#toast .role-card{border:0;padding:0}#toast .x{position:absolute;right:8px;top:6px}#toast .link{border:0;background:none;text-decoration:underline;font-size:12px;width:100%}
@keyframes rise{from{opacity:0;transform:translateY(20px)}}@media(prefers-reduced-motion:reduce){#toast{animation:none}}
</style>'''
sub('</style>', css)
open(p, 'w', encoding='utf-8').write(s)
