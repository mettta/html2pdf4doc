"""End2end cases for the basic split of a grid: where a grid starts, how it
is split between its rows, what each part holds besides the rows (the row
gap at a cut, the edges of the grid), and the rules of CSS that change
the room of a part. The same plan as for tables (gen_table_base.py).

A grid part has no signposts (see grid.js), no THEAD, TFOOT or CAPTION.
At a cut between rows, a part shows the row gap on its cut side. The
padding and the border of the grid are only where the grid starts and
where it ends.

The content of the cells is not split here, apart from the cases of
group D: each cell is one line of text, and its height is set by
line-height, so the layout moves whole rows and the room of each part is
plain arithmetic. The content of cells is checked by the groups
table_grid_* (2300-2399), and the harder properties of grids by the other
groups of the GRID block (2200-2299).

How the fixtures are built:
- the page has 500px for the content (600px less the margins of 50px);
- the grid has 3 columns; each row is 40px tall: one line of small text
  with a line-height of 40px. Its first cell holds the id of the row
  (r1, r2...);
- the grid has no gap, padding or border, unless the case is about them;
- a "pusher" block before the grid sets where the grid starts.
The numbers of each case are computed below from these sizes, and its
description says how.

Usage: python3 -I test/end2end/generators/gen_grid_base.py
  (writes test/end2end/2000_splitters/2200_grid_base)
Scan mode: python3 -I test/end2end/generators/gen_grid_base.py <case> <out.html> [pusher]
  (writes one case to a file of your choice, with another pusher)"""
import os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import REPO, head, BODY_STYLE

OUT = os.path.join(REPO, 'test/end2end/2000_splitters/2200_grid_base')
GENERATOR = 'gen_grid_base.py'

# * The sizes all cases are built from.
PAGE = 500       # the height of the content of a page
ROW = 40         # a row of the grid
LINE = 20        # a line of text in the cases of group D

STYLE = f'''  .grid {{
    display: grid;
    grid-template-columns: repeat(3, 1fr);
  }}

  .grid > div {{
    font-size: 11px;
    line-height: {ROW}px;
    box-shadow: inset 0 0 0 1px #99a;
    background: #fff;
  }}

  .line {{
    line-height: {LINE}px;
  }}
'''


def pusher(height):
    return f'  <div data-testid="pusher" filler style="height: {height}px"></div>\n'


def row(n, height=None, first=None):
    """A row of 3 cells. height: another line-height of its last cell, so
    that the cells of the row are not of the same height. first: the
    attributes of the first cell."""
    tall = f' style="line-height: {height}px"' if height else ''
    attrs = first or ''
    # * An empty cell has no line, so its line-height takes no room: the
    # * tall cell holds a word.
    cell = f'<div{tall}>tall</div>' if height else '<div></div>'
    return (f'    <div data-testid="r{n}"{attrs}>r{n}</div>'
            f'<div></div>{cell}')


def grid(rows, style='', tall=None, span=None):
    """A grid of `rows` rows. tall: {row: line-height of its last cell}.
    span: the row whose first cell spans it and the next row."""
    tall = tall or {}
    out = [f'  <div class="grid" data-testid="grid"{style}>']
    n = 1
    while n <= rows:
        if span == n:
            # * The other cells of both rows hold a line, so that each track
            # * of the span is as tall as a row.
            out.append(f'    <div data-testid="r{n}" style="grid-row: span 2">r{n} and r{n + 1}</div>'
                       f'<div>r{n}</div><div>r{n}</div>')
            out.append(f'    <div data-testid="r{n + 1}">r{n + 1}</div><div>r{n + 1}</div>')
            n += 2
            continue
        out.append(row(n, tall.get(n)))
        n += 1
    out.append('  </div>')
    return '\n'.join(out) + '\n'


def closer():
    return '  <div data-testid="closer">Closer</div>\n'


CASES = {}

# ---- A. Where a grid starts, and a grid that is not split ------------------

CASES['A1'] = dict(
    title='Grid fits on the page',
    comment=f'''
    A grid of 5 rows ({5 * ROW}px) at the top of the page.
    Expected: the grid is on page 1 whole, one part.''',
    body=grid(5) + closer(),
)

