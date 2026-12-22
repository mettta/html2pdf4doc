"""End2end cases for an element in a cell of a cut row that is split by
its own splitter by rows: a table in a grid cell, a grid in a table cell,
a cell that is itself a table or a grid (cases 05-07), and a grid inside
a grid, which is not split (cases 08-10), and a nested table that is split
only for the plan of its row that is used (case 11).
The slicer cuts the content of a cell into the parts of the row, and asks
such an element to split itself in the part where it starts. The element
gets the window of that part: its bottom, in the coordinates the element
is measured in (from the box of the cell).
A PRE is split into lines, which the slicer places itself, so it does not
take a window, and it is not here.
The heights are set by the fixtures: lines of 20px, nested table rows and
nested grid rows of 20px, no borders, no padding unless a case says so.
Usage: python3 -I test/end2end/generators/gen_table_grid_nested_split.py
  (writes test/end2end/2000_splitters/2370_table_grid_nested_split)"""
import os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import REPO, BODY_STYLE, head

GENERATOR = 'gen_table_grid_nested_split.py'
OUT = os.path.join(REPO, 'test/end2end/2000_splitters/2370_table_grid_nested_split')

STYLE = '''  p {
    margin: 0;
    line-height: 20px;
  }

  .grid {
    display: grid;
    grid-template-columns: 80px minmax(0, 1fr);
  }

  .grid > div {
    padding: 0;
  }

  .outer {
    width: 100%;
    border-collapse: collapse;
  }

  .outer > tbody > tr > td {
    padding: 0;
    vertical-align: top;
  }

  .nested {
    border-collapse: collapse;
  }

  .nested > thead > tr > td,
  .nested > tbody > tr > td {
    padding: 0 8px;
    height: 20px;
    line-height: 20px;
    background: #fda;
  }

  .inner {
    display: grid;
    grid-template-columns: 1fr 1fr;
  }

  .inner > div {
    line-height: 20px;
    background: #fda;
  }
'''


def lines(first, last, indent=6):
    return '\n'.join(f'{" " * indent}<p data-testid="p{i}">Line {i}</p>' for i in range(first, last + 1))


def nested_table(rows, indent=6, thead=False):
    pad = ' ' * indent
    head = '<thead><tr><td data-testid="nh">Head</td></tr></thead>' if thead else ''
    body = ''.join(f'<tr><td data-testid="n{i}">Nested row {i}</td></tr>' for i in range(1, rows + 1))
    return f'{pad}<table class="nested" data-testid="nested">{head}<tbody>{body}</tbody></table>'


def nested_grid(rows, indent=6):
    pad = ' ' * indent
    cells = ''.join(f'<div data-testid="g{i}">Grid row {i}</div><div>Second</div>' for i in range(1, rows + 1))
    return f'{pad}<div class="inner" data-testid="nested">{cells}</div>'


def grid(content, cell_style='', grid_style=''):
    style = f' style="{cell_style}"' if cell_style else ''
    outer_style = f' style="{grid_style}"' if grid_style else ''
    return f'''  <div class="grid" data-testid="grid"{outer_style}>
    <div>Key</div>
    <div data-testid="cell"{style}>
{content}
    </div>
  </div>
  <div data-testid="closer">Closer</div>'''


def two_tables_part(tid):
    """A table of 30 rows of 20px, without a THEAD."""
    body = ''.join(f'<tr><td data-testid="{tid}{i}">{tid.upper()} row {i}</td></tr>' for i in range(1, 31))
    return f'<table class="nested" data-testid="t{tid}"><tbody>{body}</tbody></table>'


def two_tables(pusher, first='a', second='b'):
    """A pusher, then a grid row of two equal cells, each holding only
    a table of 30 rows of 20px: table a has no THEAD, table b has one.
    `first` and `second` set their order."""
    def table_of(tid):
        head = f'<thead><tr><td>Head {tid}</td></tr></thead>' if tid == 'b' else ''
        body = ''.join(f'<tr><td data-testid="{tid}{i}">{tid.upper()} row {i}</td></tr>' for i in range(1, 31))
        return f'<table class="nested" data-testid="t{tid}">{head}<tbody>{body}</tbody></table>'
    return f'''  <div data-testid="pusher" filler style="height: {pusher}px"></div>
  <div class="grid" data-testid="grid" style="grid-template-columns: 1fr 1fr">
    <div>{table_of(first)}</div>
    <div>{table_of(second)}</div>
  </div>
  <div data-testid="closer">Closer</div>'''


