"""End2end cases for a page break inside a row of a table or a grid.
A forced page break, or a page break asked before or after an element, is
not followed inside a row: a forced page break is a break of the flow of the
page, not a break of a structure of several columns. A row is cut in all its
columns at once, and a break in one column has no place in the others, while
breaks in several columns may not match. The row is laid out as without the
break, and the user is told (a layout issue). See docs/UNSUPPORTED.md.
The heights are set by the fixtures: lines of 20px, no padding.
Usage: python3 -I test/end2end/generators/gen_table_grid_page_break_in_row.py
  (writes test/end2end/2000_splitters/2375_table_grid_page_break_in_row)"""
import os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import REPO, BODY_STYLE, head

GENERATOR = 'gen_table_grid_page_break_in_row.py'
OUT = os.path.join(REPO, 'test/end2end/2000_splitters/2375_table_grid_page_break_in_row')

STYLE = '''  p {
    margin: 0;
    line-height: 20px;
  }

  .table {
    width: 100%;
    border-collapse: collapse;
  }

  .table > tbody > tr > td {
    padding: 0;
    vertical-align: top;
    border: 1px solid #006;
  }

  .grid {
    display: grid;
    grid-template-columns: 200px minmax(0, 1fr);
    border: 1px solid #006;
  }
'''

BREAK = '<html2pdf4doc-print-forced-page-break></html2pdf4doc-print-forced-page-break>'


def lines(first, last, prefix='p', cls=None, last_cls=None):
    """Lines of 20px; cls: a class of the first line, last_cls: a class of
    the last line."""
    out = []
    for i in range(first, last + 1):
        attr = f' class="{cls}"' if cls and i == first else ''
        attr = f' class="{last_cls}"' if last_cls and i == last else attr
        out.append(f'<p data-testid="{prefix}{i}"{attr}>{prefix.upper()} line {i}</p>')
    return ''.join(out)


def table(a, b):
    return (f'  <table class="table" data-testid="table"><tbody>\n'
            f'    <tr><td style="width: 200px">{a}</td><td>{b}</td></tr>\n'
            f'  </tbody></table>\n'
            f'  <div data-testid="closer">Closer</div>')


def rows_table(cells, thead=False):
    """A table with one row for each item of cells. An item is the content
    of the first cell, and the second cell has one word, or a pair: the
    contents of the two cells."""
    head_html = ('    <thead><tr><th>Head 1</th><th>Head 2</th></tr></thead>\n'
                 if thead else '')
    pairs = [c if isinstance(c, tuple) else (c, 'Short') for c in cells]
    rows = ''.join(f'    <tr><td style="width: 200px">{a}</td><td>{b}</td></tr>\n'
                   for a, b in pairs)
    return (f'  <table class="table" data-testid="table">\n{head_html}    <tbody>\n'
            f'{rows}    </tbody>\n  </table>\n'
            f'  <div data-testid="closer">Closer</div>')


def grid(a, b):
    return (f'  <div class="grid" data-testid="grid">\n'
            f'    <div>{a}</div><div>{b}</div>\n'
            f'  </div>\n'
            f'  <div data-testid="closer">Closer</div>')


def rows_grid(firsts):
    """A grid with one row for each item of firsts: the item is the content
    of the first cell of the row, and the second cell has one word."""
    items = ''.join(f'    <div>{first}</div><div>Short</div>\n' for first in firsts)
    return (f'  <div class="grid" data-testid="grid">\n{items}  </div>\n'
            f'  <div data-testid="closer">Closer</div>')