CASES['A2'] = dict(
    title='Grid ends exactly at the bottom of the page',
    comment=f'''
    A grid of 10 rows ({10 * ROW}px) after a pusher of {PAGE - 10 * ROW}px:
    the grid ends exactly at the bottom of page 1.
    Expected: the grid is on page 1 whole, it is not split.
    This is the edge of case A3.''',
    body=pusher(PAGE - 10 * ROW) + grid(10) + closer(),
)

CASES['A3'] = dict(
    title='Grid 1px taller than the room left: the last row goes to page 2',
    comment=f'''
    The same grid as in case A2, after a pusher of {PAGE - 10 * ROW + 1}px:
    the grid is 1px taller than the room left on page 1, so it is split.
    A grid part has no signposts: the first part has
    {PAGE - (PAGE - 10 * ROW + 1)}px for its rows, 9 rows.
    Expected: rows r1-r9 on page 1, row r10 on page 2.''',
    body=pusher(PAGE - 10 * ROW + 1) + grid(10) + closer(),
)

CASES['A4'] = dict(
    title='The first row does not fit: the grid moves to the next page whole',
    comment=f'''
    A grid of 20 rows after a pusher that leaves {ROW - 1}px on page 1,
    1px less than the first row needs.
    Expected: nothing of the grid on page 1. The grid starts page 2.
    This is the edge of case A5.''',
    body=pusher(PAGE - ROW + 1) + grid(20),
)

CASES['A5'] = dict(
    title='Exactly one row fits',
    comment=f'''
    The same grid as in case A4, after a pusher 1px lower: {PAGE - ROW}px.
    The first row fits exactly.
    Expected: row r1 on page 1, row r2 starts page 2.''',
    body=pusher(PAGE - ROW) + grid(20),
)

# ---- B. The split between rows ------------------------------------------------

CASES['B1'] = dict(
    title='Split between rows',
    comment=f'''
    A grid of 30 rows ({30 * ROW}px) with no gap. A grid part has no
    signposts, so each part has the whole page for its rows:
    {PAGE // ROW} rows of {ROW}px ({PAGE // ROW * ROW}px of {PAGE}px).
    Expected: r1-r12 on page 1, r13-r24 on page 2, r25-r30 on page 3.''',
    body=grid(30) + closer(),
)

GAP = 10
GAPPED = f' style="row-gap: {GAP}px"'

CASES['B2'] = dict(
    title='Split between rows with a row gap: the rows and the gap fit exactly',
    comment=f'''
    A grid of 30 rows with a row gap of {GAP}px. Row n ends at
    {ROW + GAP}n - {GAP} px from the top of the grid. At a cut between rows,
    the part shows the row gap below its last row, so the first part needs
    {GAP}px below its rows: 10 rows ({10 * (ROW + GAP) - GAP}px) and the
    gap fit exactly in {PAGE}px.
    A middle part has the gap at its top and at its bottom: 9 rows
    ({GAP} + {9 * (ROW + GAP) - GAP} + {GAP}px).
    Expected: r1-r10 on page 1, r11-r19 on page 2, r20-r28 on page 3,
    r29-r30 on page 4.
    This is the edge of case B3.''',
    body=grid(30, style=GAPPED) + closer(),
)

CASES['B3'] = dict(
    title='Split between rows with a row gap: 1px less room',
    comment=f'''
    The grid of case B2 after a pusher of 1px: the gap below r10 does not
    fit, so r10 goes to page 2.
    Expected: r1-r9 on page 1, r10 starts page 2.''',
    body=pusher(1) + grid(30, style=GAPPED) + closer(),
)

CASES['B4'] = dict(
    title='A long grid: each part holds the same number of rows',
    comment=f'''
    A grid of 60 rows with no gap, on 5 pages. Each part has {PAGE}px for
    its rows: 12 rows of {ROW}px.
    Expected: r1-r12, r13-r24, r25-r36, r37-r48, r49-r60 on pages 1-5.''',
    body=grid(60) + closer(),
)

TALL = 2 * ROW

CASES['B5'] = dict(
    title='A row with a taller cell moves whole',
    comment=f'''
    A grid of 30 rows; the last cell of row r12 has a line-height of
    {TALL}px, so the row is {TALL}px tall. Rows r1-r11 take {11 * ROW}px of
    page 1, and r12 does not fit under them. Its cells are lines that
    cannot be cut, so the row moves to page 2 whole, by its tallest cell.
    Expected: r1-r11 on page 1, r12 starts page 2.''',
    body=grid(30, tall={12: TALL}) + closer(),
)

