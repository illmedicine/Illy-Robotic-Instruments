import os, re, html, base64
from playwright.sync_api import sync_playwright

PUB = 'C:/Users/demar/Documents/GitHub/illyrobotic-ai.com/site-next/public'
OUT = 'C:/Users/demar/Documents/GitHub/illyrobotic-ai.com/marketing/library'
# name, slug, category, line, url, logo (relative to public)
ITEMS = [
 ('Platform Manager', 'platform-manager', 'Microsoft 365 control plane', 'Connects the APIs behind Microsoft 365, Power Platform, Fabric and Copilot. Answers questions about usage, licences and spend.', 'https://www.illyrobotic-ai.com/PlatformManager/', 'PlatformManager/assets/img/favicon.svg'),
 ('Echo Vue', 'echo-vue', 'Privacy-first room sensing', 'Anonymised room occupancy from the WiFi a building already has. No cameras.', 'https://www.illyrobotic-ai.com/EchoVue/', 'assets/echo-vue/favicon.svg'),
 ('Matte Hertz', 'matte-hertz', 'Numbered-run gear and wearables', 'Fitted gear and IoT wearables built on ESP32, LoRa, Bluetooth and NFC.', 'https://www.illyrobotic-ai.com/matte-hertz/', 'assets/products/matte-hertz.png'),
 ('IllySocial', 'illysocial', 'Creator ecosystem hub', 'A creator ecosystem hub that brings creators and their audiences together.', 'https://www.illyrobotic-ai.com/isocial/', 'assets/products/illysocial.png'),
 ('DisCryptoBank', 'discryptobank', 'Payroll', 'An autonomous crypto payroll engine.', 'https://dcb-gm.com/', 'assets/products/discryptobank.png'),
 ('Coindrop', 'coindrop', 'Earn', 'Earn rewards with Coindrop.', 'https://coindrop.in/', 'assets/products/coindrop.png'),
 ('SocialPlug', 'socialplug', 'Distribution', 'Distribution for social content.', 'https://www.illyrobotic-ai.com/socialplug/', 'assets/products/socialplug.png'),
 ('LivePay', 'livepay', 'Payments', 'Payments from LivePay.', 'https://www.livepay.io/', 'assets/products/livepay.png'),
 ('ResiGrid', 'resigrid', 'PropTech · fair data', 'Property technology built on fair data.', 'https://resigrid.co/', 'assets/products/resigrid.png'),
 ('Buffalo Eats', 'buffalo-eats', 'Ghost kitchen · POS', 'Ghost kitchen point of sale for ordering from local chefs.', 'https://buffaloeats.food', 'assets/products/buffaloeats.png'),
 ('SquadREN', 'squadren', 'Transit · mobility', 'Secured boarding and community transit.', 'https://www.squad-ren.com/', 'assets/products/squad-ren.png'),
 ('IRAI Academy', 'irai-academy', 'EdTech · AI training', 'AI training and education from IRAI Academy.', 'https://www.illyrobotic-ai.com/IR-AIcademy/', 'assets/products/irai-academy.png'),
 ('I-RIS', 'i-ris', 'Creative studio', 'Creative studio work from I-RIS.', 'https://illy-ris.com', 'assets/products/i-ris.png'),
 ('WorldSAR', 'worldsar', 'Emergency tech · open data', 'Emergency technology built on open data.', 'https://illmedicine.github.io/IR-SAR-VUE/', 'assets/products/worldsar.png'),
 ('Web Designs', 'web-designs', 'Studio service', 'Web design and marketing services.', 'https://www.illyrobotic-ai.com/web-designs/', 'assets/products/webdesigns.png'),
]

def data_uri(path):
    ext = os.path.splitext(path)[1].lower()
    mime = {'.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg'}[ext]
    return 'data:%s;base64,%s' % (mime, base64.b64encode(open(os.path.join(PUB, path), 'rb').read()).decode())

BASE_CSS = """
*{box-sizing:border-box;margin:0}
body{background:#04060a;font-family:'Segoe UI',Arial,sans-serif;color:#eef3f7}
#card{position:relative;overflow:hidden;background:radial-gradient(circle at 75% 20%,rgba(56,214,238,.22),transparent 55%),radial-gradient(circle at 10% 100%,rgba(12,60,90,.6),transparent 60%),#06101c}
#card:before{content:"";position:absolute;inset:0;background-image:linear-gradient(rgba(143,243,255,.06) 1px,transparent 1px),linear-gradient(90deg,rgba(143,243,255,.06) 1px,transparent 1px);background-size:48px 48px}
.logo{position:absolute;object-fit:contain;filter:drop-shadow(0 18px 30px rgba(0,0,0,.6))}
.tag{font:700 22px Consolas,monospace;letter-spacing:.22em;text-transform:uppercase;color:#8ff3ff}
.name{font-weight:800;letter-spacing:-.02em;line-height:1.02}
.line{color:#b8c4d0;line-height:1.4}
.foot{position:absolute;left:0;right:0;bottom:0;display:flex;justify-content:space-between;align-items:center;font:600 22px Consolas,monospace;letter-spacing:.14em;color:#8ff3ff;background:rgba(4,8,12,.7);border-top:1px solid rgba(143,243,255,.25)}
"""

