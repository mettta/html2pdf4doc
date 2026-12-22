"""End2end cases for no-hanging rows of a table.
A no-hanging row (a title, a label) introduces the rows after it and must
not stay alone at the bottom of a page. A TR is no-hanging when it is marked
itself, or when any of its cells is: the structure of a table is fixed, and
all the cells of a TR stand side by side. The rule is shared with grids
(see _placeRowAfterNoHangingRows in rowSplitter.js), where a row is
no-hanging only when all its cells are (group 2270_grid_no_hanging).
The no-hanging rows are marked by the class nh (data-no-hanging-selectors).
The heights are set by the fixtures: rows of one line of 20px, no borders,
no padding; the signposts are on (24px). A page has 500px for the content.
Usage: python3 -I test/end2end/generators/gen_table_no_hanging.py
  (writes test/end2end/2000_splitters/2170_table_no_hanging)"""
import os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import REPO, BODY_STYLE, head

GENERATOR = 'gen_table_no_hanging.py'
OUT = os.path.join(REPO, 'test/end2end/2000_splitters/2170_table_no_hanging')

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
    line-height: 20px;
    box-shadow: inset 0 -1px #99c;
  }

  .box {
    height: 300px;
    background: #9bd;
  }
'''

# * A block that cannot be cut and is not an image, so that the slicer
# * neither cuts nor reduces it (an artificial element).
BOX = '<div class="box"></div>'


def row(i, first=None, second='Value', tr_cls=None, td_cls=None):
    """A row: its first cell holds the id (r1, r2...) or `first`, the second
    cell `second`. tr_cls marks the TR, td_cls marks its second cell."""
    tr_attr = f' class="{tr_cls}"' if tr_cls else ''
    td_attr = f' class="{td_cls}"' if td_cls else ''
    return (f'      <tr data-testid="r{i}"{tr_attr}><td style="width: 200px">{first or f"Row {i}"}</td>'
            f'<td{td_attr}>{second}</td></tr>')


def lines(first, last):
    return ''.join(f'<p data-testid="p{i}">Line {i}</p>' for i in range(first, last + 1))


# * The last row of cases 07 and 08: lines 1-20 of 20px, then an empty block
# * of 330px with a set height, which the slicer may reduce as an image
# * (an artificial element: a block that cannot be cut).
TAIL_ROW = lines(1, 20) + '<div data-testid="tail-box" style="height: 330px; background: #9bd"></div>'


def block(name, h):
    """An empty block with a set height: the slicer cannot cut it and may
    reduce it as an image (an artificial element)."""
    return f'<div data-testid="{name}" style="height: {h}px; background: #9bd"></div>'


def table(rows, pusher=0):
    push = (f'  <div data-testid="pusher" filler style="height: {pusher}px"></div>\n'
            if pusher else '')
    return (f'{push}  <table class="table" data-testid="table">\n    <tbody>\n'
            + '\n'.join(rows)
            + '\n    </tbody>\n  </table>\n  <div data-testid="closer">Closer</div>')


def plain(first, last):
    return [row(i) for i in range(first, last + 1)]


CASES = {
    '01': dict(
        title='Marked TR before a row that does not start on the page: they move together',
        body=table(plain(1, 19) + [row(20, tr_cls='nh'), row(21, BOX, 'Box row')]),
        comment='''
    Rows 1-19 (380px), then row 20, a no-hanging TR, then row 21 with a block
    of 300px that cannot be cut. Under row 20 there are 500 - 400 - 24 = 76px
    (less the signpost below the part): the block does not fit, so row 21
    starts page 2.
    Expected: row 20 goes to page 2 with row 21; row 19 ends page 1.
    Without the rule, row 20 stays alone at the bottom of page 1.'''),
    '02': dict(
        title='Marked cell of a TR before a row that does not start on the page: they move together',
        body=table(plain(1, 19) + [row(20, td_cls='nh'), row(21, BOX, 'Box row')]),
        comment='''
    The same as case 01, but only the second cell of row 20 is marked, not
    the TR: a mark on any cell is a mark on the row, as the cells of a TR
    stand side by side.
    Expected: row 20 goes to page 2 with row 21; row 19 ends page 1.'''),
    '03': dict(
        title='Chain of marked TRs before a row that does not start on the page: the chain moves',
        body=table(plain(1, 18) + [row(19, tr_cls='nh'), row(20, tr_cls='nh'), row(21, BOX, 'Box row')]),
        comment='''
    The rows of case 01, where rows 19 and 20 are both no-hanging: a chain.
    Expected: rows 19 and 20 go to page 2 with row 21; row 18 ends page 1.'''),
    '04': dict(
        title='Marked TR before a row that starts on the page: nothing moves',
        body=table(plain(1, 19) + [row(20, tr_cls='nh'), row(21, lines(1, 10), 'Text row')]),
        comment='''
    The rows of case 01, where row 21 holds lines 1-10 of 20px instead of
    the block. Its first lines fit in the 76px under row 20, so the row is
    cut as usual, and row 20 is not separated from it.
    Expected: row 20 and line 1 of row 21 on page 1; line 10 on page 2.'''),
    '05': dict(
        title='Table at the top of a page, all its rows marked: the chain breaks above the last one',
        body=table([row(i, tr_cls='nh') for i in range(1, 21)] + [row(21, BOX, 'Box row')]),
        comment='''
    The table starts at the top of page 1, and all of rows 1-20 are
    no-hanging. The whole chain cannot move: the table already starts at
    the top of a page, and on page 2 it would meet the same situation. So
    the chain breaks above its last row: row 20 goes to page 2 with row 21,
    and rows 1-19 stay on page 1.
    Expected: row 19 on page 1; rows 20 and 21 on page 2.'''),
    '06': dict(
        title='Marked first row of a table below the top of a page: the table moves whole',
        body=table([row(1, tr_cls='nh'), row(2, BOX, 'Box row')] + plain(3, 4), pusher=300),
        comment='''
    A pusher of 300px, then a table where row 1 is no-hanging and row 2 has
    the block of 300px. The block does not fit under row 1 on page 1, and
    row 1 is the first row of the table, so the whole table moves to page 2:
    no part of the table is left on page 1.
    Expected: the pusher on page 1; rows 1 and 2 on page 2.'''),
    '07': dict(
        title='Marked TR before a row that starts on the page: the row is cut as without the mark',
        body=table(plain(1, 10) + [row(11, tr_cls='nh'), row(12, TAIL_ROW, 'Tail row')]),
        comment='''
    Rows 1-10 (200px), row 11, a no-hanging TR, then row 12, the last row:
    lines 1-20, then a block of 330px that cannot be cut. Lines 1-12 fit
    on page 1 under row 11, so the row starts there and is cut as usual:
    the no-hanging row is not separated from it. On page 2, the last part
    of the table has no signpost below it: 500 - 24 = 476px, lines 13-20
    take 160px, and the block is reduced a little to the 316px left.
    Expected: the same layout as case 08, the same table without the mark:
    the rule does not change a row that starts on the page, also in the
    parts after the first one.'''),
    '08': dict(
        title='The table of case 07 without the mark',
        body=table(plain(1, 11) + [row(12, TAIL_ROW, 'Tail row')]),
        comment='''
    The table of case 07 where row 11 is not marked: the layout case 07 must
    have.
    Expected: lines 1-12 of row 12 on page 1, the rest on page 2, the block
    reduced to the 316px left under line 20.'''),
    '09': dict(
        title='Little room under a chain of marked TRs: a row of an image fits there whole, reduced',
        body=table([row(i, tr_cls='nh') for i in range(1, 23)]
                   + [row(23, block('image', 44), 'Image row'), row(24)]),
        comment='''
    The table starts at the top of page 1. Rows 1-22 are no-hanging
    (440px), then row 23 with a block of 44px that the slicer may reduce as
    an image, and nothing else but its label. Under row 22 there are
    500 - 440 - 24 = 36px (less the signpost below the part): less than the
    least piece of a row, two lines of 20px, so the row is not cut there.
    But the whole row fits there with the block reduced to 82%, within the
    usual limit of a reduction: nothing is torn off the row, so it stays.
    Expected: rows 21 and 22 and the block of row 23 on page 1, the block
    reduced.
    Case 13 is the other side: the block is followed by text, the row would
    have to be cut, and nothing is reduced into such a small room.
    Grid case: 2270_grid_no_hanging case 14.'''),
    '10': dict(
        title='Tall marked first row: the image after it is reduced beyond the usual limit',
        body=table([row(1, block('title', 300), 'Title row', tr_cls='nh'),
                    row(2, block('image', 300), 'Image row')] + plain(3, 4)),
        comment='''
    The table starts at the top of page 1. Row 1 is no-hanging and holds a
    block of 300px (a tall title). Row 2 holds a block of 300px that the
    slicer may reduce as an image. Under row 1 there are 500 - 300 - 24 =
    176px: the image fits there only reduced to 59%, below the usual limit
    of a reduction, and less than half of the page is left. There is no row
    above the no-hanging row to break at, and moving the table would give
    the same room on page 2. Keeping the row with the no-hanging row is
    worth more: the image is reduced beyond the usual limit and stays under
    it, with a warning to the user.
    Expected: rows 1 and 2 on page 1, the image reduced; a layout issue
    rowReducedBeyondLimitAfterNoHanging on page 1.
    Grid case: 2270_grid_no_hanging case 15.'''),
    '11': dict(
        title='Tall marked first row and text after it: the text moves alone',
        body=table([row(1, block('title', 450), 'Title row', tr_cls='nh'),
                    row(2, lines(1, 10), 'Text row')] + plain(3, 4)),
        comment='''
    The table starts at the top of page 1. Row 1 is no-hanging and holds a
    block of 450px (a very tall title). Row 2 holds lines 1-10 of 20px.
    Under row 1 there are 500 - 450 - 24 = 26px, less than two lines, and
    text is not reduced. There is no row above the no-hanging row to break
    at, and moving both would give the same room on page 2. Nothing better
    can be done: row 2 moves to page 2 alone, and the user is warned that
    the no-hanging row may stay alone.
    Expected: row 1 on page 1; line 1 of row 2 on page 2; a layout issue
    noHangingRowMayStayAlone on page 1.
    Grid case: 2270_grid_no_hanging case 16.'''),
    '12': dict(
        title='A marked TR that would stay alone on the next page too: it does not move',
        body=table(plain(1, 2) + [row(3, block('title', 430), 'Title row', tr_cls='nh'),
                                  row(4, lines(1, 10), 'Text row')] + plain(5, 6)),
        comment='''
    Rows 1-2 (40px), then row 3, a no-hanging TR with a block of 430px
    (a very tall title), then row 4 with lines 1-10 of 20px. Rows 1-3 fit
    on page 1 (470px of 476px), and under row 3 there are 6px, too little
    for the start of row 4. On page 2, under row 3, there would be
    500 - 24 - 430 - 24 = 22px: less than two lines too. So row 3 would
    stay alone on page 2 as well, and moving it gives nothing: it would
    only leave page 1 almost empty and take one more page. Row 3 does not
    move: it stays on page 1, row 4 goes to page 2 as usual, and the user
    is warned that the no-hanging row may stay alone.
    Expected: rows 1-3 on page 1; line 1 of row 4 on page 2; 2 pages;
    a layout issue noHangingRowMayStayAlone on page 1.'''),
    '13': dict(
        title='Too little room under a chain of marked TRs for a piece of a row: nothing is reduced into it',
        body=table([row(i, tr_cls='nh') for i in range(1, 23)]
                   + [row(23, block('image', 44) + lines(1, 6), 'Image row'), row(24)]),
        comment='''
    Case 09, where the block of 44px in row 23 is followed by lines 1-6 of
    20px. Under row 22 there are 36px, less than the least piece of a row
    (two lines of 20px). The row does not fit there whole, so it would have
    to be cut, and its first piece would be a small part torn off the row.
    The block would fit there reduced to 82%, within the usual limit, but
    nothing is reduced into such a small room: the chain breaks above its
    last row, and row 22 goes to page 2 with row 23 (the table starts at
    the top of a page, so the whole chain cannot move).
    Expected: row 21 on page 1; row 22 and the block of row 23 on page 2;
    the block keeps its height of 44px.'''),
}

if __name__ == '__main__':
    os.makedirs(OUT, exist_ok=True)
    script_attrs = "\n    data-no-hanging-selectors='.nh'"
    for name, c in CASES.items():
        page = (head(GENERATOR, c['title'], script_attrs)
                + '<style>\n' + BODY_STYLE + '\n' + STYLE + '</style>\n\n'
                + f'<body>\n  <!--{c["comment"]}\n  -->\n{c["body"]}\n</body>\n\n</html>\n')
        with open(os.path.join(OUT, f'case_{name}.html'), 'w') as f:
            f.write(page)
    print(len(CASES), 'cases in', OUT)