def grid_with_span_note(pusher):
    """A pusher, then a grid where the first cell spans rows 1 and 2
    (grid-row: span 2, without the numbers of the rows) and holds a line and
    a grid of 40 rows, then 22 rows of a key and a value."""
    rows = ''.join(f'    <div data-testid="k{i}">Key {i}</div><div>Value {i}</div>\n' for i in range(3, 25))
    return (f'  <div data-testid="pusher" filler style="height: {pusher}px"></div>\n'
            f'  <div class="grid" data-testid="grid">\n'
            f'    <div data-testid="span" style="grid-row: span 2">Spanning\n{nested_grid(40)}\n    </div>\n'
            f'    <div data-testid="v1">Value 1</div>\n    <div data-testid="v2">Value 2</div>\n'
            f'{rows}  </div>\n  <div data-testid="closer">Closer</div>')


def table_with_tall_first_row(tid='n', first_row_cls=None, indent=6):
    """A table of 10 rows: the first row holds lines 1-20 of 20px, the
    others one line each. first_row_cls: a class of the first row."""
    lines = ''.join(f'<p data-testid="l{i}">Line {i}</p>' for i in range(1, 21)) if tid == 'n' \
        else ''.join(f'<p>Line {i}</p>' for i in range(1, 21))
    cls = f' class="{first_row_cls}"' if first_row_cls else ''
    rows = ''.join(f'<tr><td data-testid="{tid}{i}">Nested row {i}</td></tr>' for i in range(2, 11))
    table_id = 'nested' if tid == 'n' else f't{tid}'
    return (f'{" " * indent}<table class="nested" data-testid="{table_id}"><tbody>'
            f'<tr{cls}><td data-testid="{tid}1">{lines}</td></tr>{rows}</tbody></table>')


def outer_table(content):
    return f'''  <table class="outer" data-testid="outer">
    <tbody>
      <tr>
        <td style="width: 80px">Key</td>
        <td data-testid="cell">
{content}
        </td>
      </tr>
    </tbody>
  </table>
  <div data-testid="closer">Closer</div>'''


def grid_with_item(item):
    """A grid of two rows: r1 of one line, and a row where the second item
    is itself a table or a grid (`item`)."""
    return f'''  <div class="grid" data-testid="grid">
    <div data-testid="r1">Row 1</div>
    <div>First row of the grid.</div>
    <div>Key</div>
{item}
  </div>
  <div data-testid="closer">Closer</div>'''


def grid_with_short_table_item():
    """A grid of one row: lines 1-40 in the first item, and a short table of
    5 rows as the second item."""
    return f'''  <div class="grid" data-testid="grid">
    <div data-testid="cell">
{lines(1, 40)}
    </div>
{nested_table(5, 4)}
  </div>
  <div data-testid="closer">Closer</div>'''


def table_with_grid(rows, indent=6):
    """A table of one row with a grid of `rows` rows in its cell."""
    pad = ' ' * indent
    return (f'{pad}<table class="outer" data-testid="mid"><tbody><tr><td>\n'
            + nested_grid(rows, indent + 2) + f'\n{pad}</td></tr></tbody></table>')


def grid_with_box_and_table():
    """A pusher of 350px, then a grid of one row: an empty block of 300px in
    the first item, and a table of 20 rows of 20px in the second."""
    return f'''  <div data-testid="pusher" filler style="height: 350px"></div>
  <div class="grid" data-testid="grid">
    <div><div data-testid="box" style="height: 300px; background: #99c"></div></div>
    <div data-testid="cell">
{nested_table(20)}
    </div>
  </div>
  <div data-testid="closer">Closer</div>'''


# * The room of the first part of the nested table in cases 03 and 04: the
# * page less the top padding of the cell (40px) and the signpost below the
# * part (24px), for the spacer and 16 rows of 20px.
FIRST_SPACER = 500 - 40 - 24 - 16 * 20   # 116

