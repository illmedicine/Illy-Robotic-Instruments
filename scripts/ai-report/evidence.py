"""Add the publicly verifiable section, the evidence labels and the refresh button."""
import sys, os, re, json, time, subprocess, datetime, urllib.parse

p = sys.argv[1]
s = open(p, encoding='utf-8').read()
USER = 'illmedicine'
G = 'https://github.com/' + USER
BASE = f'author:{USER} "Co-Authored-By: Claude"'
# name, live site, repository, show a commit count
FEATURED = [('Illy Robotic Instruments', 'https://www.illyrobotic-ai.com', 'Illy-Robotic-Instruments', True),
            ('Platform Manager', 'https://www.illyrobotic-ai.com/PlatformManager/', 'PlatformManager', True),
            ('ResiGrid', 'https://resigrid-96c9c.web.app', 'ResiGrid', True),
            ('ScreenBuddy', 'https://screenbuddy.web.app', 'SCREENBUDDY', True),
            ('ECHO-MAPS', None, 'ECHO-MAPS', True),
            ('CoinDrop', 'https://coindrop.in', 'coindrop', False)]

# Top of the list: the sum of two ranks, by commit volume (biggest first) and by the last deployment (most recent first)
CACHE = os.path.expanduser('~/.claude/ai-report/releases-cache.json')
def repo_facts(repo):
    try:
        c = json.load(open(CACHE, encoding='utf-8')).get(repo, {})
    except (OSError, ValueError):
        return 0, ''
    deploy = max(list(c.get('hosting', [])) + list((c.get('runs') or {}).values()), default='')
    return len(c.get('commits', [])), deploy
facts = {f[2]: repo_facts(f[2]) for f in FEATURED}
by_commits = sorted(FEATURED, key=lambda f: facts[f[2]][0], reverse=True)
by_recent = sorted(FEATURED, key=lambda f: facts[f[2]][1], reverse=True)
FEATURED = sorted(FEATURED, key=lambda f: by_commits.index(f) + by_recent.index(f))

def count(q):
    r = subprocess.run(['gh', 'api', '-X', 'GET', 'search/commits', '-f', 'q=' + q, '-f', 'per_page=1',
                        '--jq', '.total_count'], capture_output=True, text=True, check=True)
    time.sleep(2)
    return int(r.stdout)

def link(u, t):
    return f'<a href="{u}" target="_blank" rel="noopener">{t}</a>'

def num(q):
    return f'<span data-q="{urllib.parse.quote(q)}">{count(q):,}</span>'

today = datetime.date.today()
today = f'{today:%b} {today.day}, {today.year}'
search = 'https://github.com/search?type=commits&q=' + urllib.parse.quote(BASE)
items = ''
for name, site, repo, counted in FEATURED:
    items += f'<li><b>{name}</b>: ' + (link(site, 'live site') + ' · ' if site else '') + link(f'{G}/{repo}', 'demo code (sample data)' if repo == 'PlatformManager' else 'code')
    if counted:
        items += f' · {num(f"repo:{USER}/{repo} " + BASE)} Claude co-authored commits in GitHub search'
    items += '</li>'
section = (f'<section><h2>Publicly verifiable: check it yourself</h2><p>GitHub: {link(G, USER)}. '
           f'{num(BASE + " is:public")} {link(search, "public commits co-authored with Claude")} appear in GitHub commit search '
           f'(checked <span id="checked">{today}</span>). Live sites show that a project is online; the commit history shows who worked on it.</p>'
           f'<ul>{items}</ul><button id="refresh" type="button">Refresh GitHub figures</button> <span id="msg" role="status"></span></section>\n')
local = ('<h2 style="margin:28px 0 0">Measured from local records</h2><p>Computed by script from Claude Code session logs and local git history, '
         f'last updated {today}. These records are not public, so a reader cannot check them independently.</p>\n')
script = '''<script>
const btn=document.getElementById('refresh'),msg=document.getElementById('msg');
btn.addEventListener('click',async()=>{
 btn.disabled=true;msg.textContent='Checking GitHub…';
 try{
  const els=[...document.querySelectorAll('[data-q]')];
  const counts=await Promise.all(els.map(async e=>{
   const r=await fetch('https://api.github.com/search/commits?per_page=1&q='+e.dataset.q,{headers:{Accept:'application/vnd.github+json'}});
   if(!r.ok)throw new Error(r.status);
   const j=await r.json();if(j.incomplete_results)throw new Error('incomplete');
   return j.total_count;}));
  els.forEach((e,i)=>e.textContent=counts[i].toLocaleString('en-US'));
  document.getElementById('checked').textContent=new Date().toLocaleString('en-US',{dateStyle:'medium',timeStyle:'short'});
  msg.textContent='Updated from GitHub.';
 }catch(e){msg.textContent='GitHub did not answer (it limits how often this can run). Try again in a minute.';}
 btn.disabled=false;
});
</script>'''

def sub(a, b):
    global s
    assert s.count(a) == 1, a
    s = s.replace(a, b)

sub('<div class="kpis">', section + local + '<div class="kpis">')
sub('commits co-authored with Claude</span>', 'Claude co-authored commits in local clones</span>')
sub('<p>Self-reported. Compiled', '<p>Compiled')
sub('</style>', 'a{color:var(--a)}li{margin:6px 0}button{font:inherit;padding:6px 12px;border-radius:6px;border:1px solid var(--line);background:var(--bg);color:var(--ink);cursor:pointer}\n</style>')
sub('</body>', script + '</body>')
st = json.load(open('stats.json'))
sub('</head>', f'<!--stats first={st["first"]} prompts={st["prompts"]}-->\n</head>')
open(p, 'w', encoding='utf-8').write(s)
