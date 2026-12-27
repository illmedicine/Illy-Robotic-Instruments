"""Keeps the admin Marketing Catalog organised.

1. Uploads any files given on the command line into marketing/ (skips names already there).
2. Tags every object under marketing/ with two custom metadata fields the admin page groups by:
     product  - e.g. platform-manager, echo-vue, coindrop, company, unsorted
     campaign - e.g. Spotlight posts, Launch library, Product screens, ...

Run from the repo root:
    python marketing/agents/catalog_sync.py [path ...]
Auth reuses the Firebase CLI login on this PC; no token is printed or stored.
"""
import glob
import json
import os
import sys
import urllib.parse
import urllib.request

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from seed_catalog import BUCKET, MIME, access_token  # noqa: E402

# Ordered: the first product whose token appears in the file name wins.
PRODUCT_RULES = [
    ("coach-prompty", ["coach-prompty"]),
    ("echo-vue", ["echo-vue", "echo"]),
    ("platform-manager", ["platform-manager", "screens", "licen", "renewal", "ai-topology", "one-view",
                          "overview", "agent-", "app-activity", "pm-", "showcase", "film", "favicon"]),
    ("discryptobank", ["discryptobank"]),
    ("coindrop", ["coindrop"]),
    ("livepay", ["livepay"]),
    ("illysocial", ["illysocial"]),
    ("socialplug", ["socialplug"]),
    ("resigrid", ["resigrid"]),
    ("buffalo-eats", ["buffalo"]),
    ("squadren", ["squad"]),
    ("irai-academy", ["irai-academy", "irai"]),
    ("i-ris", ["i-ris"]),
    ("worldsar", ["worldsar"]),
    ("web-designs", ["web-designs", "webdesigns"]),
    ("matte-hertz", ["matte"]),
    ("company", ["illy-stats", "illy-robotic", "illy-shield", "illy-nav", "robot-selector", "app-screen-services"]),
]


def classify(name):
    base = name.lower()
    if base.startswith("marketing/"):
        base = base[len("marketing/"):]
    product = "unsorted"
    for slug, tokens in PRODUCT_RULES:
        if any(t in base for t in tokens):
            product = slug
            break
    if "multi-tenant" in base or "install-configure" in base or "install-discovery" in base or "who-it-is-for" in base:
        campaign = "Services infographics"
    elif "app-screen-" in base:
        campaign = "Product screens"
    elif "spotlight" in base:
        campaign = "Spotlight posts"
    elif "-post-" in base or "-link-" in base:
        campaign = "Launch library"
    elif "seed-product-bg" in base or "seed-products" in base:
        campaign = "Product logos & backgrounds"
    elif "seed-screens" in base:
        campaign = "Product screens"
    elif "seed-echo-vue" in base:
        campaign = "Echo Vue brand"
    elif "seed-showcase" in base or "seed-pm-" in base:
        campaign = "Brand & showcase"
    elif "illy-stats" in base:
        campaign = "Company"
    else:
        campaign = "Uploads"
    return product, campaign


def list_objects(token):
    items, page = [], None
    while True:
        url = (f"https://storage.googleapis.com/storage/v1/b/{BUCKET}/o?prefix=marketing/&maxResults=1000"
               + (f"&pageToken={page}" if page else ""))
        req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
        with urllib.request.urlopen(req) as r:
            data = json.load(r)
        items += [i for i in data.get("items", []) if i["name"] != "marketing/"]
        page = data.get("nextPageToken")
        if not page:
            return items


def upload(token, name, path):
    ext = os.path.splitext(path)[1].lower()
    with open(path, "rb") as f:
        data = f.read()
    url = (f"https://storage.googleapis.com/upload/storage/v1/b/{BUCKET}/o"
           f"?uploadType=media&name={urllib.parse.quote(name, safe='')}")
    req = urllib.request.Request(url, data=data, method="POST", headers={
        "Authorization": f"Bearer {token}", "Content-Type": MIME.get(ext, "application/octet-stream")})
    with urllib.request.urlopen(req) as r:
        r.read()


def tag(token, name, product, campaign):
    url = f"https://storage.googleapis.com/storage/v1/b/{BUCKET}/o/{urllib.parse.quote(name, safe='')}"
    body = json.dumps({"metadata": {"product": product, "campaign": campaign}}).encode()
    req = urllib.request.Request(url, data=body, method="PATCH", headers={
        "Authorization": f"Bearer {token}", "Content-Type": "application/json"})
    with urllib.request.urlopen(req) as r:
        r.read()


def main(paths):
    token = access_token()
    existing = {i["name"] for i in list_objects(token)}
    uploaded = 0
    for path in paths:
        for f in glob.glob(path):
            folder = os.path.basename(os.path.dirname(os.path.abspath(f)))
            prefix = "spotlight-" if folder == "spotlight" else ""
            name = f"marketing/{prefix}{os.path.basename(f)}"
            if name in existing:
                continue
            upload(token, name, f)
            existing.add(name)
            uploaded += 1
    tagged = 0
    for item in list_objects(token):
        product, campaign = classify(item["name"])
        meta = item.get("metadata") or {}
        if meta.get("product") == product and meta.get("campaign") == campaign:
            continue
        tag(token, item["name"], product, campaign)
        tagged += 1
    print(f"uploaded {uploaded}, tagged {tagged}, total {len(existing)}")


if __name__ == "__main__":
    main(sys.argv[1:])
