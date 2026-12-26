"""Write the release-notes page: releases per app from public GitHub repos, deploy times and usage totals.

Only public, non-fork repositories are read, and only commit subject lines are published.
"""
import sys, os, re, json, glob, base64, subprocess, datetime, tempfile

out = sys.argv[1]
S = json.load(open('stats.json'))
here = os.path.dirname(os.path.abspath(__file__))
store = os.path.expanduser('~/.claude/ai-report')
cache_file = os.path.join(store, 'releases-cache.json')
cache = json.load(open(cache_file)) if os.path.exists(cache_file) else {}

# repository: (app name, logo, Firebase site)
APPS = {
    'Illy-Robotic-Instruments': ('Illy Robotic Instruments', 'illy', 'isocial-e5297'),
    'PlatformManager': ('Platform Manager', 'platformmanager', None),
    'ResiGrid': ('ResiGrid', 'resigrid', 'resigrid-96c9c'),
    'SCREENBUDDY': ('ScreenBuddy', 'screenbuddy', 'screenbuddy'),
    'ECHO-MAPS': ('ECHO-MAPS', 'echomaps', None),
    'coindrop': ('CoinDrop', 'coindrop', None),
    'BuffaloEats': ('Buffalo Eats', 'buffaloeats', 'buffaloeats-d6255'),
    'LaceLens': ('Lace & Lens', None, 'lacelens'),
    'WOWI-FAM': ('WI-FAM', 'wifam', 'wifam-6179a'),
    'SQUADGOALS': ('SquadREN', 'squadren', 'squad-ren-496213'),
    'PalmettoCreditrepair': ('Palmetto Credit Repair', None, 'palmettocreditrepair'),
    'MYCANNA': ('MyCanna', 'mycanna', 'mycanna-b2284'),
    'IR-SAR-VUE': ('IR-SAR-VUE', 'irsarvue', None),
    'discord-crypto-task-payroll-bot': ('Discord Crypto Task Payroll Bot', 'discordbot', None),
    'Peachy-Pals-Playground': ('Peachy Pals Playground', 'peachy', None),
    'SocialPlug': ('SocialPlug', 'socialplug', None),
}
# local folders whose usage belongs to an app but whose git remote does not say so
FOLDERS = {'platform-manager': 'PlatformManager'}

def gh(path, q='.'):
    r = subprocess.run(['gh', 'api', '--paginate', path, '--jq', q], capture_output=True, text=True,
                       encoding='utf-8', errors='replace', check=True)
    return [json.loads(l) for l in r.stdout.splitlines() if l.strip()]

SECRET = re.compile(r'[\w.+-]+@[\w-]+\.[\w.]+|\b(?:AIza|sk-|sk_|gh[pousr]_|xox[bap]-|AKIA)[\w-]{8,}|\b[A-Za-z0-9+/_-]{32,}\b|\+?\d?[ .(-]*\d{3}[ .)-]+\d{3}[ .-]+\d{4}\b')

def clean(t):
    t = re.sub(r'BCBSSC', 'client', t)
    # a bare commit hash is not a secret
    return SECRET.sub(lambda m: m[0][:10] if re.fullmatch(r'[0-9a-f]{40}', m[0]) else '[removed]', t)[:200]

# a page or screen: an HTML file or a file in a page/screen folder
PAGE = re.compile(r'\.html$|(^|/)(pages|views|screens)/[^/]+\.(jsx|tsx|vue|svelte)$|(^|/)app/(.*/)?page\.(jsx|tsx)$')
SKIP = re.compile(r'(^|/)(node_modules|vendor|dist|build|out|tests?|coverage|AIREPORT)/|(^|/)_')

repos = gh('users/illmedicine/repos?per_page=100&type=owner',
           '.[]|select(.private==false and .fork==false)|{name,full:.full_name,pushed:.pushed_at}')
now = datetime.datetime.now(datetime.timezone.utc)
data = {}
for r in repos:
    name, full = r['name'], r['full']
    c = cache.get(name, {})
    fresh = (now - datetime.datetime.fromisoformat(r['pushed'].replace('Z', '+00:00'))).total_seconds() < 172800
    if c.get('pushed') != r['pushed']:
        commits = {}
        for b in gh(f'repos/{full}/branches?per_page=100', '.[].name|{b:.}'):
            try:
                rows = gh(f'repos/{full}/commits?per_page=100&sha=' + b['b'].replace('#', '%23').replace('&', '%26'),
                          '.[]|{h:.sha,t:.commit.author.date,s:(.commit.message|split("\\n")[0]),c:(.commit.message|test("Co-Authored-By: Claude";"i")),m:(.parents|length>1)}')
            except subprocess.CalledProcessError:
                continue
            for x in rows:
                commits[x['h']] = x
        c['commits'] = list(commits.values())
    if c.get('pushed') != r['pushed'] or fresh:
        try:
            r2 = subprocess.run(['gh', 'api', f'repos/{full}/actions/runs?status=success&per_page=100', '--jq',
                                 '.workflow_runs[]|select(.name|test("deploy|hosting|pages";"i"))|{h:.head_sha,t:.updated_at}'],
                                capture_output=True, text=True, check=True)
            runs = dict(c.get('runs', {}))
            for l in r2.stdout.splitlines():
                x = json.loads(l)
                runs[x['h']] = x['t']
            c['runs'] = runs
        except subprocess.CalledProcessError:
            pass
    if c.get('pushed') != r['pushed'] or 'pages' not in c:
        try:
            files = gh(f'repos/{full}/git/trees/HEAD?recursive=1', '.tree[]|select(.type=="blob")|{p:.path}')
            c['pages'] = sum(1 for x in files if PAGE.search(x['p']) and not SKIP.search(x['p']))
        except subprocess.CalledProcessError:
            pass
    c['pushed'] = r['pushed']
    cache[name] = data[name] = c

