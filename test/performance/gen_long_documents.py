"""Long documents for measuring the layout as a whole: its time, and how
often it can report its progress. The documents differ in structure, not in
content, because the progress must not depend on how a document is built:
- flat: many sections, each element at the top level of the content flow;
- wrapped: the same sections inside one element;
- nested: the same sections inside five elements, one in another;
- table: one table with many rows;
- pre: one block of code with many lines.
Usage: python3 -I test/performance/gen_long_documents.py <output dir> <path to bundle.js> [sections]
  (sections: the size of the documents, 300 by default, about 100 pages)"""
import os
import sys

out, bundle = sys.argv[1], os.path.abspath(sys.argv[2])
sections = int(sys.argv[3]) if len(sys.argv) > 3 else 300
os.makedirs(out, exist_ok=True)

HEAD = '''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Long document: {name}</title>
  <style>
    body {{ margin: 0; font-family: sans-serif; font-size: 14px; line-height: 1.4; }}
    table {{ border-collapse: collapse; width: 100%; }}
    td {{ border: 1px solid #999; padding: 4px; vertical-align: top; }}
    pre {{ background: #f4f4f4; }}
  </style>
  <script defer src="{bundle}"></script>
</head>
<body>
'''
TAIL = '''
</body>
</html>
'''

TEXT = ('The layout measures every element and decides where each page ends. '
        'This sentence repeats to make a paragraph of a few lines. ') * 3


def section(n):
    return (f'<h2>Section {n}</h2>\n'
            f'<p>{TEXT}</p>\n'
            f'<p>{TEXT}</p>\n'
            f'<ul><li>Item one of section {n}</li><li>Item two</li><li>Item three</li></ul>\n')


def sections_html():
    return ''.join(section(n) for n in range(1, sections + 1))


def table_html():
    # * About as many pages as the sections: five rows per section.
    rows = ''.join(
        f'<tr><td>{n}</td><td>Row {n} of the table. {TEXT[:120]}</td></tr>\n'
        for n in range(1, sections * 5 + 1))
    return f'<table><thead><tr><td>#</td><td>Text</td></tr></thead><tbody>\n{rows}</tbody></table>\n'


def pre_html():
    # * About as many pages as the sections: twelve lines per section.
    lines = '\n'.join(f'line {n}: some code of the document' for n in range(1, sections * 12 + 1))
    return f'<pre>{lines}</pre>\n'


DOCUMENTS = {
    'flat': sections_html(),
    'wrapped': f'<div class="wrapper">\n{sections_html()}</div>\n',
    'nested': '<div><div><div><div><div>\n' + sections_html() + '</div></div></div></div></div>\n',
    'table': table_html(),
    'pre': pre_html(),
}

for name, body in DOCUMENTS.items():
    path = os.path.join(out, f'long_{name}.html')
    with open(path, 'w') as f:
        f.write(HEAD.format(name=name, bundle=bundle) + body + TAIL)
    print(path)
