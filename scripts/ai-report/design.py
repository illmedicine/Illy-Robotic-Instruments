"""Name, floating logo, product logos, architect insights, comparisons and styling."""
import sys, json, base64, os, datetime, re, html

p = sys.argv[1]
s = open(p, encoding='utf-8').read()
S = json.load(open('stats.json'))
here = os.path.dirname(os.path.abspath(__file__))
HOME = 'https://www.illyrobotic-ai.com/'

def sub(a, b):
    global s
    assert s.count(a) == 1, a
    s = s.replace(a, b)

SPIN = {'echomaps', 'platformmanager'}  # the rotating marks, drawn as SVG files
def logo(n):
    # served as a file beside the page, so the page itself stays light
    return f'/AIREPORT/logos/{n}.svg' if os.path.exists(os.path.join(here, 'logos', n + '.svg')) else f'/AIREPORT/logos/{n}.png'

# ---- header
d = lambda k: datetime.date.fromisoformat(S[k])
span = (d('last') - d('first')).days + 1
sub('<title>Claude usage profile</title>', '<title>Claude AI Report Card: DeMarkus Wilson, AI Engineer | Illy Robotic Instruments</title>\n<meta name="description" content="Claude AI report card for DeMarkus Wilson, AI engineer and founder of Illy Robotic Instruments: Claude Code activity, shipped apps and releases, with evidence and role fit.">\n<meta name="keywords" content="Claude AI report, Claude AI report card, Claude Code report, AI engineer report card, DeMarkus Wilson, Illy Robotic Instruments, AI engineer, AI architect">\n<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1">\n<link rel="canonical" href="https://www.illyrobotic-ai.com/AIREPORT/">\n<meta property="og:type" content="website">\n<meta property="og:site_name" content="Illy Robotic Instruments">\n<meta property="og:title" content="Claude AI Report Card: DeMarkus Wilson, AI Engineer">\n<meta property="og:description" content="Claude AI report card for DeMarkus Wilson, AI engineer and founder of Illy Robotic Instruments: Claude Code activity, shipped apps and releases, with evidence and role fit.">\n<meta property="og:url" content="https://www.illyrobotic-ai.com/AIREPORT/">\n<meta property="og:image" content="https://www.illyrobotic-ai.com/assets/hero/illy-instruments.png">\n<meta name="twitter:card" content="summary_large_image">\n<script type="application/ld+json">{"@context": "https://schema.org", "@type": "ProfilePage", "name": "Claude AI Report Card: DeMarkus Wilson, AI Engineer", "description": "Claude AI report card for DeMarkus Wilson: Claude Code activity, shipped apps and releases, with evidence and role fit.", "url": "https://www.illyrobotic-ai.com/AIREPORT/", "isPartOf": {"@type": "WebSite", "@id": "https://www.illyrobotic-ai.com/#website"}, "mainEntity": {"@type": "Person", "@id": "https://www.illyrobotic-ai.com/founder-insights/#person", "name": "DeMarkus Wilson", "jobTitle": "Founder, AI Engineer", "knowsAbout": ["Claude Code", "Claude AI", "AI-assisted software development", "AI architecture"], "worksFor": {"@type": "Organization", "@id": "https://www.illyrobotic-ai.com/#organization", "name": "Illy Robotic Instruments"}, "sameAs": ["https://www.linkedin.com/in/demarkus-wilson-7701a818/", "https://github.com/illmedicine"]}}</script>')
start = s.index('<h1>')
end = s.index('</p>', start) + 4
sub(s[start:end], f'''<header class="hero"><p class="eyebrow">Claude AI Report Card · AI Engineer</p><h1>DeMarkus Wilson</h1>
<p class="role">Founder, <a href="{HOME}">Illy Robotic Instruments</a></p>
<p><a href="https://www.linkedin.com/in/demarkus-wilson-7701a818/" target="_blank" rel="noopener">LinkedIn profile</a> · <a href="https://www.linkedin.com/company/111287499" target="_blank" rel="noopener">Company on LinkedIn</a></p>
<p>AI-assisted software development with Claude Code · {d('first'):%b} {d('first').day}, {d('first').year} to {d('last'):%b} {d('last').day}, {d('last').year}</p></header>''')
sub('<main>', f'<a class="float" href="{HOME}" aria-label="Illy Robotic Instruments home"><img src="{logo("illy")}" alt="Illy Robotic Instruments"></a>\n<main>')

