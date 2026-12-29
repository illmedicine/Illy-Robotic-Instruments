"""Rebuild the /AIREPORT pages from this computer's records, GitHub and Firebase.

python refresh.py            rebuild the pages only
python refresh.py --publish  rebuild, commit those files and push (deploys)
python refresh.py --auto     background sync, run by Task Scheduler from its own clone
"""
import os, re, sys, shutil, subprocess, tempfile, datetime

here = os.path.dirname(os.path.abspath(__file__))
root = os.path.dirname(os.path.dirname(here))
pages = ['site-next/public/AIREPORT/index.html', 'site-next/public/AIREPORT/releases/index.html']
auto = '--auto' in sys.argv
publish = auto or '--publish' in sys.argv

out = {}  # --auto sends everything to the log file

def run(*args, cwd):
    subprocess.run(args, cwd=cwd, check=True, **out)

def marker(path):
    m = re.search(r'<!--stats first=(\S+) prompts=(\d+)-->', open(path, encoding='utf-8').read()) if os.path.exists(path) else None
    return (m.group(1), int(m.group(2))) if m else None

if auto:
    # The background sync discards local changes, so it must never run in a working checkout.
    if os.path.basename(os.path.dirname(root)) != '.ai-report-sync':
        sys.exit('--auto only runs from the .ai-report-sync clone')
    import ctypes
    ctypes.windll.kernel32.SetPriorityClass(ctypes.c_void_p(-1), 0x4000)  # below normal; child processes inherit it
    log = open(os.path.join(os.path.dirname(root), 'sync.log'), 'a', encoding='utf-8', buffering=1)
    sys.stdout = sys.stderr = log
    out = dict(stdin=subprocess.DEVNULL, stdout=log, stderr=log)
    print('---', datetime.datetime.now().isoformat(timespec='seconds'), flush=True)
    run('git', 'fetch', '-q', 'origin', 'main', cwd=root)
    run('git', 'reset', '-q', '--hard', 'origin/main', cwd=root)
elif publish:
    run('git', 'pull', '--ff-only', '--autostash', cwd=root)

with tempfile.TemporaryDirectory() as tmp:
    new = os.path.join(tmp, 'index.html')
    rel = os.path.join(tmp, 'releases', 'index.html')
    for script, args in (('stats.py', []), ('build.py', [new]), ('evidence.py', [new]), ('design.py', [new, os.path.join(root, pages[0])]), ('releases.py', [rel]), ('recruit.py', [new])):
        sys.stdout.flush()
        run(sys.executable, '-I', os.path.join(here, script), *args, cwd=tmp)
    old, cur = marker(os.path.join(root, pages[0])), marker(new)
    # Never replace a lifetime report with a shorter one.
    if old and (cur[0] > old[0] or cur[1] < old[1]) and '--force' not in sys.argv:
        sys.exit(f'Stopped: local records are smaller than the published report (was {old}, now {cur}). Use --force to override.')
    for src, page in zip((new, rel), pages):
        target = os.path.join(root, page)
        os.makedirs(os.path.dirname(target), exist_ok=True)
        shutil.copyfile(src, target)
print('Rebuilt', *pages)
if publish:
    run('git', 'add', *pages, cwd=root)
    if subprocess.run(['git', 'diff', '--cached', '--quiet', '--', *pages], cwd=root).returncode:
        run('git', 'commit', '-q', '-m', 'Refresh Claude usage report', '--', *pages, cwd=root)
        run('git', 'push', '-q', 'origin', 'HEAD:main', cwd=root)
        print('Published', flush=True)