# ---- C. Rules of CSS that change the room of a part ---------------------------

EDGE = 20   # the padding and the border of the grid on one side


def edged(edge):
    return f' style="padding: {edge - 6}px 0; border: 6px solid #99a"'


CASES['C1'] = dict(
    title='Padding and border of the grid: only where the grid starts and ends',
    comment=f'''
    A grid of 36 rows with a padding and a border of {EDGE}px together, on
    each side. A part of the grid is open where it is cut: no padding and
    no border there. So the first part has them at its top only, a middle
    part on neither side, the last part at its bottom only.
    The first part has {EDGE} + 12 rows ({12 * ROW}px) = {PAGE}px, a middle
    part 12 rows, the last part 12 rows + {EDGE}px = {PAGE}px: they fit
    exactly.
    Expected: r1-r12 on page 1, r13-r24 on page 2, r25-r36 on page 3.
    This is the edge of case C2.''',
    body=grid(36, style=edged(EDGE)) + closer(),
)

CASES['C2'] = dict(
    title='Padding and border of the grid: 1px more on each side',
    comment=f'''
    The grid of case C1 with a padding and a border of {EDGE + 1}px
    together, on each side. The first part has room for 11 rows under its
    top edge; a middle part is not changed, 12 rows. So each next part
    starts one row earlier than in case C1: page 3 is filled with r24-r35,
    and the last row r36 is left for page 4. The bottom edge does not
    decide here where r36 goes: case C7 checks it.
    Expected: r1-r11 on page 1, r12-r23 on page 2, r24-r35 on page 3,
    r36 on page 4.''',
    body=grid(36, style=edged(EDGE + 1)) + closer(),
)

CASES['C3'] = dict(
    title='The top margin of a grid that moves to the next page',
    comment=f'''
    The grid of case A4, with a top margin of 30px. It moves to page 2
    whole. A margin at the top of a page takes no room there.
    Expected: the grid starts at the top of page 2, with no space above it.''',
    body=pusher(PAGE - ROW + 1 - 30) + grid(20, style=' style="margin-top: 30px"'),
)

CASES['C4'] = dict(
    title='Padding and border of a grid that moves to the next page whole',
    comment=f'''
    The grid of case C2 (an edge of {EDGE + 1}px on each side) after a pusher
    that leaves 60px on page 1: its top edge and its first row do not fit
    there, so the grid moves to page 2 whole. Its first part starts page 2
    with its top edge, and has room for 11 rows under it: {EDGE + 1} +
    {11 * ROW}px. With 12 rows it would go 1px past the bottom of the page.
    Expected: nothing of the grid on page 1, r1-r11 on page 2.''',
    body=pusher(PAGE - 60) + grid(36, style=edged(EDGE + 1)) + closer(),
)

CASES['C5'] = dict(
    title='A grid with overflow: auto shows no scrollbars in its parts',
    comment=f'''
    The grid of case B1 with overflow: auto, as the requirement view of
    StrictDoc has. The text of the last row of page 1 (r12) sticks out 4px
    below its cell: the cell is {ROW}px tall, and its text has a
    line-height of {ROW + 4}px. A part with overflow: auto would show a
    scrollbar for it, which makes the part taller than its room, so the
    parts of a grid do not scroll.
    Expected: r1-r12 on page 1, r13-r24 on page 2, r25-r30 on page 3, as in
    case B1, and no part of the grid has a scrollbar.''',
    style=f'''
  .grid.scrolls {{
    overflow: auto;
  }}

  .grid > .sticks-out {{
    height: {ROW}px;
  }}

  .sticks-out > span {{
    display: block;
    line-height: {ROW + 4}px;
  }}
''',
    body=grid(30).replace('class="grid"', 'class="grid scrolls"').replace(
        '<div data-testid="r12">r12</div>',
        '<div data-testid="r12" class="sticks-out"><span>r12</span></div>') + closer(),
)

BOXED = 6   # the top and bottom padding of the cells of row r1
BORDER = 2  # their top and bottom border

