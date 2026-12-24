"""Measure the layout of long documents (see gen_long_documents.py)
with one or more builds: the total time of the library, the number of pages,
and when the progress messages reach Python while the layout runs.
The builds take turns on every round, so that a change in the load of the
computer affects all of them alike.
Usage: python3 -I test/performance/measure_long.py <dir with long_*.html> <rounds> name=path/to/bundle.js [name=...]
"""
import glob
import json
import os
import re
import statistics
import sys
import time

# * The script runs with python3 -I, which leaves the repository out of the
# * module search path.
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..')))
from test.end2end.helpers.browser import start_chrome  # noqa: E402

docs_dir, rounds = sys.argv[1], int(sys.argv[2])
builds = dict(arg.split('=', 1) for arg in sys.argv[3:])

# * Do not wait for the page to load in get(): the layout starts on load and
# * may run for minutes. Each command may also wait for the layout, while
# * it runs without a pause, so the commands get a long timeout.
d = start_chrome(window_size='1400,1000', page_load_strategy='none', browser_logs=True)
d.command_executor._client_config.timeout = 900


def message_text(entry):
    # * Chrome gives "url line:col "text"", with the text in quotes.
    m = re.search(r'"(.*)"', entry['message'])
    return m.group(1) if m else entry['message']


def run(doc, bundle):
    html = open(doc).read()
    html = re.sub(r'<script defer src="[^"]*"', f'<script defer src="{os.path.abspath(bundle)}"', html)
    path = doc[:-5] + '-measure.html'
    open(path, 'w').write(html)
    d.get('file://' + path)
    start = time.time()
    progress, total_ms, pages = [], None, None
    while time.time() - start < 600:
        for entry in d.get_log('browser'):
            text = message_text(entry)
            if 'Progress' in text:
                progress.append(round(time.time() - start, 2))
            m = re.search(r'Total time: ([\d.]+) ?(ms|s)', text)
            if m:
                total_ms = float(m.group(1)) * (1000 if m.group(2) == 's' else 1)
            m = re.search(r'Page count:\D*(\d+)', entry['message'])
            if m:
                pages = int(m.group(1))
        if total_ms is not None:
            break
        time.sleep(0.05)
    os.remove(path)
    return {'total_ms': total_ms, 'pages': pages, 'progress_at': progress}


results = {}
for doc in sorted(glob.glob(os.path.join(docs_dir, 'long_*.html'))):
    if doc.endswith('-measure.html'):
        continue
    name = os.path.basename(doc)[5:-5]
    for _ in range(rounds):
        for build, bundle in builds.items():
            results.setdefault(name, {}).setdefault(build, []).append(run(doc, bundle))

d.quit()

for name, by_build in results.items():
    for build, runs in by_build.items():
        times = [r['total_ms'] for r in runs if r['total_ms']]
        pages = {r['pages'] for r in runs}
        gaps = []
        for r in runs:
            at = r['progress_at']
            gaps += [b - a for a, b in zip(at, at[1:])]
        progress_note = (f", progress messages {len(runs[-1]['progress_at'])}, "
                         f"largest gap {max(gaps):.2f}s" if gaps else '')
        print(f"{name:8} {build:10} pages {sorted(pages)} median {statistics.median(times):8.0f} ms "
              f"(runs {', '.join(f'{t:.0f}' for t in times)}){progress_note}")

with open(os.path.join(docs_dir, 'measure.json'), 'w') as f:
    json.dump(results, f, indent=1)
