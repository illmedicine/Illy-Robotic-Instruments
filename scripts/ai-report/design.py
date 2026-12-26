"""Name, floating logo, product logos, architect insights, comparisons and styling."""
import sys, json, base64, os, datetime

p = sys.argv[1]
s = open(p, encoding='utf-8').read()
S = json.load(open('stats.json'))
here = os.path.dirname(os.path.abspath(__file__))
HOME = 'https://www.illyrobotic-ai.com/'

def sub(a, b):
    global s
    assert s.count(a) == 1, a
    s = s.replace(a, b)

def logo(n):
    with open(os.path.join(here, 'logos', n + '.png'), 'rb') as f:
        return 'data:image/png;base64,' + base64.b64encode(f.read()).decode()

# ---- header
d = lambda k: datetime.date.fromisoformat(S[k])
span = (d('last') - d('first')).days + 1
sub('<title>Claude usage profile</title>', '<title>DeMarkus Wilson · Claude usage profile</title>')
start = s.index('<h1>')
end = s.index('</p>', start) + 4
sub(s[start:end], f'''<header class="hero"><p class="eyebrow">Claude usage profile</p><h1>DeMarkus Wilson</h1>
<p class="role">Founder, <a href="{HOME}">Illy Robotic Instruments</a></p>
<p>AI-assisted software development with Claude Code · {d('first'):%b} {d('first').day}, {d('first').year} to {d('last'):%b} {d('last').day}, {d('last').year}</p></header>''')
sub('<main>', f'<a class="float" href="{HOME}" aria-label="Illy Robotic Instruments home"><img src="{logo("illy")}" alt="Illy Robotic Instruments"></a>\n<main>')

# ---- product logos on the featured list
for name, key in (('Illy Robotic Instruments', 'illy'), ('ResiGrid', 'resigrid'), ('Platform Manager', 'platformmanager'), ('ScreenBuddy', 'screenbuddy'),
                  ('ECHO-MAPS', 'echomaps'), ('CoinDrop', 'coindrop')):
    sub(f'<li><b>{name}</b>: ', f'<li><img src="{logo(key)}" alt="{name} logo"><b>{name}</b><br>')

# ---- insights for AI architect roles, each tied to a figure
tools = dict(S['toolTop'])
browser = sum(v for k, v in tools.items() if any(x in k for x in ('Browser', 'chrome', 'Preview', 'computer-use')))
integrations = sum(1 for k in tools if k.startswith('mcp__'))
ext = dict(S['ext'])
e = lambda *x: sum(ext.get(i, 0) for i in x)
models = [m for m, _ in S['models']]
families = [f for f in ('haiku', 'sonnet', 'opus', 'fable') if any(f in m for m in models)]
cards = [
    ('Multi-model practice', f'{len(models)}', 'Claude model versions used',
     f'Spread across the {", ".join(f.title() for f in families)} families, so model choice is hands-on experience.'),
    ('Delegation to agents', f'{S["tools"] / S["prompts"]:.0f}', 'tool calls per prompt',
     f'{S["tools"]:,} tool calls from {S["prompts"]:,} prompts, with {S["agents"]} subagents launched.'),
    ('Integration surface', f'{integrations}', 'distinct connector (MCP) tools called',
     'Claude was wired into browsers, desktop apps and outside services, not used only as a chat window.'),
    ('Verification in the loop', f'{browser:,}', 'browser and desktop tool calls',
     'Work was opened, clicked and inspected in running apps.'),
    ('Across the stack', f'{e(".js", ".jsx", ".ts", ".tsx", ".html", ".css"):,}', 'web file edits',
     f'Plus {e(".py"):,} Python, {e(".kt", ".kts", ".gradle"):,} Kotlin and Gradle, {e(".cs", ".csproj"):,} C#, '
     f'{e(".c", ".cpp", ".h"):,} C and C++, and {e(".rules"):,} security rule edits.'),
    ('Sustained use', f'{S["activeDays"] / span:.0%}', 'of days active',
     f'{S["activeDays"]} of {span} days, across {S["projects"]} projects.'),
]
grid = ''.join(f'<div class="card"><h3>{t}</h3><b>{n}</b> <span>{u}</span><p>{x}</p></div>' for t, n, u, x in cards)
insights = (f'<section class="insights"><h2>AI insights for employers hiring an AI architect</h2>'
            f'<p>Written by Claude from the local records below. They show breadth and volume of practice; to judge design quality, read the public code above.</p>'
            f'<div class="cards">{grid}</div></section>\n')