def post_html(it):
    name, slug, cat, line, url, logo = it
    src = data_uri(logo)
    return f"""<!doctype html><html><head><meta charset=utf-8><style>{BASE_CSS}
#card{{width:1080px;height:1080px}}
.logo{{left:50%;top:150px;width:360px;height:360px;transform:translateX(-50%)}}
.tag{{position:absolute;left:0;right:0;top:86px;text-align:center}}
.name{{position:absolute;left:70px;right:70px;top:560px;text-align:center;font-size:92px}}
.cat{{position:absolute;left:70px;right:70px;top:690px;text-align:center;font-size:34px;color:#8ff3ff}}
.line{{position:absolute;left:110px;right:110px;top:770px;text-align:center;font-size:36px}}
.foot{{height:96px;padding:0 44px}}
</style></head><body><div id=card>
<div class=tag>Illy Robotic Instruments</div>
<img class=logo src="{src}">
<div class=name>{html.escape(name)}</div>
<div class=cat>{html.escape(cat)}</div>
<div class=line>{html.escape(line)}</div>
<div class=foot><span>{html.escape(url.replace('https://',''))}</span><span>illyrobotic-ai.com</span></div>
</div></body></html>"""

def link_html(it):
    name, slug, cat, line, url, logo = it
    src = data_uri(logo)
    return f"""<!doctype html><html><head><meta charset=utf-8><style>{BASE_CSS}
#card{{width:1200px;height:630px}}
.logo{{left:70px;top:110px;width:330px;height:330px}}
.copy{{position:absolute;left:460px;right:70px;top:120px}}
.tag{{margin-bottom:18px}}
.name{{font-size:84px}}
.cat{{margin-top:14px;font-size:30px;color:#8ff3ff}}
.line{{margin-top:24px;font-size:30px}}
.foot{{height:70px;padding:0 44px;font-size:20px}}
</style></head><body><div id=card>
<img class=logo src="{src}">
<div class=copy><div class=tag>Illy Robotic Instruments</div><div class="name">{html.escape(name)}</div><div class=cat>{html.escape(cat)}</div><div class=line>{html.escape(line)}</div></div>
<div class=foot><span>{html.escape(url.replace('https://',''))}</span><span>illyrobotic-ai.com</span></div>
</div></body></html>"""

def stat_html():
    return f"""<!doctype html><html><head><meta charset=utf-8><style>{BASE_CSS}
#card{{width:1080px;height:1350px}}
.tag{{position:absolute;left:0;right:0;top:110px;text-align:center}}
.big{{position:absolute;left:0;right:0;top:240px;text-align:center;font-size:250px;font-weight:800;color:#8ff3ff;letter-spacing:-.04em}}
.h{{position:absolute;left:70px;right:70px;top:560px;text-align:center;font-size:66px;font-weight:800}}
.grid{{position:absolute;left:90px;right:90px;top:760px;display:grid;grid-template-columns:1fr 1fr;gap:26px}}
.cell{{border:1px solid rgba(143,243,255,.28);border-radius:18px;padding:30px 28px;background:rgba(12,26,46,.55)}}
.cell b{{display:block;font-size:52px;color:#8ff3ff}}
.cell span{{font-size:28px;color:#b8c4d0}}
.foot{{height:96px;padding:0 44px}}
</style></head><body><div id=card>
<div class=tag>Illy Robotic Instruments</div>
<div class=big>13</div>
<div class=h>products built on one platform</div>
<div class=grid>
<div class=cell><b>Microsoft</b><span>365, Azure, Power Platform, Fabric, Copilot</span></div>
<div class=cell><b>AI governance</b><span>Control, contracts and safe agents</span></div>
<div class=cell><b>IoT</b><span>Room sensing and wearables on ESP32</span></div>
<div class=cell><b>Fintech</b><span>Payroll, payments, earn and crypto</span></div>
</div>
<div class=foot><span>illyrobotic-ai.com</span><span>Shelf</span></div>
</div></body></html>"""

jobs = []
for it in ITEMS:
    jobs.append((it[1] + '-post-1080x1080', post_html(it), 1080, 1080))
    jobs.append((it[1] + '-link-1200x630', link_html(it), 1200, 630))
jobs.append(('illy-stats-1080x1350', stat_html(), 1080, 1350))

os.makedirs(OUT, exist_ok=True)
with sync_playwright() as p:
    b = p.chromium.launch(channel='chrome', headless=True)
    for name, content, w, h in jobs:
        pg = b.new_page(viewport={'width': w, 'height': h}, device_scale_factor=1)
        pg.set_content(content, wait_until='load')
        pg.wait_for_timeout(250)
        pg.locator('#card').screenshot(path=os.path.join(OUT, name + '.png'))
        pg.close()
    b.close()
print('rendered', len(jobs), 'images')
