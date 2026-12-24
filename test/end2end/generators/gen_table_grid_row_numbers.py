"""End2end cases for the numbers of the rows in the parts of a table and a grid.
A document may style the rows of a table or the cells of a grid by their
place among their siblings: a table in two colors by `tr:nth-child(odd)`,
a grid by `:nth-child(6n+1)`, the first or the last row by `:first-child`
and `:last-child`. Each part of a split element is a new element. Without
care, its first row would be counted from 1 there, and a row in the middle
of the element would be the last child of its part. The split keeps the
numbers: it puts hidden elements before the first row and after the last
row of each part (see _keepNumbersInParts in rowSplitter.js).
Each row of a table, and each cell of a grid, holds its number in the
element in data-n, and the number of rows or cells in data-count. The test
checks, for each of them in every part, the selectors that count it:
`:nth-child` with the period that the split keeps (12 rows of a table, 12
rows of a grid), `:nth-of-type` for the cells of a grid, `:first-child`
and `:last-child`. A row that is cut keeps the number of the row it comes
from in each of its pieces.
The colors of the fixtures only show the counting to a reader; the test
does not read them.
The heights are set by the fixtures: lines of 20px, no borders, no padding;
the signposts are on (24px). A page has 500px for the content.
Usage: python3 -I test/end2end/generators/gen_table_grid_row_numbers.py
  (writes test/end2end/2000_splitters/2380_table_grid_row_numbers)"""
import os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import REPO, BODY_STYLE, head

GENERATOR = 'gen_table_grid_row_numbers.py'
OUT = os.path.join(REPO, 'test/end2end/2000_splitters/2380_table_grid_row_numbers')

COLUMNS = 3

STYLE = f'''  p {{
    margin: 0;
    line-height: 20px;
  }}

  .table {{
    width: 100%;
    border-collapse: collapse;
  }}

  .table td {{
    padding: 0;
    vertical-align: top;
    line-height: 20px;
  }}

  /* Two colors by the number of the row. */
  .table tr:nth-child(odd) td {{
    background: #dde;
  }}

  /* The first and the last row of the table. */
  .table tr:first-child td {{
    font-weight: bold;
  }}

  .table tr:last-child td {{
    font-style: italic;
  }}

  .grid {{
    display: grid;
    grid-template-columns: repeat({COLUMNS}, minmax(0, 1fr));
  }}

  .grid > div {{
    line-height: 20px;
  }}

  /* Two colors by the number of the grid row: the cells of every other
     grid row of {COLUMNS} cells. */
  .grid > div:nth-child({2 * COLUMNS}n+1),
  .grid > div:nth-child({2 * COLUMNS}n+2),
  .grid > div:nth-child({2 * COLUMNS}n+3) {{
    background: #dde;
  }}

  .grid > div:first-child {{
    font-weight: bold;
  }}

  .grid > div:last-child {{
    font-style: italic;
  }}
'''


def lines(name, count):
    return ''.join(f'<p data-testid="{name}-line-{i}">Line {i}</p>' for i in range(1, count + 1))


def table(count, tall=None):
    """A table of `count` rows of one line. The row `tall` (number, lines)
    has that many lines and is cut."""
    rows = []
    for i in range(1, count + 1):
        first = lines(f'r{i}', tall[1]) if tall and i == tall[0] else f'Row {i}'
        rows.append(f'      <tr data-testid="r{i}" data-n="{i}" data-count="{count}">'
                    f'<td style="width: 200px">{first}</td><td>Value {i}</td></tr>')
    return ('  <table class="table" data-testid="table">\n    <tbody>\n'
            + '\n'.join(rows)
            + '\n    </tbody>\n  </table>\n  <div data-testid="closer">Closer</div>')


def grid(rows, tall=None):
    """A grid of `rows` grid rows of {COLUMNS} cells of one line. The grid
    row `tall` (number, lines) has that many lines in its first cell and
    is cut."""
    count = rows * COLUMNS
    cells = []
    for r in range(1, rows + 1):
        for c in range(1, COLUMNS + 1):
            n = (r - 1) * COLUMNS + c
            content = lines(f'r{r}', tall[1]) if tall and r == tall[0] and c == 1 else f'Row {r}, cell {c}'
            cells.append(f'    <div data-testid="r{r}-c{c}" data-n="{n}" data-count="{count}">{content}</div>')
    return ('  <div class="grid" data-testid="grid">\n'
            + '\n'.join(cells)
            + '\n  </div>\n  <div data-testid="closer">Closer</div>')


CASES = {
    '01': dict(
        title='Table in three parts: the rows keep their numbers',
        body=table(50),
        comment='''
    A table of 50 rows of 20px (1000px): three parts, on pages 1, 2 and 3.
    Expected: every row keeps its number among its siblings in its part:
    `:nth-child` counts it as in the table (up to 12 rows), only row 1 is
    the first child, and only row 50 is the last child.'''),
    '02': dict(
        title='Table with a cut row: its pieces keep the number of the row',
        body=table(30, tall=(15, 30)),
        comment=f'''
    A table of 30 rows of one line of 20px; row 15 has 30 lines (600px)
    and is cut: it starts on page 1 and goes on on page 2.
    Expected: every row and every piece of row 15 keeps its number in the
    table: `:nth-child` counts it as in the table (up to 12 rows), only
    row 1 is the first child, and only row 30 is the last child.'''),
    '03': dict(
        title='Grid in three parts: the cells keep their numbers',
        body=grid(60),
        comment=f'''
    A grid of 60 grid rows of {COLUMNS} cells of 20px (1200px): three parts,
    on pages 1, 2 and 3 (a grid has no signposts: 25 grid rows on a page).
    Expected: every cell keeps its number among its siblings in its part:
    `:nth-child` and `:nth-of-type` count it as in the grid (up to 12 grid
    rows, {12 * COLUMNS} cells), only cell 1 is the first child, and only
    the last cell is the last child.'''),
    '04': dict(
        title='Grid with a cut row: the cells of its pieces keep their numbers',
        body=grid(30, tall=(15, 30)),
        comment=f'''
    A grid of 30 grid rows of {COLUMNS} cells of one line of 20px; the
    first cell of grid row 15 has 30 lines (600px), and the grid row is
    cut: it starts on page 1 and goes on on page 2.
    Expected: every cell, also the cells of each piece of grid row 15,
    keeps its number in the grid: `:nth-child` and `:nth-of-type` count it
    as in the grid (up to 12 grid rows, {12 * COLUMNS} cells), only cell 1
    is the first child, and only the last cell is the last child.'''),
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