CASES['C6'] = dict(
    title='A cell with a set height, padding and border keeps its height',
    comment=f'''
    The grid of case B1, where the cells of row r1 have a set height of
    {ROW - 2 * BOXED - 2 * BORDER}px, a padding of {BOXED}px and a border of
    {BORDER}px above and below, in the content-box model: each cell is
    {ROW}px tall. Before the split, the widths of the cells are fixed, and
    the cells must keep their box-sizing then: in the border-box model the
    set height would hold the padding and the border, and the cells would
    be {ROW - 2 * BOXED - 2 * BORDER}px tall.
    Expected: row r1 is {ROW}px tall, and the rows go as in case B1:
    r1-r12 on page 1.''',
    style=f'''
  .grid > .boxed {{
    box-sizing: content-box;
    height: {ROW - 2 * BOXED - 2 * BORDER}px;
    padding: {BOXED}px 0;
    border-top: {BORDER}px solid #006;
    border-bottom: {BORDER}px solid #006;
    line-height: {ROW - 2 * BOXED - 2 * BORDER}px;
  }}
''',
    body=grid(30).replace(
        '    <div data-testid="r1">r1</div><div></div><div></div>',
        '    <div data-testid="r1" class="boxed">r1</div><div class="boxed"></div><div class="boxed"></div>') + closer(),
)

CASES['C7'] = dict(
    title='The bottom edge of the grid: the last row does not fit with it by 1px',
    comment=f'''
    The grid of case C2 (an edge of {EDGE + 1}px on each side) with 35 rows.
    Pages 1 and 2 are as in case C2. The last part starts with r24 on
    page 3: its 12 rows r24-r35 ({12 * ROW}px) fit the page, but with the
    bottom edge of the grid under them they take {12 * ROW + EDGE + 1}px, 1px
    more than the page. The row that ends the grid has the edge below it,
    so r35 goes to page 4 with the edge.
    Case C1 is the edge: there the last part is 12 rows and an edge of
    {EDGE}px, and it fits exactly.
    Expected: r24-r34 on page 3, r35 on page 4.''',
    body=grid(35, style=edged(EDGE + 1)) + closer(),
)

TAIL_ROWS = 12
TAIL = PAGE - TAIL_ROWS * ROW   # 20: the bottom padding of the wrapper in case C8


def tail_wrapper(padding):
    return (f'  <div data-testid="wrapper" style="padding-bottom: {padding}px">\n'
            + grid(TAIL_ROWS) + '  </div>\n')


CASES['C8'] = dict(
    title='A grid that is the last child of a wrapper with a bottom padding: they fit exactly',
    comment=f'''
    A grid is the last child of a wrapper, and the wrapper ends right after
    it with a bottom padding. The padding stands below the last part of the
    grid, on its page, as the bottom edge of the grid does: the last part
    keeps room for it.
    A grid of {TAIL_ROWS} rows ({TAIL_ROWS * ROW}px) in a wrapper with a bottom
    padding of {TAIL}px: {TAIL_ROWS * ROW} + {TAIL} = {PAGE}px, they fit on page 1
    exactly, and the grid is not split.
    Expected: r1-r{TAIL_ROWS} on page 1, the element after the wrapper starts
    page 2.
    This is the edge of case C9. The same as case C12 of 2100_table_base.''',
    body=tail_wrapper(TAIL) + closer(),
)

CASES['C9'] = dict(
    title='A grid that is the last child of a wrapper with a bottom padding: 1px more',
    comment=f'''
    The grid of case C8 in a wrapper with a bottom padding 1px taller:
    {TAIL + 1}px. The grid and the padding do not fit on page 1 together, so
    the grid is split: its last row and the padding go to page 2.
    Expected: r1-r{TAIL_ROWS - 1} on page 1, r{TAIL_ROWS} on page 2. Before the
    grid kept room for the padding, all its rows stayed on page 1, and the
    padding went past the bottom of the page.
    The same as case C13 of 2100_table_base.''',
    body=tail_wrapper(TAIL + 1) + closer(),
)

# ---- D. A split through a row -------------------------------------------------


def text_grid(rows, cell_style='', style=''):
    """rows: the number of lines of 20px in the first cell of each row.
    style: the attributes of the grid."""
    out = [f'  <div class="grid" data-testid="grid"{style}>']
    for n, lines in enumerate(rows, 1):
        cell = ''.join(f'<div data-testid="r{n}-l{i}" class="line">r{n} line {i}</div>' for i in range(1, lines + 1))
        style = cell_style if n == 1 else ''
        out.append(f'    <div data-testid="r{n}"{style}>{cell}</div><div></div><div></div>')
    out.append('  </div>')
    return '\n'.join(out) + '\n'


