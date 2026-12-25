"""Draft-only marketing calendar.

Builds a four-week content calendar from the library images and the product
catalogue. Nothing is posted: every entry is written with status "draft" and
needs approval before anyone publishes it.

Run from the repo root:
    python marketing/agents/plan_calendar.py
Outputs: marketing/agents/calendar.json and marketing/agents/calendar.md
"""
import datetime as dt
import json
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
MARKETING = os.path.dirname(HERE)
sys.path.insert(0, MARKETING)
from products import ITEMS  # noqa: E402

LIBRARY_REL = 'marketing/library'  # relative to the repo root
START = dt.date(2026, 12, 28)      # first Monday after the current date
WEEKS = 4
POST_DAYS = (0, 2, 4)              # Monday, Wednesday, Friday
STAT_DAY = 0                       # the stats card goes out on Mondays

# Priority products take every other post slot, cycling in this order.
PRIORITY = ['platform-manager', 'echo-vue', 'discryptobank']

SITE = 'illyrobotic-ai.com'


def cycles():
    by_slug = {it[1]: it for it in ITEMS}
    priority = [by_slug[slug] for slug in PRIORITY]
    rest = [it for it in ITEMS if it[1] not in PRIORITY]
    return priority, rest


def post_copy(it):
    name, _, cat, line, url, _ = it
    return f"{name} · {cat}\n\n{line}\n\nLearn more: {url}"


def link_copy(it):
    name, _, cat, line, url, _ = it
    return f"{name}: {cat}. {line} {url}"


def stat_copy():
    return ("Thirteen products on one platform: Microsoft 365, AI governance, "
            f"IoT and fintech. {SITE}")


def build():
    priority, rest = cycles()
    entries, idx = [], 0
    for week in range(WEEKS):
        monday = START + dt.timedelta(weeks=week)
        for offset in POST_DAYS:
            day = monday + dt.timedelta(days=offset)
            # Alternate: a priority product, then the rest of the catalogue.
            if idx % 2 == 0:
                it = priority[(idx // 2) % len(priority)]
            else:
                it = rest[(idx // 2) % len(rest)]
            idx += 1
            slug = it[1]
            entries.append({
                'date': day.isoformat(),
                'product': it[0],
                'format': 'post',
                'image': f'{LIBRARY_REL}/{slug}-post-1080x1080.png',
                'platforms': ['LinkedIn', 'X', 'Facebook', 'Instagram'],
                'copy': post_copy(it),
                'status': 'draft',
            })
            if offset == POST_DAYS[1]:
                # link-card version of the same product, mid-week
                entries.append({
                    'date': day.isoformat(),
                    'product': it[0],
                    'format': 'link',
                    'image': f'{LIBRARY_REL}/{slug}-link-1200x630.png',
                    'platforms': ['LinkedIn', 'X', 'Facebook'],
                    'copy': link_copy(it),
                    'status': 'draft',
                })
        stat_day = monday + dt.timedelta(days=STAT_DAY)
        entries.append({
            'date': stat_day.isoformat(),
            'product': 'Illy Robotic Instruments',
            'format': 'stat',
            'image': f'{LIBRARY_REL}/illy-stats-1080x1350.png',
            'platforms': ['LinkedIn', 'Instagram'],
            'copy': stat_copy(),
            'status': 'draft',
        })
    entries.sort(key=lambda e: e['date'])
    return entries


def write(entries):
    with open(os.path.join(HERE, 'calendar.json'), 'w', encoding='utf-8') as f:
        json.dump({
            'generated': dt.date.today().isoformat(),
            'note': 'Draft only. Nothing here is published. Approve each entry before posting, '
                    'and check each community\'s self-promotion rules first.',
            'entries': entries,
        }, f, indent=2, ensure_ascii=False)
        f.write('\n')

    lines = ['# Marketing calendar (drafts)', '',
             'Every entry is a draft. Approve before posting. Check each community\'s '
             'self-promotion rules before sharing there.', '',
             '| Date | Product | Format | Platforms | Image | Status |',
             '|---|---|---|---|---|---|']
    for e in entries:
        lines.append(f"| {e['date']} | {e['product']} | {e['format']} | "
                     f"{', '.join(e['platforms'])} | `{e['image']}` | {e['status']} |")
    lines += ['', '## Copy', '']
    for e in entries:
        lines += [f"### {e['date']} · {e['product']} · {e['format']}", '',
                  '```text', e['copy'], '```', '']
    with open(os.path.join(HERE, 'calendar.md'), 'w', encoding='utf-8') as f:
        f.write('\n'.join(lines))


if __name__ == '__main__':
    entries = build()
    write(entries)
    print(f'wrote {len(entries)} draft entries to {HERE}')
