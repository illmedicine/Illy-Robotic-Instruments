"""Renders the four Platform Manager spotlight cards (1080x1080) used by the spotlight posts.

Run from the repo root:  python marketing/agents/render_spotlight.py
Output: marketing/library/spotlight/*.png
"""
import base64
import html
import os

from playwright.sync_api import sync_playwright

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(os.path.dirname(HERE))
PUB = os.path.join(ROOT, 'site-next', 'public')
OUT = os.path.join(ROOT, 'marketing', 'library', 'spotlight')

CARDS = [
    ('licences-and-seats', 'Licences and seats',
     'See what you bought and what people use.',
     'Assigned and purchased seats for every licence, so unused seats show up before the renewal date.'),
    ('renewal-advisor', 'Renewal advisor',
     'Renewals start with evidence.',
     'Contracts, purchased seats and renewal dates matched to real usage, so every negotiation starts from data.'),
    ('ai-topology', 'AI topology',
     'See how AI is used across your organisation.',
     'The front doors people reach, the agents behind them and the controls that apply, against a governed Foundry strategy.'),
    ('one-view', 'One view of the estate',
     'Microsoft 365, Power Platform, Fabric and Copilot.',
     'One view of usage, with a freshness gauge on every source so you know how current each number is.'),
]

BASE_CSS = """
*{box-sizing:border-box;margin:0}
body{background:#04060a;font-family:'Segoe UI',Arial,sans-serif;color:#eef3f7}
#card{position:relative;overflow:hidden;width:1080px;height:1080px;background:radial-gradient(circle at 75% 20%,rgba(56,214,238,.22),transparent 55%),radial-gradient(circle at 10% 100%,rgba(12,60,90,.6),transparent 60%),#06101c}
#card:before{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(143,243,255,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(143,243,255,.06) 1px,transparent 1px);background-size:48px 48px}
.logo{position:absolute;left:70px;top:70px;width:150px;height:150px;filter:drop-shadow(0 18px 30px rgba(0,0,0,.6))}
.tag{position:absolute;right:70px;top:110px;font:700 22px Consolas,monospace;letter-spacing:.22em;text-transform:uppercase;color:#8ff3ff}
.kicker{position:absolute;left:70px;top:330px;font:700 26px Consolas,monospace;letter-spacing:.2em;text-transform:uppercase;color:#8ff3ff}
.h{position:absolute;left:70px;right:70px;top:380px;font-size:84px;font-weight:800;letter-spacing:-.02em;line-height:1.05}
.p{position:absolute;left:70px;right:70px;top:640px;font-size:38px;line-height:1.4;color:#b8c4d0}
.foot{position:absolute;left:0;right:0;bottom:0;height:96px;padding:0 44px;display:flex;justify-content:space-between;align-items:center;font:600 22px Consolas,monospace;letter-spacing:.14em;color:#8ff3ff;background:rgba(4,8,12,.7);border-top:1px solid rgba(143,243,255,.25)}
"""


ECHO_CARDS = [
    ('echo-no-cameras', 'Presence sensing',
     'No cameras. Still know how a space is used.',
     'Echo Vue reads the WiFi your building already has to show live occupancy. No images, no cameras.'),
    ('echo-public-areas', 'Public areas only',
     'Hallways, lobbies, pools and laundries.',
     'Guest rooms are never sensed, and the backend rejects any zone named like a room, suite or bathroom.'),
    ('echo-anonymous-counts', 'Anonymised counts',
     'Counts, never identities.',
     'Device addresses are hashed with a salt that changes every day. The dashboard only ever sees counts.'),
    ('echo-honest-estimates', 'Honest estimates',
     'Every figure says how sure it is.',
     'Each reading carries a likely range and a confidence level. With no usable signal, the screen says so.'),
]

PRODUCTS = {
    'platform-manager': (os.path.join(PUB, 'PlatformManager', 'assets', 'img'), 'favicon.svg'),
    'echo-vue': (os.path.join(PUB, 'assets', 'echo-vue'), 'favicon.svg'),
}


def logo_uri(folder, name):
    svg = open(os.path.join(folder, name), encoding='utf-8').read()
    return 'data:image/svg+xml;base64,' + base64.b64encode(svg.encode()).decode()


def card_html(title, headline, body, logo, tag="Platform Manager", footer="SE Pro · Microsoft Store"):
    return f"""<!doctype html><html><head><meta charset=utf-8><style>{BASE_CSS}</style></head><body>
<div id=card>
<img class=logo src="{logo}">
<div class=tag>{html.escape(tag)}</div>
<div class=kicker>{html.escape(title)}</div>
<div class=h>{html.escape(headline)}</div>
<div class=p>{html.escape(body)}</div>
<div class=foot><span>{html.escape(footer)}</span><span>illyrobotic-ai.com</span></div>
</div></body></html>"""


def main():
    os.makedirs(OUT, exist_ok=True)
    jobs = [(slug, title, headline, body, logo_uri(*PRODUCTS['platform-manager']), 'Platform Manager', 'SE Pro · Microsoft Store') for slug, title, headline, body in CARDS]
    jobs += [(slug, title, headline, body, logo_uri(*PRODUCTS['echo-vue']), 'Echo Vue', 'Privacy-first sensing · illyrobotic-ai.com') for slug, title, headline, body in ECHO_CARDS]
    with sync_playwright() as p:
        b = p.chromium.launch(channel='chrome', headless=True)
        for slug, title, headline, body, logo, tag, footer in jobs:
            pg = b.new_page(viewport={'width': 1080, 'height': 1080}, device_scale_factor=1)
            pg.set_content(card_html(title, headline, body, logo, tag, footer), wait_until='load')
            pg.wait_for_timeout(250)
            pg.locator('#card').screenshot(path=os.path.join(OUT, f'{slug}-1080x1080.png'))
            pg.close()
        b.close()
    print('rendered', len(jobs), 'cards to', OUT)


if __name__ == '__main__':
    main()