CASES['D1'] = dict(
    title='A row taller than a page is cut between its lines',
    comment=f'''
    A grid of 3 rows: r1 and r3 of 2 lines, r2 of 50 lines of {LINE}px
    (1000px), taller than a page. The row is cut between its lines, and
    each piece starts a part of its own. The first part has r1 (40px) and
    23 lines of r2 ({23 * LINE}px). The second part has the whole page: 25
    lines. The last part has the 2 lines left, and r3.
    Expected: lines 1-23 of r2 on page 1, lines 24-48 on page 2, lines
    49-50 and r3 on page 3.''',
    body=text_grid([2, 50, 2]) + closer(),
)

CASES['D2'] = dict(
    title='A row that does not fit the rest of the page, but fits a page',
    comment=f'''
    A grid of 3 rows of 2 lines, then a row r4 of 8 lines of {LINE}px
    (160px), and r5 of 2 lines. The pusher leaves 100px for r4 on page 1.
    The row does not move to the next page whole: it is cut, and the page
    is filled with its first lines.
    Expected: lines 1-5 of r4 on page 1, lines 6-8 and r5 on page 2.''',
    body=pusher(PAGE - 3 * 40 - 100) + text_grid([2, 2, 2, 8, 2]) + closer(),
)

PADDED = 30
PADDED_CELL = f' style="padding-top: {PADDED}px"'
D3_PUSHER = PAGE - (PADDED + 10 * LINE)   # 270

CASES['D3'] = dict(
    title='The top padding of a cell of a cut row is counted once: the lines fit exactly',
    comment=f'''
    A grid of one row r1 of 40 lines of {LINE}px; its first cell has a top
    padding of {PADDED}px. The pusher ({D3_PUSHER}px) leaves
    {PAGE - D3_PUSHER}px: the padding and 10 lines ({10 * LINE}px) fit
    exactly. The lines are measured from the top of the content of the
    cell, so the padding is counted once. If it were counted twice, only 8
    lines would fit.
    Expected: lines 1-10 on page 1, line 11 starts page 2.
    This is the edge of case D4.''',
    body=pusher(D3_PUSHER) + text_grid([40, 2], PADDED_CELL) + closer(),
)

CASES['D4'] = dict(
    title='The top padding of a cell of a cut row: 1px less room, one line less',
    comment=f'''
    The grid of case D3 after a pusher 1px taller: {D3_PUSHER + 1}px. Line
    10 does not fit by 1px.
    Expected: lines 1-9 on page 1, line 10 starts page 2.''',
    body=pusher(D3_PUSHER + 1) + text_grid([40, 2], PADDED_CELL) + closer(),
)

def text_grid_margin(gap):
    """The grid of case D3, where line 3 of r1 has a top margin of gap px."""
    return text_grid([40, 2], PADDED_CELL).replace(
        '<div data-testid="r1-l3" class="line">', f'<div data-testid="r1-l3" class="line" style="margin-top: {gap}px">')


LINE_GAP = 50   # the top margin of line 3
D5_PUSHER = PAGE - (PADDED + 2 * LINE + LINE_GAP + LINE)   # 360

CASES['D5'] = dict(
    title='A line with a top margin in a padded cell of a cut row fits exactly',
    comment=f'''
    The grid of case D3, where line 3 of r1 has a top margin of
    {LINE_GAP}px. The pusher ({D5_PUSHER}px) leaves {PAGE - D5_PUSHER}px: the
    padding ({PADDED}px), lines 1 and 2 ({2 * LINE}px), the margin
    ({LINE_GAP}px) and line 3 ({LINE}px) fit exactly. Each line is measured
    from the top of the content of the cell, with the margin above it.
    Expected: lines 1-3 on page 1, line 4 starts page 2.
    This is the edge of case D6. The same as case D5 of 2100_table_base.''',
    body=pusher(D5_PUSHER) + text_grid_margin(LINE_GAP) + closer(),
)

CASES['D6'] = dict(
    title='A line with a top margin in a padded cell of a cut row: 1px less room',
    comment=f'''
    The grid of case D5 after a pusher 1px taller: {D5_PUSHER + 1}px. Line
    3 does not fit by 1px, and goes to page 2 with the lines after it.
    Expected: lines 1-2 on page 1, line 3 starts page 2.''',
    body=pusher(D5_PUSHER + 1) + text_grid_margin(LINE_GAP) + closer(),
)

