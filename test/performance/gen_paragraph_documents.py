"""Documents for measuring how the layout divides paragraphs into lines.
The paragraphs are long, about 15 lines, so that almost every page ends
inside a paragraph, and the paragraph has to be divided there. Their length
varies a little, so that the pages end at different lines.
- plain: the paragraphs are text only;
- inline: the same text with inline tags: short SPAN, A, EM, STRONG and CODE
  inside a line, long ones that go on to the next line, a SPAN with an A
  inside it, and a BR.
Usage: python3 -I test/performance/gen_paragraph_documents.py <output dir> <path to bundle.js> [paragraphs]
  (paragraphs: the size of the documents, 300 by default, about 100 pages)"""
import os
import random
import sys

out, bundle = sys.argv[1], os.path.abspath(sys.argv[2])
paragraphs = int(sys.argv[3]) if len(sys.argv) > 3 else 300
os.makedirs(out, exist_ok=True)

HEAD = '''<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>Paragraphs: {name}</title>
  <style>
    body {{ margin: 0; font-family: sans-serif; font-size: 14px; line-height: 1.4; }}
    a {{ color: #0645ad; }}
    .note {{ background: #fff3c4; }}
    code {{ background: #f4f4f4; }}
  </style>
  <script defer src="{bundle}"></script>
</head>
<body>
'''
TAIL = '''
</body>
</html>
'''

WORDS = ('the layout measures every element and decides where each page ends so '
         'that a paragraph is cut between its lines and never leaves one line alone '
         'at the bottom or at the top of a page').split()


def words(rnd, n):
    return ' '.join(rnd.choice(WORDS) for _ in range(n))


def plain_paragraph(rnd):
    # * About 90 characters in a line, 13 to 17 lines.
    return words(rnd, rnd.randint(190, 260))


def inline_paragraph(rnd):
    parts = []
    while sum(len(p) for p in parts) < rnd.randint(1200, 1550):
        kind = rnd.randrange(9)
        if kind == 0:
            parts.append(f'<span class="note">{words(rnd, 3)}</span>')
        elif kind == 1:
            parts.append(f'<a href="#p{rnd.randrange(1000)}">{words(rnd, 2)}</a>')
        elif kind == 2:
            parts.append(f'<em>{words(rnd, 2)}</em> and <strong>{words(rnd, 1)}</strong>')
        elif kind == 3:
            parts.append(f'<code>{rnd.choice(WORDS)}()</code>')
        elif kind == 4:
            # * Long enough to go on to the next line.
            parts.append(f'<a href="#long{rnd.randrange(1000)}">{words(rnd, 25)}</a>')
        elif kind == 5:
            parts.append(f'<span class="note">{words(rnd, 6)} <a href="#in">{words(rnd, 3)}</a> {words(rnd, 4)}</span>')
        elif kind == 6 and rnd.random() < 0.3:
            parts.append('<br />')
        else:
            parts.append(words(rnd, 12))
    return ' '.join(parts)


def body(make):
    rnd = random.Random(1)
    return ''.join(f'<p id="p{n}">{make(rnd)}</p>\n' for n in range(1, paragraphs + 1))


DOCUMENTS = {
    'plain': body(plain_paragraph),
    'inline': body(inline_paragraph),
}

for name, html in DOCUMENTS.items():
    path = os.path.join(out, f'paragraphs_{name}.html')
    with open(path, 'w') as f:
        f.write(HEAD.format(name=name, bundle=bundle) + html + TAIL)
    print(path)
