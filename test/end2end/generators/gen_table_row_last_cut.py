"""End2end cases for a block in the last row of a table, when the room of
the last part decides whether the block is reduced.

The last part of a table has no signpost below it, so it has more room
than the parts before it. The plan of the cut of the last row first
measures each piece by the room of a part with a signpost below it: a
block that does not fit there is reduced to end its piece, and the
content after it starts the next piece. Then the part before the last
one is tried as the last part, with that room for all of its content
(planLastPartOfRow in slicers.js). If the rest of the row fits there,
that plan is taken whole: the block keeps the size it fits in, and no
reduction of the first plan is used.

The page has 500px for the content, a signpost is 24px, lines are 20px,
the cells have no padding or border.

Usage: python3 -I test/end2end/generators/gen_table_row_last_cut.py
  (writes case_04 and case_05 of
  test/end2end/2000_splitters/2150_table_row_pieces_same_page)"""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import REPO, BODY_STYLE, head

GENERATOR = 'gen_table_row_last_cut.py'
OUT = os.path.join(REPO, 'test/end2end/2000_splitters/2150_table_row_pieces_same_page')

STYLE = '''
  table {
    width: 100%;
    border-collapse: collapse;
  }

  td {
    padding: 0;
    vertical-align: top;
    background: #eef;
  }

  td:first-child {
    width: 80px;
  }

  p {
    margin: 0;
    height: 20px;
    line-height: 20px;
  }
'''

PAGE = 500
SIGNPOST = 24
LINE = 20
# * The first part has no signpost above it: 476px, 23 lines.
FIRST_LINES = 23
# * The lines of the second piece before the block.
SECOND_LINES = 10
# * The room of a part with a signpost above it and one below it.
MIDDLE = PAGE - 2 * SIGNPOST   # 452
# * The room of the last part: a signpost above it only.
LAST = PAGE - SIGNPOST         # 476


def lines(first, last):
    return '\n'.join(f'          <p data-testid="line-{i}">Line {i}</p>' for i in range(first, last + 1))


def table(block):
    return f'''  <table data-testid="table">
    <tr>
      <td><p>Key</p></td>
      <td>
{lines(1, FIRST_LINES + SECOND_LINES)}
          <div data-testid="block" style="height: {block}px; background: #99c"></div>
          <p data-testid="after">After the block</p>
      </td>
    </tr>
  </table>
'''


# * The second piece: 10 lines and the block, then the line after it.
FITS_BLOCK = LAST - SECOND_LINES * LINE - LINE - 1   # 255: all of it is 475px
TOO_TALL_BLOCK = LAST - SECOND_LINES * LINE - LINE + 1   # 257: all of it is 477px

CASES = {
    '04': dict(
        title='Last row of a table: a block keeps its size when the last cut is taken away',
        block=FITS_BLOCK,
        comment=f'''
    The table has one row, so it is the last row, and it is cut. Its long
    cell holds lines 1-{FIRST_LINES + SECOND_LINES}, then an empty block of {FITS_BLOCK}px, then one line
    "after". The empty block stands for an image: it cannot be cut, and it
    may be reduced.
    Page 1 holds lines 1-{FIRST_LINES} ({PAGE} - {SIGNPOST} for the signpost below = {LAST}px).
    On page 2 the second piece is lines {FIRST_LINES + 1}-{FIRST_LINES + SECOND_LINES} ({SECOND_LINES * LINE}px), the block and
    the line after it: {SECOND_LINES * LINE + FITS_BLOCK + LINE}px. That is more than a part with a signpost
    below it has ({MIDDLE}px), and less than the last part has ({LAST}px). So the
    whole rest of the row fits on page 2, in the last part, and the block
    needs no reduction.
    The plan of the cut first measures the second piece by the room of a
    part with a signpost below it: it would reduce the block by {SECOND_LINES * LINE + FITS_BLOCK - MIDDLE}px and
    put the line after it in a third piece. Then it tries the second piece
    as the last part, with {LAST}px, where the block and the line after it
    fit as they are, and takes that plan.
    Expected: 2 pages; the block and the line after it on page 2; the block
    keeps its height of {FITS_BLOCK}px.
    If the reduction planned for the cut that is taken away were kept, the
    block would be {SECOND_LINES * LINE + FITS_BLOCK - MIDDLE}px lower than it needs to be.
    This is the edge of case 05.'''),
    '05': dict(
        title='Last row of a table: a block in a middle piece is reduced to end it',
        block=TOO_TALL_BLOCK,
        comment=f'''
    The table of case 04 with a block of {TOO_TALL_BLOCK}px. The rest of the row on
    page 2 is {SECOND_LINES * LINE + TOO_TALL_BLOCK + LINE}px, 1px more than the last part has ({LAST}px). So the
    line after the block goes to page 3, and the part on page 2 is a middle
    part, with a signpost below it ({MIDDLE}px): the block is reduced by
    {SECOND_LINES * LINE + TOO_TALL_BLOCK - MIDDLE}px to end it.
    Expected: 3 pages; the block on page 2, {MIDDLE - SECOND_LINES * LINE}px high; the line after it
    on page 3.'''),
}

if __name__ == '__main__':
    for name, c in CASES.items():
        page = (head(GENERATOR, c['title'])
                + '<style>\n' + BODY_STYLE + STYLE + '</style>\n\n'
                + f'<body>\n  <!--{c["comment"]}\n  -->\n' + table(c['block']) + '\n</body>\n\n</html>\n')
        with open(os.path.join(OUT, f'case_{name}.html'), 'w') as f:
            f.write(page)
    print(len(CASES), 'cases in', OUT)