CASES['D7'] = dict(
    title='A cut row: its middle piece has no edges of the grid, the lines fit exactly',
    comment=f'''
    A grid of one row r1 of 50 lines of {LINE}px, with the padding and the
    border of case C1, {EDGE}px together on each side. The row is taller
    than a page and is cut between its lines. As between rows (case C1), a
    part of the grid is open where it is cut: the first part has the edge
    at its top only, a part in the middle of the row on neither side, the
    last part at its bottom only.
    The first part has {EDGE} + 24 lines ({24 * LINE}px) = {PAGE}px, the
    middle part 25 lines, the last part 1 line + {EDGE}px: they fit exactly.
    If the middle part kept room for the edges, it would hold 23 lines.
    Expected: lines 1-24 on page 1, lines 25-49 on page 2, line 50 on page
    3.
    This is the edge of case D8.''',
    body=text_grid([50], style=edged(EDGE)) + closer(),
)

CASES['D8'] = dict(
    title='A cut row: 1px more on each edge of the grid, the middle piece is not changed',
    comment=f'''
    The grid of case D7 with a padding and a border of {EDGE + 1}px together,
    on each side. The first part has room for 23 lines under its top edge;
    the middle part is not changed, 25 lines; the last part has the 2 lines
    left and the bottom edge.
    Expected: lines 1-23 on page 1, lines 24-48 on page 2, lines 49-50 on
    page 3.''',
    body=text_grid([50], style=edged(EDGE + 1)) + closer(),
)

# ---- E. A cell that spans rows ------------------------------------------------

CASES['E1'] = dict(
    title='A cell that spans two rows keeps them in one part',
    comment=f'''
    A grid of 30 rows; the first cell of row r12 spans rows r12 and r13
    (grid-row: span 2), so the two rows are one grid row of {2 * ROW}px.
    Rows r1-r11 take {11 * ROW}px of page 1. Row r12 alone would fit under
    them, but the two rows do not, and the spanning cell is not cut: both
    rows go to page 2.
    Expected: r11 on page 1, r12 and r13 start page 2.
    The spans are checked in detail in 2260_grid_span_rows.''',
    body=grid(30, span=12) + closer(),
)

# ---- F. Grids that are not split yet --------------------------------------------

EMPTY_TRACK_STYLE = '''
  .grid.tracks {
    grid-auto-rows: 40px;
  }
'''


def track_grid(rows):
    """A grid of `rows` rows whose cells name their row lines, with the
    second row track left empty."""
    out = ['  <div class="grid tracks" data-testid="grid">']
    for n in range(1, rows + 1):
        track = n if n < 2 else n + 1
        out.append(f'    <div data-testid="r{n}" style="grid-row: {track}">r{n}</div>'
                   f'<div style="grid-row: {track}"></div><div style="grid-row: {track}"></div>')
    out.append('  </div>')
    return '\n'.join(out) + '\n'


CASES['F1'] = dict(
    title='A grid with an empty row track: not split yet, reduced to fit the page',
    comment=f'''
    A grid of 30 rows whose cells name their row lines (grid-row: n), with
    the second row track left empty: no cell stands in it. With the empty
    track, the grid is {31 * ROW}px tall.
    Such a grid is not split yet: its parts would count their row lines
    again, and the empty track would be lost (see grid.js). Until it is
    split, it is laid out as a block that cannot be split: reduced as a
    whole to fit the page, and the user is told that this layout is not
    supported, on its page.
    Expected: the grid is reduced to fit page 1, nothing goes past the
    bottom of a page, and a layout issue says the grid is not supported.
    When the split is done, the empty track is split as an empty row.''',
    style=EMPTY_TRACK_STYLE,
    body=track_grid(30) + closer(),
)