CASES = {
    '01': dict(
        title='Forced page break in a cell of a table that fits on a page: not followed',
        body=table(lines(1, 5) + BREAK + lines(6, 10), 'Short'),
        comment='''
    A table of one row: lines 1-10 in the first cell, with a forced page
    break after line 5, and one word in the second cell. The table fits on
    page 1.
    Expected: the break is not followed: the whole table on page 1, one
    page, and a layout issue about the break.
    Before, the page started at the break inside the cell, and the row went
    on at the top of page 2.'''),
    '02': dict(
        title='Forced page break in an item of a grid that fits on a page: not followed',
        body=grid(lines(1, 5) + BREAK + lines(6, 10), 'Short'),
        comment='''
    The same as case 01 in a grid.
    Expected: the whole grid on page 1, one page, and a layout issue about
    the break.'''),
    '03': dict(
        title='Forced page break in a tall row: the row is cut as without it',
        body=table(lines(1, 5) + BREAK + lines(6, 40), 'Short'),
        comment='''
    A table row taller than a page: lines 1-40 in the first cell, with
    a forced page break after line 5. The row is cut by the page, as
    without the break: lines 1-25 on page 1, the rest on page 2.
    Expected: line 6 on page 1, line 40 on page 2, two pages, and a layout
    issue about the break.
    Before, the row was cut at the break, and the page layout followed the
    break too: page 2 was left empty.'''),
    '04': dict(
        title='Forced page breaks in two columns of a tall row: the row is cut as without them',
        body=table(lines(1, 5) + BREAK + lines(6, 40), lines(1, 15, 'q') + BREAK + lines(16, 30, 'q')),
        comment='''
    The row of case 03, where the second cell has lines Q 1-30 with a forced
    page break after line 15: the breaks of the two columns do not match.
    The row is cut by the page, as without them.
    Expected: lines 6 and Q 16 on page 1, two pages, nothing past the bottom
    of a page, and a layout issue about each break.
    Before, page 2 was left empty, and the content went past the bottom of
    pages 3 and 4.'''),
    '05': dict(
        title='Page break before an element in a cell: not followed',
        body=table(lines(1, 5) + lines(6, 10, cls='new-page'), 'Short'),
        script_attrs="\n    data-page-break-before-selectors='.new-page'",
        comment='''
    The user asks for a page break before elements of the class new-page
    (data-page-break-before-selectors). Line 6, in the middle of a cell of
    a table that fits on page 1, has this class.
    Expected: the break is not followed: the whole table on page 1, and
    a layout issue about the break.'''),
    '06': dict(
        title='Page break before the first element of a table: the break goes before the table',
        body='  <p data-testid="before">A line before the table.</p>\n'
             + table(lines(1, 10, cls='new-page'), 'Short'),
        script_attrs="\n    data-page-break-before-selectors='.new-page'",
        comment='''
    The element with the class new-page is the first line of the first cell
    of the first row: the break before it is the break before the whole
    table, and that break is not inside a row. It is followed.
    Expected: the line before the table on page 1, the table on page 2, and
    no layout issue about a break in a row.'''),
    '07': dict(
        title='Page break before the first element of a row that is not the first: not followed',
        body=rows_table(['Row 1', lines(1, 5, cls='new-page'), 'Row 3']),
        script_attrs="\n    data-page-break-before-selectors='.new-page'",
        comment='''
    A table of three rows. Line 1, the first element of the first cell of
    row 2, has the class new-page. The search for a better place of the
    break climbs from line 1 to the row, its first parent that it starts,
    and stops there: the row is not the first in the TBODY. A break there
    would be a break between two rows inside the table.
    Expected: the break is not followed: the whole table on page 1, one
    page, and a layout issue about the break.'''),
    '08': dict(
        title='Page break before the first element of the TBODY of a table with a THEAD: not followed',
        body=rows_table([lines(1, 5, cls='new-page'), 'Row 2'], thead=True),
        script_attrs="\n    data-page-break-before-selectors='.new-page'",
        comment='''
    A table with a THEAD. Line 1, the first element of the first cell of the
    first row of the TBODY, has the class new-page. The search for a better
    place of the break climbs from line 1 up to the TBODY and stops there:
    the THEAD is before it. A break there would be a break between the THEAD
    and the TBODY inside the table.
    Expected: the break is not followed: the whole table on page 1, one
    page, and a layout issue about the break.'''),
    '09': dict(
        title='Page break after the last element of a row that is not the last: not followed',
        body=rows_table(['Row 1', ('Row 2', lines(1, 5, last_cls='end-page')), 'Row 3']),
        script_attrs="\n    data-page-break-after-selectors='.end-page'",
        comment='''
    A table of three rows. Line 5, the last element of the second (last)
    cell of row 2, has the class end-page
    (data-page-break-after-selectors). The search for a better place of the
    break climbs from line 5 to the row, its last parent that it ends, and
    stops there: the row is not the last in the TBODY. A break there would
    be a break between two rows inside the table.
    Expected: the break is not followed: the whole table on page 1, one
    page, and a layout issue about the break.'''),
    '10': dict(
        title='Page break before the first element of an item that starts a row of a grid: not followed',
        body=rows_grid(['Row 1', lines(1, 5, cls='new-page')]),
        script_attrs="\n    data-page-break-before-selectors='.new-page'",
        comment='''
    The grid version of case 07: a grid of two rows. Line 1, the first
    element of the item that starts row 2, has the class new-page. The
    search for a better place of the break climbs from line 1 to the item
    and stops there: the item is not the first in the grid. A break there
    would be a break between two rows inside the grid.
    Expected: the break is not followed: the whole grid on page 1, one page,
    and a layout issue about the break.'''),
}

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name, c in CASES.items():
        page = (head(GENERATOR, c['title'], c.get('script_attrs', ''))
                + '<style>\n' + BODY_STYLE + '\n' + STYLE + '</style>\n\n'
                + f'<body>\n  <!--{c["comment"]}\n  -->\n{c["body"]}\n</body>\n\n</html>\n')
        with open(os.path.join(OUT, f'case_{name}.html'), 'w') as f:
            f.write(page)
    print(len(CASES), 'cases in', OUT)