# ---- product logos on the featured list
for name, key in (('Illy Robotic Instruments', 'illy'), ('ResiGrid', 'resigrid'), ('Platform Manager', 'platformmanager'), ('Assist MEIA', 'screenbuddy'),
                  ('ECHO-MAPS', 'echomaps'), ('CoinDrop', 'coindrop')):
    sub(f'<li><b>{name}</b>: ', f'<li><img src="{logo(key)}" alt="{name} logo"{" class=\"spin\"" if key in SPIN else ""}><b>{name}</b><br>')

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
         + f'<p><b>Input and output:</b> {t["out"] / 1e6:,.1f}M tokens written by Claude, {(t["in"] + t["cwrite"]) / 1e6:,.0f}M new input and '
         f'{t["cread"] / 1e9:,.2f}B re-read from cache ({t["cread"] / (t["cread"] + t["cwrite"] + t["in"]):.0%} of all input). '
         f'<b>Velocity:</b> {t["out"] / S["hours10"] / 1e3:,.0f}K output tokens and {S["commits"] / S["hours10"]:.1f} Claude co-authored commits per active hour. '
         f'<b>Efficiency:</b> {weighted * 1000 / S["hours10"]:.1f}M weighted tokens per active hour, against {1.06 * 1000 / 184:.1f}M from the group\'s two medians. '
         'Lower means leaner use, which is not by itself better work. The benchmark publishes no input, output or commit figures to compare.</p>'
         f'<p class="key"><i></i> middle half <u></u> median <em></em> DeMarkus</p>'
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
        ('Platform Manager', 'platform-manager', HOME + 'PlatformManager/', 'Administration dashboard for Microsoft 365, Power Platform and Copilot: licences, usage, governance and risk. 1,400 users at an enterprise customer (name withheld; self-reported).')]),
    ('Property and local commerce', [
        ('ResiGrid', 'ResiGrid', 'https://resigrid-96c9c.web.app', 'Property management automation suite.'),
        ('Buffalo Eats', 'BuffaloEats', 'https://buffaloeats-d6255.web.app', 'Homemade meals from Buffalo home chefs.')]),
    ('IoT and sensing', [
        ('ECHO-MAPS', 'ECHO-MAPS', None, 'Privacy-first environmental digital twin using WiFi signal sensing instead of cameras.')]),
    ('Consumer, AR and social', [
        ('Assist MEIA', 'SCREENBUDDY', 'https://screenbuddy.web.app', 'Turns a short video into an animated character that lives on your phone.'),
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
            f'These show what was built. Apart from the self-reported Platform Manager count, they are not user or revenue figures.</p><div class="sectors">{blocks}</div></section>\n')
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
    ('Shipping and distribution', 14, 15, 'Six Android apps on Google Play, one app in the Microsoft Store and 10 of 11 listed sites live.'),
    ('Speed to build and ship', 9, 10, 'The three newest projects checked (since Nov 1) each ran an automated deploy within 2 hours of the first commit; ResiGrid had 101 commits in its first week.'),
    ('Creativity', 9, 10, 'Distinct product ideas across WiFi sensing, AR try-on, AI companions, freight, rentals and food, each with its own identity.'),
    ('Design and imagery', 8, 10, 'First screens of 10 live sites viewed: most have custom logos, artwork and their own visual style; a few are plainer.'),
    ('Site depth and completeness', 7, 10, 'Most sites explain the product and offer sign-in or ordering; one still shows a setup notice and one is very thin. Inner flows were not tested.'),
    ('Architecture and breadth', 9, 10, 'Web, Android, Python, C#, C and C++; apps in 7 sectors; 113 Cloud Functions across 12 Firebase projects; Azure OpenAI, Entra and Microsoft Graph in Platform Manager code. Load at scale was not tested.'),
    ('Prompting proficiency', 6, 10, 'Across 2,438 prompts: clear goals and a screenshot or file on 20%. But 28% were under 8 words, about 9% mentioned testing or checking, and about 22% contained words suggesting rework.'),
    ('Velocity and efficiency', 8, 10, 'Active hours above the public benchmark median with fewer weighted tokens than its median; active on about 65% of days.'),
    ('Engineering practices', 5, 10, 'Across 12 repositories checked: automated tests in 4, CI workflows in 7, written docs in 10.'),
    ('Outside validation', 2, 5, 'Store review passed and two apps show 100+ downloads; others under 10, and no store ratings yet. No revenue or references assessed.'),
]
build = sum(c[1] for c in CARD)
assert sum(c[2] for c in CARD) == 100
EXPERIENCE = 17  # out of 20
total = round(build * 0.8 + EXPERIENCE)
CARD.append(('Experience and delivery leadership', EXPERIENCE, 20, 'LinkedIn lists senior cloud and architecture roles since 2006, including regulated finance, Azure DevOps ownership and delivery across 20+ release trains. Self-reported. Includes 1 point for SAFe training records from 2018 to 2022 (team, product and portfolio courses); the certifications have lapsed.'))
rows = ''.join(f'<div class="score-row"><b>{a}</b><span>{n} / {m}</span><div class="t"><i style="width:{n / m:.0%}"></i></div><p>{why}</p></div>'
               for a, n, m, why in CARD)
