"""Rebuild the /AIREPORT page from this computer's records.

python scripts/ai-report/refresh.py            rebuild the page only
python scripts/ai-report/refresh.py --publish  rebuild, commit that file and push (deploys)
"""
import os, re, sys, shutil, subprocess, tempfile

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(os.path.dirname(here))
page = 'site-next/public/AIREPORT/index.html'
target = os.path.join(root, page)

def run(*args, cwd):
    subprocess.run(args, cwd=cwd, check=True)

def marker(path):
    m = re.search(r'<!--stats first=(\S+) prompts=(\d+)-->', open(path, encoding='utf-8').read()) if os.path.exists(path) else None
    return (m.group(1), int(m.group(2))) if m else None

publish = '--publish' in sys.argv
if publish:
    run('git', 'pull', '--ff-only', '--autostash', cwd=root)
with tempfile.TemporaryDirectory() as tmp:
    new = os.path.join(tmp, 'index.html')
    for script, args in (('stats.py', []), ('build.py', [new]), ('evidence.py', [new]), ('design.py', [new])):
        run(sys.executable, '-I', os.path.join(here, script), *args, cwd=tmp)
    old, cur = marker(target), marker(new)
    # Claude Code can delete old logs; never replace a lifetime report with a shorter one.
    if old and (cur[0] > old[0] or cur[1] < old[1]) and '--force' not in sys.argv:
        sys.exit(f'Stopped: local records are smaller than the published report (was {old}, now {cur}). Use --force to override.')
    shutil.copyfile(new, target)
print('Rebuilt', page)
if publish:
    run('git', 'add', page, cwd=root)
    if subprocess.run(['git', 'diff', '--cached', '--quiet', '--', page], cwd=root).returncode:
        run('git', 'commit', '-m', 'Refresh Claude usage report', '--', page, cwd=root)
        run('git', 'push', 'origin', 'HEAD:main', cwd=root)
