"""End2end cases for table rows joined by a cell with ROWSPAN: a part of
the table does not start inside such a group.
Usage: python3 -I test/end2end/generators/gen_table_rowspan_groups.py
  (writes test/end2end/2000_splitters/2130_table_rowspan_groups)"""
import os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import REPO, table_parts_page
OUT = os.path.join(REPO, 'test/end2end/2000_splitters/2130_table_rowspan_groups')
os.makedirs(OUT, exist_ok=True)


def row(i, lines=3, span=None, first_cell=True):
    text = '<br>'.join(f'<span data-testid="r{i}-line-{k}">Row {i}, line {k}</span>' for k in range(1, lines + 1))
    if span is not None:
        return f'      <tr><td rowspan="{span}" data-testid="span-{i}">Span</td><td>{text}</td></tr>'
    if not first_cell:
        return f'      <tr><td>{text}</td></tr>'
    return f'      <tr><td>Row {i}</td><td>{text}</td></tr>'


def table(rows, tfoot=False):
    return ('  <table data-testid="table">\n'
            '    <thead><tr><th>Name</th><th>Value</th></tr></thead>\n'
            '    <tbody>\n' + '\n'.join(rows) + '\n    </tbody>\n'
            + ('    <tfoot><tr><td data-testid="foot">Footer</td><td>Total</td></tr></tfoot>\n' if tfoot else '')
            + '  </table>')


def overlapping_table():
    """Case 08: a table of three columns, where the ROWSPAN of row 7 (first
    column) covers row 8, and the ROWSPAN of row 8 (second column) covers
    row 9. Each other row has three cells of its own."""
    def text(i):
        return '<br>'.join(f'<span data-testid="r{i}-line-{k}">Row {i}, line {k}</span>' for k in range(1, 4))
    rows = []
    for i in range(1, 11):
        if i == 7:
            rows.append(f'      <tr><td rowspan="2" data-testid="span-7">Span</td><td>Row 7</td><td>{text(7)}</td></tr>')
        elif i == 8:
            rows.append(f'      <tr><td rowspan="2" data-testid="span-8">Span</td><td>{text(8)}</td></tr>')
        elif i == 9:
            rows.append(f'      <tr><td>Row 9</td><td>{text(9)}</td></tr>')
        else:
            rows.append(f'      <tr><td>Row {i}</td><td>Row {i}</td><td>{text(i)}</td></tr>')
    return ('  <table data-testid="table">\n'
            '    <thead><tr><th>Name</th><th>Kind</th><th>Value</th></tr></thead>\n'
            '    <tbody>\n' + '\n'.join(rows) + '\n    </tbody>\n  </table>')


cases = {
    '01': ('A page break inside a ROWSPAN group', '''
    10 rows of 3 lines; row 8 has a cell with rowspan=2 that covers row 9.
    Page 1 has room for 8 rows. The part must not start at row 9: the group
    of rows 8 and 9 goes to page 2 whole.
    Expected: 2 pages; row 7 on page 1; rows 8 and 9 on page 2.''',
     table([row(i, span=2 if i == 8 else None, first_cell=(i != 9)) for i in range(1, 11)])),
    '02': ('A tall row covered by a ROWSPAN', '''
    7 rows; row 5 has a cell with rowspan=2 that covers row 6, and row 6 has
    20 lines. The group does not fit on page 1. Row 6 is not cut, which
    would cut the group: the group goes to page 2 whole.
    Expected: 3 pages; row 4 on page 1; rows 5 and 6 on page 2; row 7 on page 3.''',
     table([row(i, lines=20 if i == 6 else 3, span=2 if i == 5 else None, first_cell=(i != 6))
            for i in range(1, 8)])),
    '03': ('A TFOOT after a ROWSPAN group', '''
    8 rows of 3 lines; row 7 has a cell with rowspan=2 that covers row 8,
    the last row. The TFOOT does not fit under the rows on page 1. The last
    row moves to page 2 with the TFOOT, and the rest of its group goes too.
    Expected: 2 pages; row 6 on page 1; rows 7 and 8 and the TFOOT on page 2.''',
     table([row(i, span=2 if i == 7 else None, first_cell=(i != 8)) for i in range(1, 9)], tfoot=True)),
    '04': ('A ROWSPAN group taller than a page', '''
    Row 1 has a cell with rowspan=3 that covers rows 2 and 3, each of
    10 lines: the group is taller than a page. It cannot go to a part where
    it has more room, and a cut inside it would break the cell. The group
    takes a part of its own and is reduced as one block to fit the page.
    The user is warned.
    Expected: 2 pages; rows 1 to 3 on page 1; row 4 on page 2.''',
     table([row(1, lines=10, span=3), row(2, lines=10, first_cell=False), row(3, lines=10, first_cell=False), row(4)])),
    '05': ('A ROWSPAN group taller than a page, in the middle of a table', '''
    3 rows, then a group of 3 rows of 10 lines joined by rowspan=3, then
    2 rows. The group moves to page 2, where it is still taller than the
    page: it is reduced there as one block, and the rows after it go on.
    Expected: 3 pages; row 3 on page 1; the group on page 2; row 7 on page 3.''',
     table([row(1), row(2), row(3), row(4, lines=10, span=3), row(5, lines=10, first_cell=False),
            row(6, lines=10, first_cell=False), row(7), row(8)])),
    '06': ('A ROWSPAN group taller than a page, before the TFOOT', '''
    2 rows, then a group of 3 rows of 10 lines joined by rowspan=3, then the
    TFOOT. The group moves to page 2 and is reduced there as one block, with
    the TFOOT in the same part: the TFOOT does not go on alone.
    Expected: 2 pages; row 2 on page 1; the group and the TFOOT on page 2.''',
     table([row(1), row(2), row(3, lines=10, span=3), row(4, lines=10, first_cell=False),
            row(5, lines=10, first_cell=False)], tfoot=True)),
    '07': ('A page break inside a group of ROWSPAN=0', '''
    The same as case 01, where the cell of row 8 has rowspan=0: it spans
    to the end of the TBODY, rows 9 and 10. Page 1 has room for 8 rows. The
    part must not start inside the group: rows 8 to 10 go to page 2 whole.
    Expected: 2 pages; row 7 on page 1; rows 8, 9 and 10 on page 2.''',
     table([row(i, span=0 if i == 8 else None, first_cell=(i < 8)) for i in range(1, 11)])),
    '08': ('A page break inside two ROWSPAN groups that overlap', '''
    10 rows of 3 lines in three columns. Row 7 has a cell with rowspan=2
    that covers row 8, and row 8 has a cell with rowspan=2 in the next
    column that covers row 9. The two groups share row 8, so rows 7 to 9
    are one group: a part that starts at row 8 would cut the cell of row 7,
    and a part that starts at row 9 would cut the cell of row 8.
    Page 1 has room for 8 rows, as in case 01: the page break falls at
    row 9, inside the second group.
    Expected: 2 pages; row 6 on page 1; rows 7, 8 and 9 on page 2.''',
     overlapping_table()),
}

for name, (title, comment, body) in cases.items():
    with open(os.path.join(OUT, f'case_{name}.html'), 'w') as f:
        f.write(table_parts_page('gen_table_rowspan_groups.py', title, comment, body))