# ---- wording that changes on each visit and each refresh: built from the rubric scores and the evidence behind them
areas = [c for c in CARD if not c[0].startswith('Experience')]
ranked = sorted(areas, key=lambda c: c[1] / c[2])
top, gap, gap2 = ranked[-1], ranked[0], ranked[1]
sc = lambda c: f'{c[1]}/{c[2]}'
lo, hi = gap[0].lower(), top[0].lower()
VAR = {
    'v-heading': [
        'AI Engineer Report Card',
        f'Rubric score: {total} out of 100',
        f'AI Engineer Report Card: {build} of 100 on building with AI',
        f'{top[0]} leads the rubric; {gap[0]} is the gap',
    ],
    'v-main': [
        f'Ships to real stores and live sites; {hi} is the strongest rubric area at {sc(top)}, with {lo} ({sc(gap)}) the main gap.',
        f'Delivery evidence is strong: {S["commits"]:,} commits and {S["tools"]:,} tool calls. {gap[0]} ({sc(gap)}) is the weakest rubric area.',
        f'Fast, inventive builder who ships to real stores; {lo} ({sc(gap)}) and {gap2[0].lower()} ({sc(gap2)}) are the main gaps.',
        f'Range and delivery carry the score; {hi} at {sc(top)} leads, and {lo} at {sc(gap)} is the rubric gap to close.',
    ],
    'v-assess': [
        f'Assessed by Claude (AI) on Dec 26, 2026 against the rubric below, from usage records, repository contents, store listings and live sites. Building with AI scores {build} out of 100 and experience {EXPERIENCE} of 20, for {total} overall.',
        f'Each of the ten building-with-AI areas is scored against the evidence listed under it: {build} of 100 there and {EXPERIENCE} of 20 for experience, {total} overall. It is a judgement on the rubric, not a test, a ranking or an Anthropic certification.',
        f'The rubric weights building with AI at 80% and experience at 20%: {build} points from the areas below and {EXPERIENCE} from experience, {total} in all. Assessed by Claude (AI) on Dec 26, 2026 from usage records, repositories, store listings and live sites.',
    ],
    'v-lede': [
        'An architect with enterprise history who still ships, quickly, across web, mobile and cloud.',
        f'{S["tools"] // 1000}K agent tool calls from {S["prompts"]:,} prompts show delivery at pace, scored at {total}/100 on the rubric.',
        f'Ships across web, mobile and cloud: {build}/100 on building with AI and {EXPERIENCE}/20 on experience, with the evidence listed below.',
    ],
}
V0 = {k: v[datetime.datetime.now().minute % len(v)] for k, v in VAR.items()}  # shown before the script runs
card = (f'<section class="reportcard"><div class="dial" style="--p:{total}" role="img" aria-label="Score {total} out of 100"><div><b>{total}</b><span>out of 100</span></div></div>'
        f'<div><h2 id="v-heading">{html.escape(V0["v-heading"])}</h2><p><strong id="v-main">{html.escape(V0["v-main"])}</strong></p>'
        f'<p id="v-assess">{html.escape(V0["v-assess"])}</p>'
        '<p>@@UPDATE@@ Code was not reviewed line by line. '
        f'Overall score = 80% of the ten building-with-AI areas ({build} out of 100) plus up to 20 points for experience. '
        f'Usage figures and releases below sync automatically (last {datetime.datetime.now():%b %d, %Y %H:%M}); the score keeps its assessment date.</p>'
        '<a class="go" href="/AIREPORT/releases/">Search feature releases by app &rarr;</a></div>'
        f'<div class="score-rows">{rows}</div></section>\n')