# latest Firebase Hosting release per site; each new one is kept, so a history builds up
with tempfile.TemporaryDirectory() as tmp:
    open(os.path.join(tmp, 'firebase.json'), 'w').write('{}')
    for name, (_, _, site) in APPS.items():
        if not site or name not in data:
            continue
        try:
            r = subprocess.run(f'firebase hosting:channel:list --site {site} --project {site} --json', shell=True, cwd=tmp,
                               capture_output=True, text=True, encoding='utf-8', errors='replace', timeout=90)
            for ch in json.loads(r.stdout)['result']['channels']:
                if ch['name'].endswith('/live'):
                    rel = ch.get('release') or {}
                    t = rel.get('releaseTime') or ch.get('updateTime')
                    if t:
                        data[name]['hosting'] = sorted(set(data[name].get('hosting', [])) | {t}, reverse=True)
        except Exception as e:
            print('Firebase skipped', site, type(e).__name__)

os.makedirs(store, exist_ok=True)
json.dump(cache, open(cache_file, 'w'))

# usage per app, from local chats: match each project folder to its public repository
usage = {}
public = {n.lower(): n for n in data}
for folder, u in S['perProject'].items():
    repo = FOLDERS.get(folder)
    path = os.path.expanduser('~/Documents/GitHub/' + folder)
    if not repo and folder and os.path.isdir(path):
        url = subprocess.run(['git', '-C', path, 'remote', 'get-url', 'origin'], capture_output=True, text=True).stdout.strip()
        repo = public.get(url.removesuffix('.git').rstrip('/').split('/')[-1].lower())
    if repo in data:
        a = usage.setdefault(repo, dict(prompts=0, tools=0, sessions=0, hours=0))
        for k in a:
            a[k] = round(a[k] + u[k], 1)

def logo(k):
    if not k:
        return None
    with open(os.path.join(here, 'logos', k + '.png'), 'rb') as f:
        return 'data:image/png;base64,' + base64.b64encode(f.read()).decode()

apps = []
for name, c in data.items():
    title, key, _ = APPS.get(name, (name, None, None))
    runs = c.get('runs', {})
    items = sorted(([x['t'], clean(x['s']), x['h'][:10], int(x['c']), runs.get(x['h'], '')]
                    for x in c.get('commits', []) if not x['m'] and x['s'] != 'Refresh Claude usage report'), reverse=True)
    if not items:
        continue
    deploys = sorted(set(runs.values()) | set(c.get('hosting', [])), reverse=True)
    apps.append(dict(name=title, repo=name, logo=logo(key), items=items, deploys=deploys[:50], usage=usage.get(name)))
apps.sort(key=lambda a: max(a['items'][0][0], a['deploys'][0] if a['deploys'] else ''), reverse=True)

totals = dict(prompts=S['prompts'], sessions=S['sessions'], hours=S['hours'], tools=S['tools'],
              linked=sum(u['prompts'] for u in usage.values()))
blob = json.dumps(dict(apps=apps, totals=totals, built=now.isoformat()), separators=(',', ':')).replace('<', '\\u003c')
page = open(os.path.join(here, 'releases.html'), encoding='utf-8').read()
page = page.replace('__LOGO__', logo('illy')).replace('__DATA__', blob)
os.makedirs(os.path.dirname(out), exist_ok=True)
open(out, 'w', encoding='utf-8').write(page)
every = [i for a in apps for i in a['items']]
json.dump(dict(apps=len(apps), releases=len(every), claude=sum(i[3] for i in every),
               deployed=sum(1 for a in apps if a['deploys']),
               pages=sum(data[a['repo']].get('pages', 0) for a in apps),
               paged=sum(1 for a in apps if data[a['repo']].get('pages'))), open('counts.json', 'w'))
print('Releases:', len(apps), 'apps,', sum(len(a['items']) for a in apps), 'entries')
