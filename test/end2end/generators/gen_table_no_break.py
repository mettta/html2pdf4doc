"""End2end cases for no-break rows of a table.
A TR that the user does not allow to split (data-no-break-selectors) is
not cut: it moves to the next page as one block, and when it is taller than
a page, its cells are reduced to fit there. This is how a no-break cell
works too, and how the rows of a ROWSPAN group are kept whole.
The no-break rows are marked by the class keep.
The heights are set by the fixtures: rows of one line of 20px, no borders,
no padding; the signposts are on (24px). A page has 500px for the content.
Usage: python3 -I test/end2end/generators/gen_table_no_break.py
  (writes test/end2end/2000_splitters/2175_table_no_break)"""
import os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import REPO, BODY_STYLE, head

GENERATOR = 'gen_table_no_break.py'
OUT = os.path.join(REPO, 'test/end2end/2000_splitters/2175_table_no_break')

STYLE = '''  p {
    margin: 0;
    line-height: 20px;
  }

  .table {
    width: 100%;
    border-collapse: collapse;
  }

  .table td {
    padding: 0;
    vertical-align: top;
    line-height: 20px;
    box-shadow: inset 0 -1px #99c;
  }

  tfoot td {
    background: #def;
  }
'''


def row(i, first=None, cls=None):
    """A row: its first cell holds the id (r1, r2...) or `first`."""
    attr = f' class="{cls}"' if cls else ''
    return (f'      <tr data-testid="r{i}"{attr}><td style="width: 200px">{first or f"Row {i}"}</td>'
            f'<td>Value</td></tr>')


def lines(first, last):
    return ''.join(f'<p data-testid="p{i}">Line {i}</p>' for i in range(first, last + 1))


def table(rows, tfoot=False):
    foot = ('    <tfoot><tr><td data-testid="foot">Footer</td><td>Total</td></tr></tfoot>\n'
            if tfoot else '')
    return ('  <table class="table" data-testid="table">\n    <tbody>\n'
            + '\n'.join(rows)
            + f'\n    </tbody>\n{foot}  </table>\n  <div data-testid="closer">Closer</div>')


def plain(first, last):
    return [row(i) for i in range(first, last + 1)]


CASES = {
    '01': dict(
        title='No-break TR taller than a page: moved and reduced whole',
        body=table(plain(1, 2) + [row(3, lines(1, 40), cls='keep')] + plain(4, 5)),
        comment='''
    Rows 1-2, then row 3, a no-break TR with lines 1-40 of 20px (800px),
    taller than a page.
    Expected: row 3 is not cut: it moves to page 2 whole, with all its lines
    there, reduced to fit the page; nothing past the bottom of a page.
    Before, the row was cut: lines 1-21 on page 1, the rest on page 2.'''),
    '02': dict(
        title='No-break TR that fits on a page, but not in the rest of it: moved whole',
        body=table(plain(1, 10) + [row(11, lines(1, 15), cls='keep')] + plain(12, 13)),
        comment='''
    Rows 1-10 (200px), then row 11, a no-break TR with lines 1-15 (300px).
    Under row 10 there are 500 - 200 - 24 = 276px (less the signpost below
    the part): the row does not fit there, but it fits on a page.
    Expected: row 11 moves to page 2 whole, not reduced; row 10 ends page 1.
    Before, the row was cut: its first lines on page 1.'''),
    '03': dict(
        title='No-break TR before the TFOOT: not cut for the TFOOT, moved with it',
        body=table(plain(1, 10) + [row(11, lines(1, 15), cls='keep')], tfoot=True),
        comment='''
    Rows 1-10 (200px), then row 11, the last row, a no-break TR with lines
    1-15 (300px), then a TFOOT of one line. The row ends exactly at the
    bottom of page 1 (the last part has no signpost below it), and the
    TFOOT does not fit under it. The usual rule for the TFOOT would cut the
    row, so that its last piece goes to page 2 with the TFOOT. A no-break
    row is not cut: it moves to page 2 with the TFOOT.
    Expected: row 10 on page 1; row 11, all its lines and the TFOOT on page 2.
    Before, the row was cut, and its last lines went with the TFOOT.'''),
}

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    script_attrs = "\n    data-no-break-selectors='.keep'"
    for name, c in CASES.items():
        page = (head(GENERATOR, c['title'], script_attrs)
                + '<style>\n' + BODY_STYLE + '\n' + STYLE + '</style>\n\n'
                + f'<body>\n  <!--{c["comment"]}\n  -->\n{c["body"]}\n</body>\n\n</html>\n')
        with open(os.path.join(OUT, f'case_{name}.html'), 'w') as f:
            f.write(page)
    print(len(CASES), 'cases in', OUT)