PLAY = 'https://play.google.com/store/apps/details?id='
ext = lambda u, t: f'<a href="{u}" target="_blank" rel="noopener">{t}</a>'
play = ', '.join(ext(PLAY + i, n) for n, i in (('CoinDrop', 'in.coindrop'), ('World SAR', 'com.illyrobotics.worldsar'), ('ResiGrid', 'co.resigrid.app'),
    ('Mycana', 'com.mycana.app'), ('ShiftDrop', 'in.shiftdrop.app'), ('DisCryptoBank Event Manager', 'com.discryptobank.app')))
creds = ('<section><h2>Experience and delivery leadership</h2><ul><li><b>Founder and Principal Cloud AI Architect</b><br>Illy Robotic Instruments · 2025 to now</li><li><b>Lead Cloud Security Architect (contract)</b><br>M&amp;T Bank · 2025</li><li><b>Senior Cloud Infrastructure Architect (contract)</b><br>Royal Caribbean Group · 2024</li><li><b>Principal Cloud Architect and AI Solutions Engineer</b><br>Navy Federal Credit Union · 2022 to 2024</li><li><b>Cloud Services and Delivery Architect</b><br>Assurant · 2019 to 2022</li><li><b>AI Data Engineer and Cloud Migration Lead</b><br>Moog Inc. · 2018 to 2019</li><li><b>Solutions Architect and Technical Lead</b><br>Williams Lea · 2006 to 2018</li></ul>'
         '<p>From <a href="https://www.linkedin.com/in/demarkus-wilson-7701a818/" target="_blank" rel="noopener">DeMarkus’s LinkedIn profile</a>, read Dec 26, 2026. Self-reported and not independently verified.</p>'
         '<p><b>SAFe certifications (lapsed):</b> SAFe Product Owner/Product Manager (POPM) and SAFe Scrum Master (SSM). Membership expired December 15, 2022 and has not been renewed.</p><p><b>SAFe courses completed, each marked certificate earned:</b> Lean Portfolio Management (Apr 2022), Product Owner/Product Manager (Jun 2018, Mar 2022), SAFe for Teams (May 2019, Dec 2021), Leading SAFe (Jun 2021) and Scrum Master (Apr 2019).</p><p>From screenshots of the Scaled Agile account supplied by DeMarkus; a reader cannot check them here.</p></section>\n'
         '<section><h2>Cloud and other AI platforms</h2><p><b>Firebase:</b> 26 projects, 34 registered apps (28 web, 6 Android), 31 hosting sites and at least 113 Cloud Functions in 12 projects.</p>'
         '<p><b>Google Gemini API:</b> light use, 18 requests and 1,736 input tokens in the 90 days to Dec 26, 2026 (free tier). Gemini app chats are not counted.</p>'
         '<p>Read from the account consoles on Dec 26, 2026. These are private, so a reader cannot check them.</p></section>\n')
stores = ('<section><h2>Published in app stores</h2>'
          f'<p><b>{ext("https://play.google.com/store/apps/dev?id=6954025191697949571", "Google Play: Illy Robotic Instruments")}</b> (organization account)<br>{play}</p>'
          f'<p><b>{ext("https://apps.microsoft.com/detail/9phr976qbhkz?hl=en-US&gl=US", "Microsoft Store: Platform Manager SE Pro")}</b></p>'
          '<p>Listings checked Dec 26, 2026.</p></section>\n')
