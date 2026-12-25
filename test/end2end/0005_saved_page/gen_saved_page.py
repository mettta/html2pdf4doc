"""Writes case_saved.html: case_source.html as the browser saves it after the
layout ("Save page as", the whole page): the current DOM, with the result of
the layout and the script of the library, without shadow roots.
Usage: python3 -I test/end2end/0005_saved_page/gen_saved_page.py  (after npm run build)"""
import os
import sys
import time

# * The script runs with python3 -I, which leaves the repository out of the
# * module search path.
sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..')))
from test.end2end.helpers.browser import start_chrome  # noqa: E402

folder = os.path.dirname(os.path.abspath(__file__))
d = start_chrome()
d.get('file://' + os.path.join(folder, 'case_source.html'))
for _ in range(300):
    if d.execute_script("return !!document.querySelector('html2pdf4doc-root[success]')"):
        break
    time.sleep(0.1)
html = '<!doctype html>\n' + d.execute_script('return document.documentElement.outerHTML')
d.quit()
with open(os.path.join(folder, 'case_saved.html'), 'w') as f:
    f.write(html)
print('case_saved.html', len(html), 'bytes')