# * Grids whose layout the split does not support yet (see _scanGridLayout
# * in grid.js): each is a grid of 20 rows of 40px (800px), with one rule
# * that the check finds. Like F1, it is laid out as one block.
UNSUPPORTED_LAYOUTS = {
    'F2': ('grid-auto-flow: column; grid-template-rows: repeat(20, 40px)',
           'the cells flow by columns (grid-auto-flow: column), with 20 row tracks'),
    'F3': ('grid-auto-flow: row dense',
           'the cells fill the holes of the grid (grid-auto-flow: row dense)'),
    'F4': ("grid-template-areas: 'a b c'",
           'the grid has named areas (grid-template-areas)'),
    'F5': ('grid-template-columns: [start] 1fr [middle] 1fr 1fr [end]',
           'the columns have named lines'),
    'F6': (f'grid-template-rows: repeat(20, {ROW}px)',
           'the rows have set heights (grid-template-rows), and each part would copy all of them'),
}

for _name, (_rule, _what) in UNSUPPORTED_LAYOUTS.items():
    CASES[_name] = dict(
        title=f'A grid where {_what.split(" (")[0]}: not split yet, reduced to fit the page',
        comment=f'''
    A grid of 20 rows of {ROW}px ({20 * ROW}px) where {_what}.
    The split does not support this layout yet: it finds the rows of a grid
    by the places of its cells, row after row, and copies the template of
    the grid into each part (see _scanGridLayout in grid.js). Until it does,
    the grid is laid out as a block that cannot be split: reduced as a whole
    to fit the page, and the user is told that this layout is not supported.
    Expected: the grid is reduced to fit page 1, nothing goes past the
    bottom of a page, and a layout issue says the grid is not supported.''',
        body=grid(20, style=f' style="{_rule}"') + closer(),
    )


# ---- G. Styles of the grid that the split leaves as they are ---------------------
#
# * The split measures the cells and the grid with getBoundingClientRect, so
# * it needs no styles of its own on the grid. A style set on the grid for the
# * time of the split would move it, and the room of its first part, measured
# * from the place of the grid, would not be the room the grid has after the
# * split. Each case has an offset in the styles of the grid that does nothing
# * to the grid as the document shows it, and would move the grid if the split
# * made it positioned.

SHIFT = 40       # the offset in the styles of the grid in cases G1 and G2
SHIFT_PUSHER = 100
SHIFT_ROWS = (PAGE - SHIFT_PUSHER) // ROW   # 10: the rows of the first part

for _name, (_rule, _what) in {
    'G1': (f'top: -{SHIFT}px', f'a grid that is not positioned has top: -{SHIFT}px in its styles. The'
           f'\n    offset does nothing to a grid that is not positioned'),
    'G2': (f'position: sticky; top: -{SHIFT}px', f'a sticky grid has top: -{SHIFT}px. The page is not scrolled, so the'
           f'\n    grid stands at its own place, and the offset does nothing to it'),
}.items():
    CASES[_name] = dict(
        title=f'A grid with an offset in its styles that does not move it: {_rule}',
        comment=f'''
    A grid of 20 rows after a pusher of {SHIFT_PUSHER}px, where {_what}.
    The first part has {PAGE - SHIFT_PUSHER}px, {SHIFT_ROWS} rows. If the split made the grid
    relatively positioned, the offset would move the grid {SHIFT}px up for the
    time of the split, the first part would get {SHIFT}px of room too many, and
    its last row would go past the bottom of page 1.
    Expected: r1-r{SHIFT_ROWS} on page 1, r{SHIFT_ROWS + 1}-r20 on page 2, nothing goes past
    the bottom of a page.''',
        body=pusher(SHIFT_PUSHER) + grid(20, style=f' style="{_rule}"') + closer(),
    )

def page(name, c):
    return (head(GENERATOR, c['title'])
            + '<style>\n' + BODY_STYLE + '\n' + STYLE + c.get('style', '') + '</style>\n\n'
            + f'<body>\n  <!--{c["comment"]}\n  -->\n' + c['body'] + '\n</body>\n\n</html>\n')


if __name__ == '__main__' and len(sys.argv) > 1:
    name, out = sys.argv[1], sys.argv[2]
    c = dict(CASES[name])
    if len(sys.argv) > 3 and c['body'].startswith('  <div data-testid="pusher"'):
        c['body'] = pusher(int(sys.argv[3])) + c['body'].split('\n', 1)[1]
    open(out, 'w').write(page(name, c))

if __name__ == '__main__' and len(sys.argv) == 1:
    os.makedirs(OUT, exist_ok=True)
    for name, c in CASES.items():
        with open(os.path.join(OUT, f'case_{name}.html'), 'w') as f:
            f.write(page(name, c))
    print(len(CASES), 'cases in', OUT)