sub('<section><h2>Publicly verifiable', card + creds + stores + '<section><h2>Publicly verifiable')
sub('</style>', '''.spin{animation:spin 16s linear infinite}@keyframes spin{to{transform:rotate(360deg)}}@media(prefers-reduced-motion:reduce){.spin{animation:none}}
.reportcard{display:grid;grid-template-columns:auto 1fr;gap:20px;align-items:center;border:2px solid var(--a)}
.go{display:inline-block;background:var(--a);color:#fff!important;font-weight:600;border-radius:8px;padding:10px 16px;text-decoration:none}
.dial{width:160px;height:160px;border-radius:50%;background:conic-gradient(var(--a) calc(var(--p)*1%),var(--l0) 0);display:grid;place-items:center}
.dial>div{width:126px;height:126px;border-radius:50%;background:var(--card);display:flex;flex-direction:column;align-items:center;justify-content:center}
.dial b{font-size:46px;line-height:1}.dial span{font-size:12px;color:var(--mute)}.reportcard h2{font-size:22px;margin:0}
.score-rows{grid-column:1/-1;display:grid;grid-template-columns:repeat(auto-fit,minmax(260px,1fr));gap:14px}
.score-row{display:grid;grid-template-columns:1fr auto;align-content:start}.score-row .t{grid-column:1/-1;background:var(--l0);border-radius:4px;margin-top:4px}.score-row p{grid-column:1/-1;font-size:13px}
@media(max-width:560px){.reportcard{grid-template-columns:1fr;justify-items:center}}
</style>''')
# ---- head: title and description change each rebuild, with the score and what changed since the last published page
today = datetime.date.today()
prev = {}
if len(sys.argv) > 2 and os.path.exists(sys.argv[2]):
    m = re.search(r'<!--snapshot ([^>]*)-->', open(sys.argv[2], encoding='utf-8').read())
    if m:
        prev = dict(kv.split('=', 1) for kv in m.group(1).split())
now = dict(score=total, commits=S['commits'], prompts=S['prompts'], active=S['activeDays'], date=today.isoformat())
if prev:
    since = datetime.date.fromisoformat(prev['date'])
    parts = [f'{now[k] - int(prev[k]):+,} {label}' for k, label in (('commits', 'Claude commits'), ('prompts', 'prompts'), ('active', 'active days')) if now[k] != int(prev[k])]
    if int(prev['score']) != total:
        parts.insert(0, f'score {prev["score"]} to {total}')
    changes = f'Since {since:%b %d, %Y}: ' + (', '.join(parts) + '.' if parts else 'no change.')
    tag = (' · ' + ', '.join(parts)) if parts else ''
    score_tag = f' (was {prev["score"]})' if int(prev['score']) != total else ''
else:
    changes = 'First published snapshot.'
    score_tag = ''
    tag = ''
stamp = datetime.datetime.now()
title = f'Claude AI Report Card: DeMarkus Wilson, Score {total}/100{score_tag}{tag}, {stamp:%b %d %H:%M}'
desc = (f'Claude AI report card for DeMarkus Wilson, AI engineer and founder of Illy Robotic Instruments. Score {total} out of 100, updated {stamp:%b %d, %Y %H:%M}. '
        f'{changes} Claude Code activity, shipped apps and releases, with evidence and role fit.')
snap = ' '.join(f'{k}={v}' for k, v in now.items())
s, n = re.subn(r'<title>[^<]*</title>', lambda _: f'<title>{html.escape(title)}</title>\n<!--snapshot {snap}-->', s, count=1)
assert n == 1
s, n = re.subn(r'<meta name="description" content="[^"]*">', lambda _: f'<meta name="description" content="{html.escape(desc)}">', s, count=1)
assert n == 1
s, n = re.subn(r'<meta property="og:title" content="[^"]*">', lambda _: f'<meta property="og:title" content="{html.escape(title)}">', s, count=1)
assert n == 1
s, n = re.subn(r'<meta property="og:description" content="[^"]*">', lambda _: f'<meta property="og:description" content="{html.escape(desc)}">', s, count=1)
assert n == 1
s, n = re.subn(r'"name": "Claude AI Report Card[^"]*"', lambda _: '"name": ' + json.dumps(title), s, count=1)
assert n == 1
s, n = re.subn(r'"description": "Claude AI report card for DeMarkus Wilson: [^"]*"', lambda _: '"description": ' + json.dumps(desc), s, count=1)
assert n == 1
s, n = re.subn('@@UPDATE@@', lambda _: html.escape(f'Updated {today:%b %d, %Y}. {changes}'), s)
assert n == 1
payload = json.dumps(VAR).replace('<', '\\u003c')
s, n = re.subn(r'</body>', lambda _: '<script type="application/json" id="variants">' + payload + '</script>\n<script>(()=>{const V=JSON.parse(document.getElementById("variants").textContent);for(const k in V){const e=document.getElementById(k);if(e)e.textContent=V[k][Math.floor(Math.random()*V[k].length)]}})();</script></body>', s, count=1)
assert n == 1
open(p, 'w', encoding='utf-8').write(s)