CASES = {
    '01': dict(
        title='Grid cell: a table in the second part of the cell starts in that part',
        body=grid(lines(1, 30) + '\n' + nested_table(40)),
        comment='''
    A table in a grid cell is split with the cut row, in the part of the
    cell where it starts. Here that is the second part: lines 1-25 of the
    cell fill page 1, and lines 26-30 (100px) stand at the top of page 2.
    The table has 40 rows of 20px, more than the room left on page 2, and
    its rows can be split between pages.
    Expected: the first rows of the table on page 2, under line 30.
    Before, the table got the window of the first part of the cell, which
    ends above the table, so it moved whole to page 3 and left most of
    page 2 empty.'''),
    '02': dict(
        title='Table cell: a grid in the second part of the cell starts in that part',
        body=outer_table(lines(1, 30, 10) + '\n' + nested_grid(40, 10)),
        comment='''
    The same as case 01 with a grid of 40 rows of 20px in a table cell.
    The grid is split by its rows with the cut row, in the part of the
    cell where it starts: the second part, where lines 26-30 of the cell
    stand at the top of page 2.
    Expected: the first rows of the grid on page 2, under line 30.
    Before, the grid got the window of the first part of the cell, so it
    moved whole to page 3.'''),
    '03': dict(
        title='Grid cell with a top padding: a table in the first part fills it exactly',
        body=grid(f'      <div data-testid="spacer" style="height: {FIRST_SPACER}px"></div>\n' + nested_table(40),
                  'padding-top: 40px'),
        comment=f'''
    The window of a table in a grid cell is counted from the box of the
    cell, as the table measures its own top: the top padding of the cell
    is counted once.
    The cell has a top padding of 40px, then a spacer of {FIRST_SPACER}px and
    a table of 40 rows of 20px. The first part of the table has a signpost
    below it (24px), so it has 500 - 40 - {FIRST_SPACER} - 24 = 320px:
    16 rows fit exactly. The spacer is an artificial block: it sets the
    room left for the table to a whole number of rows.
    Expected: rows 1-16 of the table on page 1, row 17 starts page 2.
    This is the edge of case 04.
    Before, the padding was taken from the window twice, and only rows
    1-14 were on page 1.'''),
    '04': dict(
        title='Grid cell with a top padding: 1px more, one row less',
        body=grid(f'      <div data-testid="spacer" style="height: {FIRST_SPACER + 1}px"></div>\n' + nested_table(40),
                  'padding-top: 40px'),
        comment=f'''
    The cell of case 03 with a spacer 1px taller: {FIRST_SPACER + 1}px. Row 16
    of the table does not fit on page 1 by 1px.
    Expected: rows 1-15 of the table on page 1, row 16 starts page 2.'''),
    '05': dict(
        title='Grid item that is a table, taller than a page: kept whole and reduced',
        body=grid_with_item(nested_table(30, 4)),
        comment='''
    A table that is an item of a grid, not a table inside a cell, is not
    split yet: its splitter would put its parts into the grid, out of the
    cell. Until it is, the cell is laid out as one block, and the user is
    told (a layout issue).
    The grid has a row of one line, then a row where the second item is a
    table of 30 rows of 20px (600px), taller than a page.
    Expected: no error; the table is whole on page 2, reduced to fit the
    page; a layout issue about the table, and no overflow.
    Before, the layout stopped with an error.'''),
    '06': dict(
        title='Grid item that is a short table: the row is cut by its other item',
        body=grid_with_short_table_item(),
        comment='''
    The row of a grid where one item is a table (5 rows of 20px) and the
    other is lines 1-40 of 20px (800px). The row is cut by the lines, and
    the table, which is not split, is whole in the first piece of the row.
    Expected: no error; lines 1-25 on page 1, the rest on page 2; the whole
    table on page 1.
    Before, the layout stopped with an error.'''),
    '07': dict(
        title='Grid item that is a grid, taller than a page: kept whole and reduced',
        body=grid_with_item(nested_grid(30, 4)),
        comment='''
    The same as case 05 with a grid as the item: a grid of 30 rows of 20px
    (600px) in a row of the outer grid.
    Expected: no error; the inner grid is whole on page 2, reduced to fit
    the page; a layout issue about it, and no overflow.'''),
    '08': dict(
        title='Grid in a grid cell, longer than a page: replaced with a note',
        body=grid(lines(1, 10) + '\n' + nested_grid(40)),
        comment='''
    A grid inside a cell of another grid is not split yet: both grids are
    split by one object, which keeps the state of the current split, and
    splitting the inner grid would break the outer split. The rule is the
    one of a table in a table cell: an inner grid that fits on a page,
    reduced no more than to 80% of its height, is kept whole; a longer one
    is replaced with a note.
    The cell has lines 1-10 of 20px, then a grid of 40 rows of 20px (800px).
    Expected: no error; the inner grid is replaced with the note.
    Before, the layout stopped with an error.'''),
    '09': dict(
        title='Short grid in a grid cell: kept whole, moves to the next page',
        body=grid(lines(1, 15) + '\n' + nested_grid(20) + '\n' + lines(16, 17)),
        comment='''
    The short inner grid is kept whole, as a block that cannot be split,
    and placed like an image.
    The cell has lines 1-15 of 20px (300px), then a grid of 20 rows of 20px
    (400px), then lines 16-17. 200px are left on page 1 under line 15: the
    grid would keep only half of its height there, and that is less than
    half of a page, so it is not reduced and moves on.
    Expected: no error; lines 1-15 on page 1; the whole inner grid on
    page 2, not reduced.
    Before, the layout stopped with an error.'''),
    '10': dict(
        title='Grid in a table in a grid cell, longer than a page: replaced with a note',
        body=grid(lines(1, 10) + '\n' + table_with_grid(40)),
        comment='''
    The same as case 08, with a table between the two grids: the inner grid
    is in the cell of a table, which is in the cell of the outer grid. The
    table is split by its own object, but the inner grid would be split by
    the object that splits the outer grid, so it is handled at any depth.
    Expected: no error; the inner grid is replaced with the note.
    Before, the layout stopped with an error.'''),
    '11': dict(
        title='Grid row that moves to the next page: its nested table is not cut for the page it leaves',
        body=grid_with_box_and_table(),
        comment='''
    The row is planned first for the rest of page 1, and then, when that
    plan is not used, for a new page. A table in a cell is split by its own
    splitter, which makes the parts of the table on the page, so it is split
    only for the plan that is used.
    A pusher leaves 150px on page 1. The grid row has an empty block of
    300px in its first item and a table of 20 rows of 20px (400px) in the
    second. The block is an artificial element that cannot be cut: it does
    not fit in 150px, and it is not reduced there (it would keep half of its
    height, in less than half of a page), so the row moves to page 2, where
    it fits whole.
    Expected: the whole row on page 2, and the table whole, in one part.
    Before, the table was cut for the 150px of page 1 while the row was
    planned there, and on page 2 it stood in two parts, with the signposts
    between them in the middle of the page.'''),
    '12': dict(
        title='Long grid in a cell of a grid that is kept whole: not replaced with a note',
        body=grid(lines(1, 10) + '\n' + nested_grid(40),
                  grid_style="grid-template-areas: 'key cell'"),
        comment='''
    The grid of case 08 with named areas (grid-template-areas), a layout
    that is not split yet: the outer grid is laid out as one block, reduced
    to fit the page, and the user is told (a layout issue). Then nothing
    splits the inner grid, and the reason for the note is gone: the inner
    grid stays as it is, with its content, inside the reduced outer grid.
    Expected: no note, the inner grid is in the document, the outer grid is
    whole on page 1, and a layout issue about the outer grid.
    Before, the inner grid was replaced with the note first, and the outer
    grid was kept whole after that.'''),
    '13': dict(
        title='Table that starts a grid cell with a top padding and moves whole: its first part has the padding above it',
        body=('  <div data-testid="pusher" filler style="height: 410px"></div>\n'
              + grid(nested_table(40, thead=True), 'padding-top: 40px')),
        comment='''
    A pusher of 410px, then a grid row whose second cell has a top padding
    of 40px and holds only a table with a THEAD and 40 rows of 20px. Under
    the padding 50px are left on page 1: the plan of the row, which counts
    the rows of the table as blocks, finds that its first row (with the
    THEAD, 40px) fits there. The table itself needs room for a signpost
    below its part too (24px), so it moves whole, the cell has nothing on
    page 1, and the row starts page 2, with the padding of the cell above
    the table. The table sizes its first part for that room: 500 - 40 - 24
    = 436px, the THEAD and 20 rows.
    Expected: rows 1-20 and the signpost below them on page 2, row 21 on
    page 3; nothing past the bottom of a page.
    Before, the table sized its first part for the room of a part where the
    row goes on, without the padding: rows 1-22 on page 2, and the signpost
    of that part at the top of page 3.'''),
    '14': dict(
        title='Two tables in one grid row, one cannot keep its first row: both start on the next page',
        body=two_tables(450),
        comment='''
    A pusher of 450px leaves 50px on page 1. The grid row has two cells,
    each with only a table of 30 rows of 20px. Table A has no THEAD: its
    first row and the signpost below its part (24px) fit in 50px. Table B
    has a THEAD: its THEAD, first row and signpost need 64px, so it moves
    whole, its cell has nothing on page 1, and the row starts page 2.
    The plan of the row knows this before anything is split: a nested table
    that cannot keep its first row with the signpost moves to the next
    part. So table A is not split for the 50px of page 1.
    Expected: both tables start on page 2 with row 1; the first part of
    table A ends at the bottom of page 2.
    Before, table A was split for page 1 first: its first part, one row,
    stood at the top of page 2 with its signpost under it, and the rest of
    the table started on page 3.'''),
    '15': dict(
        title='Two tables in one grid row, in the other order: the same layout',
        body=two_tables(450, 'b', 'a'),
        comment='''
    The row of case 14 with the cells in the other order: table B first.
    Expected: the same as case 14, the order of the cells does not matter.'''),
    '16': dict(
        title='Two tables in one grid row, both keep their first row: the row starts on the page',
        body=two_tables(430),
        comment='''
    The row of case 14 with 70px left on page 1: both tables keep their first
    row with the signpost there (table B needs 64px).
    Expected: both tables start on page 1 with row 1, and go on on page 2;
    the signposts at the bottom of page 1.'''),
    '17': dict(
        title='Long grid in a cell that spans two rows: replaced with a note, the rows stay together',
        body=grid_with_span_note(300),
        comment='''
    The cells of a grid are grouped into rows by their places before a long
    inner grid is replaced with a note, and the note changes the heights
    after that (see handleNestedGrids in grid.js). A note changes the height
    of a row, not the cells that make it: this case checks it where the
    grouping depends most on the heights, a cell that spans two rows without
    the numbers of the rows, so that its rows are found by its band.
    A pusher of 300px, then a grid: the first cell spans rows 1 and 2 and
    holds a grid of 40 rows (800px), the other cells of the two rows hold
    one line each, and 22 rows of a key and a value follow.
    Expected: the inner grid is replaced with the note; the spanning cell
    and the cells of its rows on page 1, together; the grid goes on to
    page 2; nothing past the bottom of a page.
    This is a guard of the order of the grouping and the notes: no build
    is known where it fails.'''),
    '18': dict(
        title='Table that starts a grid cell with a tall first row: it starts on the page with a piece of the row',
        body=('  <div data-testid="pusher" filler style="height: 350px"></div>\n'
              + grid(table_with_tall_first_row())),
        comment='''
    A pusher of 350px leaves 150px on page 1. The grid row holds a table
    whose first row has lines 1-20 of 20px (400px). The row does not fit
    in 150px, but its smallest piece, two lines, and the signpost below the
    part do: the splitter of the table cuts the row and starts the table on
    page 1. The plan of the outer row, which counts the rows of the table
    as blocks, knows this too, so the outer row is not moved to page 2.
    Expected: line 1 of the table on page 1, with the signpost of the part
    below it; line 20 on page 2; nothing past the bottom of a page.
    Before, the plan found that the first row does not fit, and the outer
    row moved to page 2, with 150px left empty on page 1.'''),
    '19': dict(
        title='Two tables in one grid row, one with a tall no-break first row: both start on the next page',
        script_attrs="\n    data-no-break-selectors='.keep'",
        body=('  <div data-testid="pusher" filler style="height: 350px"></div>\n'
              '  <div class="grid" data-testid="grid" style="grid-template-columns: 1fr 1fr">\n'
              f'    <div>{two_tables_part("a")}</div>\n'
              f'    <div>\n{table_with_tall_first_row("b", "keep")}\n    </div>\n'
              '  </div>\n  <div data-testid="closer">Closer</div>'),
        comment='''
    A pusher of 350px leaves 150px on page 1. The grid row has two cells.
    Table A has 30 rows of one line: it keeps rows and the signpost there.
    Table B has the tall first row of case 18, marked no-break: its splitter
    does not cut it, so table B moves whole, its cell has nothing on page 1,
    and the row starts page 2. The plan of the outer row counts a piece of
    a first row only when the splitter cuts it, so it knows this before
    table A is split.
    Expected: both tables start on page 2 with row 1, and the signposts are
    at the bottom of page 2; nothing past the bottom of a page.
    Before, the plan found a piece of the first row of table B on page 1, so
    table A was split for page 1: its first part stood at the top of page 2
    with its signpost under it, and the rest of it started on page 3.'''),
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
