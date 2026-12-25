"""Seeds the admin Marketing Catalog with the site's logos, screenshots and marketing renders.

Uploads into the default Storage bucket under marketing/ as flat files named
seed-<category>-<file>, which is where the admin catalog lists them. Files that
already exist are skipped, so the script is safe to re-run.

Auth: reuses the Firebase CLI login on this PC (no token is printed or stored).
Run from the repo root:  python marketing/agents/seed_catalog.py
"""
import glob
import json
import os
import urllib.parse
import urllib.request

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
PUB = os.path.join(ROOT, "site-next", "public")
BUCKET = "isocial-e5297.firebasestorage.app"
CFG = os.path.join(os.path.expanduser("~"), ".config", "configstore", "firebase-tools.json")
# Public OAuth client that the Firebase CLI itself uses.
CLIENT_ID = "563584335869-fgrhgmd47bqnekij5i8b5pr03ho849e6.apps.googleusercontent.com"
CLIENT_SECRET = "j9iVZfS8kkCEFUPaAeJV0sAi"

MIME = {".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".webp": "image/webp", ".mp4": "video/mp4"}

SOURCES = [
    ("products", os.path.join(PUB, "assets", "products"), "*.png"),
    ("product-bg", os.path.join(PUB, "assets", "products", "bg"), "*.jpg"),
    ("screens", os.path.join(PUB, "assets", "platform-manager", "screens"), "*.png"),
    ("showcase", os.path.join(PUB, "PlatformManager", "assets", "img", "showcase"), "*.jpg"),
    ("pm-brand", os.path.join(PUB, "PlatformManager", "assets", "img"), "*.png"),
    ("pm-icon", os.path.join(PUB, "PlatformManager", "assets", "img"), "*.svg"),
    ("pm-film", os.path.join(PUB, "PlatformManager", "assets", "img", "film"), "*.jpg"),
    ("echo-vue", os.path.join(PUB, "assets", "echo-vue"), "*.svg"),
    ("library", os.path.join(ROOT, "marketing", "library"), "*.png"),
    ("spotlight", os.path.join(ROOT, "marketing", "library", "spotlight"), "*.png"),
]


def access_token():
    with open(CFG, encoding="utf-8") as f:
        refresh = json.load(f)["tokens"]["refresh_token"]
    body = urllib.parse.urlencode({
        "grant_type": "refresh_token",
        "refresh_token": refresh,
        "client_id": CLIENT_ID,
        "client_secret": CLIENT_SECRET,
    }).encode()
    req = urllib.request.Request("https://oauth2.googleapis.com/token", data=body,
                                 headers={"Content-Type": "application/x-www-form-urlencoded"})
    with urllib.request.urlopen(req) as r:
        return json.load(r)["access_token"]


def existing_names(token):
    names, page = set(), None
    while True:
        url = (f"https://storage.googleapis.com/storage/v1/b/{BUCKET}/o"
               f"?prefix=marketing/seed-&maxResults=1000" + (f"&pageToken={page}" if page else ""))
        req = urllib.request.Request(url, headers={"Authorization": f"Bearer {token}"})
        with urllib.request.urlopen(req) as r:
            data = json.load(r)
        names.update(i["name"] for i in data.get("items", []))
        page = data.get("nextPageToken")
        if not page:
            return names


def upload(token, name, path):
    ext = os.path.splitext(path)[1].lower()
    with open(path, "rb") as f:
        data = f.read()
    url = (f"https://storage.googleapis.com/upload/storage/v1/b/{BUCKET}/o"
           f"?uploadType=media&name={urllib.parse.quote(name, safe='')}")
    req = urllib.request.Request(url, data=data, method="POST", headers={
        "Authorization": f"Bearer {token}",
        "Content-Type": MIME.get(ext, "application/octet-stream"),
    })
    with urllib.request.urlopen(req) as r:
        r.read()


def main():
    token = access_token()
    have = existing_names(token)
    jobs = []
    for category, folder, pattern in SOURCES:
        for path in sorted(glob.glob(os.path.join(folder, pattern))):
            name = f"seed-{category}-{os.path.basename(path)}"
            jobs.append((name, path))
    uploaded = skipped = 0
    for name, path in jobs:
        if f"marketing/{name}" in have:
            skipped += 1
            continue
        # Storage paths are flat in the catalog: marketing/<name>
        upload(token, f"marketing/{name}", path)
        uploaded += 1
    print(f"uploaded {uploaded}, already present {skipped}, total sources {len(jobs)}")


if __name__ == "__main__":
    main()