# ---- comparison with published figures (read Dec 25, 2026)
SRC = 'https://www.claudeusage.com/guides/claude-code-usage-statistics'
t = S['tok']
weighted = (t['in'] + t['out'] + 0.10 * t['cread'] + 1.25 * t['cwrite']) / 1e9

def bar(title, mine, lo, med, hi, fmt):
    top = max(mine, hi) * 1.15
    pos = lambda v: f'{v / top * 100:.1f}%'
    return (f'<div class="bench"><div><b>{title}</b><span>You: {fmt(mine)} · median {fmt(med)} · middle half {fmt(lo)} to {fmt(hi)}</span></div>'
            f'<div class="range" role="img" aria-label="{title}: {fmt(mine)}, median {fmt(med)}">'
            f'<i style="left:{pos(lo)};width:calc({pos(hi)} - {pos(lo)})"></i><u style="left:{pos(med)}"></u><em style="left:{pos(mine)}"></em></div></div>')

bench = ('<section><h2>Compared with other Claude Code users</h2>'
         + bar('Active hours', S['hours10'], 78, 184, 276, lambda v: f'{v:,.0f}').replace('You:', 'DeMarkus:')
         + bar('Weighted tokens', weighted, 0.30, 1.06, 2.96, lambda v: f'{v:.2f}B').replace('You:', 'DeMarkus:')
         + f'<p class="key"><i></i> middle half <u></u> median <em></em> DeMarkus</p>'
         f'<p>Benchmark: <a href="{SRC}">29 public claudeusage profiles</a>, measured Dec 18, 2026. They are self-selected and lean toward heavy users, '
         'so this is not a ranking of all Claude users. Measured the same way here: active hours add up gaps under 10 minutes (so they differ from the figure below), '
         'and a cache read counts as 0.10 token and a cache write as 1.25.</p></section>\n')

sub('<h2 style="margin:28px 0 0">Measured from local records</h2>', insights + bench + '<h2 style="margin:28px 0 0">Measured from local records</h2>')

# ---- industry focus: purpose from each app's own site or README; commits and live status measured now
import subprocess, urllib.request

def commits(repo):
    path = os.path.expanduser('~/Documents/GitHub/' + repo)
    if not os.path.isdir(path):
        return 0
    r = subprocess.run(['git', '-C', path, 'log', '--all', '-i', '--grep=Co-Authored-By: Claude', '--format=%H'],
                       capture_output=True, text=True)
    return len(r.stdout.split())

def live(url):
    try:
        with urllib.request.urlopen(url, timeout=15) as r:
            body = r.read(5000).decode('utf-8', 'replace')
        return not any(x in body for x in ('Site Not Found', '404 Not Found', '503 Service'))
    except Exception:
        return False

# sector: [(app, repository, live url or None, purpose)]
SECTORS = [
    ('Enterprise IT and AI governance', [
        ('Platform Manager', 'platform-manager', HOME + 'PlatformManager/', 'Administration dashboard for Microsoft 365, Power Platform and Copilot: licences, usage, governance and risk.')]),
    ('Property and local commerce', [
        ('ResiGrid', 'ResiGrid', 'https://resigrid-96c9c.web.app', 'Property management automation suite.'),
        ('Buffalo Eats', 'BuffaloEats', 'https://buffaloeats-d6255.web.app', 'Homemade meals from Buffalo home chefs.')]),
    ('IoT and sensing', [
        ('ECHO-MAPS', 'ECHO-MAPS', None, 'Privacy-first environmental digital twin using WiFi signal sensing instead of cameras.')]),
    ('Consumer, AR and social', [
        ('ScreenBuddy', 'SCREENBUDDY', 'https://screenbuddy.web.app', 'Turns a short video into an animated character that lives on your phone.'),
        ('Lace & Lens', 'LaceLens', 'https://lacelens.web.app', 'Augmented reality try-on for lace front wigs.'),
        ('WI-FAM', 'WOWI-FAM', 'https://wifam-6179a.web.app', 'Private family social network with a family tree graph.'),
        ('CoinDrop', 'coindrop', 'https://coindrop.in', 'Rewards for engaging with social media content, paid in Solana.')]),
    ('Logistics', [
        ('SquadREN', 'SQUADGOALS', 'https://squad-ren-496213.web.app', 'Freight marketplace where independent truck drivers sell open trailer space.')]),
    ('Financial services', [
        ('Palmetto Credit Repair', 'PalmettoCreditrepair', 'https://palmettocreditrepair.web.app', 'Client portal and specialist back office for credit repair.')]),
    ('Health and wellness', [
        ('MyCanna', 'MYCANNA', 'https://mycanna-b2284.web.app', 'Builds a personal cannabis profile to match people with products.')]),
]
blocks, apps, online = '', 0, 0
for sector, items in SECTORS:
    rows = ''
    for name, repo, url, purpose in items:
        up = bool(url) and live(url)
        n = commits(repo)
        apps += 1
        online += up
        title = f'<a href="{url}" target="_blank" rel="noopener">{name}</a>' if up else name
        tags = ('<span class="tag on">Live</span>' if up else '') + (f'<span class="tag">{n:,} Claude commits</span>' if n else '')
        rows += f'<div class="app"><b>{title}</b><p>{purpose}</p>{tags}</div>'
    blocks += f'<div class="sector"><h3>{sector}</h3>{rows}</div>'
