"""End2end cases for the split label height option (data-split-label-height).
Usage: python3 -I test/end2end/generators/gen_split_label_height.py
  (writes test/end2end/2000_splitters/2098_split_label_height)"""
import os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import REPO, table_parts_page

OUT = os.path.join(REPO, 'test/end2end/2000_splitters/2098_split_label_height')
os.makedirs(OUT, exist_ok=True)


rows = '\n'.join(f'      <tr><td data-testid="row-{i}">Row {i}</td><td>Value {i}</td></tr>' for i in range(1, 41))
BODY = ('  <table data-testid="table">\n    <thead><tr><th>Name</th><th>Value</th></tr></thead>\n'
        f'    <tbody>\n{rows}\n    </tbody>\n  </table>')

cases = {
    '01': ('Split labels turned off with 0', '0', 'no split labels'),
    '02': ('Split labels turned off with an empty value', '', 'no split labels'),
    '03': ('Split labels 1px high', '1', 'split labels, read as 1px'),
    '04': ('Split labels 16px high', '16px', 'split labels of 16px'),
}

for name, (title, value, expected) in cases.items():
    comment = f'''
    A table of 40 rows on 2 pages, with data-split-label-height="{value}".
    Expected: {expected}.'''
    extra = f"\n    data-split-label-height='{value}'"
    with open(os.path.join(OUT, f'case_{name}.html'), 'w') as f:
        f.write(table_parts_page('gen_split_label_height.py', title, comment, BODY, extra))
