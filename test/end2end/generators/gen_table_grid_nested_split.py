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


def nested_table(rows, indent=6):
    pad = ' ' * indent
    body = ''.join(f'<tr><td data-testid="n{i}">Nested row {i}</td></tr>' for i in range(1, rows + 1))
    return f'{pad}<table class="nested" data-testid="nested"><tbody>{body}</tbody></table>'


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
}

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    for name, c in CASES.items():
        page = (head(GENERATOR, c['title'])
                + '<style>\n' + BODY_STYLE + '\n' + STYLE + '</style>\n\n'
                + f'<body>\n  <!--{c["comment"]}\n  -->\n{c["body"]}\n</body>\n\n</html>\n')
        with open(os.path.join(OUT, f'case_{name}.html'), 'w') as f:
            f.write(page)
    print(len(CASES), 'cases in', OUT)