industry = (f'<section><h2>Industry focus: {apps} apps across {len(SECTORS)} sectors</h2>'
            f'<p>{online} answered as live when this page was built. Purposes come from each app\'s site or code. Commit counts are from local clones. '
            f'These show what was built; they are not user or revenue figures.</p><div class="sectors">{blocks}</div></section>\n')
sub('<section class="insights">', industry + '<section class="insights">')

css = '''
body{background:radial-gradient(1200px 420px at 50% -80px,rgba(42,120,214,.20),transparent),var(--bg)}
.hero{background:linear-gradient(135deg,#0b1f4d,#1c5cab 60%,#4a3a9a);color:#fff;border-radius:16px;padding:28px}
.hero p,.hero a{color:#fff}.hero h1{font-size:40px;line-height:1.15}.eyebrow{text-transform:uppercase;letter-spacing:.14em;font-size:12px;margin:0;opacity:.85}.role{font-size:18px;font-weight:600}
.float{position:fixed;right:14px;top:14px;z-index:20;animation:float 4s ease-in-out infinite}.float img{width:112px;display:block;filter:drop-shadow(0 10px 18px rgba(15,95,184,.45))}
@keyframes float{50%{transform:translateY(-9px)}}@media(prefers-reduced-motion:reduce){.float{animation:none}}
@media(max-width:1240px){.float{top:auto;bottom:12px;right:10px}.float img{width:76px}main{padding-bottom:110px}}
section,.k{box-shadow:0 2px 14px rgba(12,26,46,.07)}.k{border-top:4px solid var(--a)}
ul{list-style:none;padding:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:10px}
li{border:1px solid var(--line);border-radius:10px;padding:12px;margin:0;min-height:88px}li img{float:left;width:60px;height:60px;object-fit:contain;margin-right:12px}
.cards{display:grid;grid-template-columns:repeat(auto-fit,minmax(250px,1fr));gap:12px;margin-top:12px}
.card{border:1px solid var(--line);border-left:4px solid var(--a);border-radius:10px;padding:14px}.card h3{margin:0 0 6px;font-size:13px;text-transform:uppercase;letter-spacing:.06em;color:var(--mute)}.card b{font-size:30px}
.bench{margin:16px 0}.bench span{display:block;color:var(--mute)}
.range{position:relative;height:14px;background:var(--l0);border-radius:7px;margin-top:8px}
.range i{position:absolute;top:0;bottom:0;background:var(--l1)}.range u{position:absolute;top:-2px;bottom:-2px;width:3px;background:var(--mute)}
.range em,.key em{position:absolute;top:-3px;width:20px;height:20px;margin-left:-10px;border-radius:50%;background:var(--a);border:3px solid var(--card)}
.key i,.key u,.key em{display:inline-block;vertical-align:middle;margin:0 4px 0 10px}.key i{width:18px;height:10px;background:var(--l1)}.key u{width:3px;height:14px;background:var(--mute)}.key em{position:static;width:12px;height:12px;border:0}

.sectors{display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:12px;margin-top:14px}
.sector{border-radius:12px;padding:14px;background:linear-gradient(160deg,rgba(42,120,214,.12),rgba(74,58,154,.06));border:1px solid var(--line)}
.sector h3{margin:0 0 8px;font-size:14px}.app{background:var(--card);border-radius:8px;padding:10px;margin-top:8px}.app p{margin:2px 0 6px;font-size:13px}
.tag{display:inline-block;font-size:11px;border:1px solid var(--line);border-radius:99px;padding:1px 8px;margin-right:4px;color:var(--mute)}.tag.on{border-color:#1f8a4c;color:#1f8a4c}
.card,li,.app{transition:transform .2s}.card:hover,li:hover,.app:hover{transform:translateY(-3px)}
</style>'''
sub('</style>', css)
open(p, 'w', encoding='utf-8').write(s)

# ---- report card: Claude's judgement on a written rubric. It is dated and does not change on refresh.
CARD = [  # area, points, out of, basis
    ('Shipping', 18, 20, '10 of 11 listed apps loaded as live sites.'),
    ('Breadth', 14, 15, 'Web, Android, Python, C#, C and C++, and Firebase rules; apps in 7 sectors.'),
    ('AI-assisted workflow', 17, 20, '12 Claude model versions, subagents, over 100 connector tools and heavy testing in running apps.'),
    ('Consistency', 8, 10, 'Active on about 65% of days since June 20, with a quiet September.'),
    ('Engineering practices', 13, 25, 'Across 12 repositories checked: automated tests in 4, CI workflows in 7, written docs in 10.'),
    ('Outside validation', 3, 10, 'Public code and live sites can be checked, but no user, revenue, review or reference data was assessed.'),
]
total = sum(c[1] for c in CARD)
assert sum(c[2] for c in CARD) == 100
rows = ''.join(f'<div class="score-row"><b>{a}</b><span>{n} / {m}</span><div class="t"><i style="width:{n / m:.0%}"></i></div><p>{why}</p></div>'
               for a, n, m, why in CARD)
card = (f'<section class="reportcard"><div class="dial" style="--p:{total}" role="img" aria-label="Score {total} out of 100"><div><b>{total}</b><span>out of 100</span></div></div>'
        f'<div><h2>Claude\'s report card</h2><p><strong>Strong builder who ships widely; testing and outside validation are the main gaps.</strong></p>'
        '<p>Assessed by Claude (AI) on Dec 25, 2026 from usage records, repository contents and live sites. It is a judgement on the rubric below, '
        'not a test, a ranking or an Anthropic certification. Code was not reviewed line by line. '
        f'Usage figures and releases below sync automatically (last {datetime.datetime.now():%b %d, %Y %H:%M}); the score keeps its assessment date.</p>'
        '<a class="go" href="/AIREPORT/releases/">Search feature releases by app &rarr;</a></div>'
        f'<div class="score-rows">{rows}</div></section>\n')
sub('<section><h2>Publicly verifiable', card + '<section><h2>Publicly verifiable')
sub('</style>', '''.reportcard{display:grid;grid-template-columns:auto 1fr;gap:20px;align-items:center;border:2px solid var(--a)}
.go{display:inline-block;background:var(--a);color:#fff!important;font-weight:600;border-radius:8px;padding:10px 16px;text-decoration:none}
.dial{width:160px;height:160px;border-radius:50%;background:conic-gradient(var(--a) calc(var(--p)*1%),var(--l0) 0);display:grid;place-items:center}
.dial>div{width:126px;height:126px;border-radius:50%;background:var(--card);display:flex;flex-direction:column;align-items:center;justify-content:center}
.dial b{font-size:46px;line-height:1}.dial span{font-size:12px;color:var(--mute)}.reportcard h2{font-size:22px;margin:0}
.score-rows{grid-column:1/-1;display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px}
.score-row{display:grid;grid-template-columns:1fr auto;align-content:start}.score-row .t{grid-column:1/-1;background:var(--l0);border-radius:4px;margin-top:4px}.score-row p{grid-column:1/-1;font-size:13px}
@media(max-width:560px){.reportcard{grid-template-columns:1fr;justify-items:center}}
</style>''')
open(p, 'w', encoding='utf-8').write(s)
