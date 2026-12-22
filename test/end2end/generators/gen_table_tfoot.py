"""End2end cases for the room of the rows in each part of a split table:
the TFOOT takes room only in the last part, as its last row, and does not
start a part alone.
Usage: python3 -I test/end2end/generators/gen_table_tfoot.py
  (writes test/end2end/2000_splitters/2120_table_tfoot)"""
import os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import REPO, table_parts_page

OUT = os.path.join(REPO, 'test/end2end/2000_splitters/2120_table_tfoot')
os.makedirs(OUT, exist_ok=True)



def rows(n):
    return '\n'.join(f'      <tr><td data-testid="row-{i}">Row {i}</td><td>Value {i}</td></tr>'
                     for i in range(1, n + 1))


def text_row(lines):
    text = '<br>'.join(f'<span data-testid="line-{i}">Line {i}</span>' for i in range(1, lines + 1))
    return f'      <tr><td>Text</td><td>{text}</td></tr>'


def image_row(h, cls=''):
    return ('      <tr><td>Image</td><td data-testid="image">'
            f'<svg{cls} width="200" height="{h}" xmlns="http://www.w3.org/2000/svg">'
            f'<rect width="200" height="{h}" fill="#9bd"/></svg></td></tr>')


def block_row(padding):
    # * A block that cannot be cut and is not an image: one word under a top
    # * padding. The slicer cannot cut it and does not plan to reduce it, so
    # * the row is moved or reduced as a whole.
    return ('      <tr><td>Block</td><td data-testid="image">'
            f'<div style="padding-top:{padding}px; background:#9bd">Word</div></td></tr>')


def tfoot_lines(n):
    lines = '<br>'.join(f'Total, line {i}' for i in range(1, n + 1))
    return f'    <tfoot><tr><td data-testid="foot">Footer</td><td>{lines}</td></tr></tfoot>\n'


def filler(h):
    return f'  <div data-testid="filler" style="height:{h}px; background:#eee"></div>\n'


def two_row_foot():
    return ('    <tfoot><tr><td data-testid="foot">Footer</td><td>Total</td></tr>\n'
            '      <tr><td>Footer 2</td><td>Total 2</td></tr></tfoot>\n')


def empty_row(h):
    return f'      <tr><td data-testid="empty-row" style="height:{h}px">Empty</td><td></td></tr>'


def padded_row(padding):
    # * A row whose height is held by the top padding of its cell: there is
    # * nothing in it to reduce, and it has no set height.
    return f'      <tr><td data-testid="empty-row" style="padding-top:{padding}px">Empty</td><td></td></tr>'


def rowspan_rows(n, span_on_last):
    # * Text rows 1..n; a cell with rowspan=2 either in the last row
    # * (it has no row below it in the TBODY) or in the row before it.
    out = []
    for i in range(1, n + 1):
        lines = '<br>'.join(f'<span data-testid="r{i}-line-{k}">Row {i}, line {k}</span>' for k in range(1, 4))
        if (span_on_last and i == n) or (not span_on_last and i == n - 1):
            out.append(f'      <tr><td rowspan="2" data-testid="span-{i}">Span</td><td>{lines}</td></tr>')
        elif not span_on_last and i == n:
            out.append(f'      <tr><td>{lines}</td></tr>')
        else:
            out.append(f'      <tr><td>Row {i}</td><td>{lines}</td></tr>')
    return '\n'.join(out)


def table(n, tfoot=True, caption=False, last='', foot=None):
    return ('  <table data-testid="table">\n'
            + ('    <caption>Caption</caption>\n' if caption else '')
            + '    <thead><tr><th>Name</th><th>Value</th></tr></thead>\n'
            + f'    <tbody>\n{rows(n)}\n' + (f'{last}\n' if last else '') + '    </tbody>\n'
            + ((foot or '    <tfoot><tr><td data-testid="foot">Footer</td><td>Total</td></tr></tfoot>\n') if tfoot else '')
            + '  </table>')


cases = {
    '01': ('Tall TFOOT in a long table', '''
    A long table with a tall TFOOT (100px). The TFOOT is only in the last
    part of the table. The parts before it must not keep room for it:
    each part after the first holds as many rows as without a TFOOT.
    Expected: 4 pages; rows 25, 47 and 69 start pages 2, 3 and 4 (22 rows
    a page); the TFOOT on page 4.''', table(80)),
    '02': ('TFOOT that does not fit under the last rows', '''
    The same table with 68 rows: the rows fill page 3, and the TFOOT does
    not fit under them. It must not start page 4 alone, apart from the rows
    it sums up: the last row moves to page 4 with it.
    Expected: 4 pages; row 67 on page 3; row 68 and the TFOOT on page 4.''',
     table(68)),
    '03': ('TFOOT that does not fit under a tall text row', '''
    10 rows, then a row of 12 lines of text. The row fits on page 1, the
    TFOOT does not fit under it. The row is cut so that only its last lines
    go to page 2 with the TFOOT, and page 1 stays full.
    Expected: 2 pages; line 10 on page 1; lines 11 and 12 and the TFOOT
    on page 2.''', table(10, last=text_row(12))),
    '04': ('TFOOT under an image that may be reduced', '''
    3 rows, then a row with an image of 400px: the row fits on page 1,
    the TFOOT does not fit under it. The image cannot be cut. It is
    reduced, as far as the rules for images allow, so that the TFOOT fits
    under it.
    Expected: 1 page; the image and the TFOOT on page 1.''', table(3, last=image_row(400))),
    '05': ('TFOOT under an image that fills a page', '''
    24 rows (page 1), then a row with an image of 440px: it is the only
    row on page 2, and the TFOOT does not fit under it. The image is
    reduced so that the TFOOT fits under it, and the TFOOT does not go to
    page 3 alone.
    Expected: 2 pages; the image and the TFOOT on page 2.''', table(24, last=image_row(440))),
    '06': ('TFOOT under an image that may not be reduced so much', '''
    10 rows, then a row with an image of 260px: it fits on page 1, the
    TFOOT does not fit under it. The image would have to be reduced too
    much, so the row with the image moves to page 2 with the TFOOT.
    Expected: 2 pages; row 10 on page 1; the image and the TFOOT on page 2.''',
     table(10, last=image_row(260))),
    '07': ('TFOOT under an image that must keep its size', '''
    1 row, then a row with an image of 440px that must keep its size
    (data-no-scale-selectors): the row fits on page 1, the TFOOT does not.
    The image cannot be cut. On page 2 the row and the TFOOT would not fit
    together either, so the image is reduced in any case, though it must
    keep its size. The room on page 1 is close to the room on page 2 (at
    least 3/4 of it), so the image is reduced on page 1, and the table does
    not leave page 1 almost empty. See case 20 for less room on page 1.
    Expected: 1 page; the image and the TFOOT on page 1.''',
     table(1, last=image_row(440, cls=' class="noscale"')),
     "\n    data-no-scale-selectors='.noscale'"),
    '08': ('TFOOT that leaves little room for the last row', '''
    24 rows (page 1), then a text row of 3 lines, then a TFOOT of 23 lines
    of text. The text row starts page 2, and the TFOOT does not fit under
    it. The row cannot be cut (each part keeps 2 lines at least) and cannot
    get more room. Its content is reduced to the room the TFOOT leaves.
    Expected: 2 pages; the 3 lines and the TFOOT on page 2.''',
     table(24, last=text_row(3), foot=tfoot_lines(23))),
    '09': ('TFOOT taller than a page', '''
    10 rows, then a text row of 4 lines, then a TFOOT of 35 lines of text,
    taller than a page. This is a strange layout (an accident). The text row
    is cut: its last lines and the TFOOT take page 2 as one block, and this
    last part of the table is reduced as a whole to fit the page. The user
    is warned.
    Expected: 2 pages; line 2 on page 1; line 3 and the TFOOT on page 2.''',
     table(10, last=text_row(4), foot=tfoot_lines(35))),
    '10': ('One row and a TFOOT that leaves no room for it', '''
    The only row has an image of 300px, and the TFOOT has 25 lines of text.
    This is an accident: the whole table, the row and the TFOOT, is reduced
    as one block to fit the page. The user is warned.
    Expected: 1 page; the image and the TFOOT on page 1.''',
     table(0, last=image_row(300), foot=tfoot_lines(25))),
    '11': ('A TFOOT accident under a piece of a row at the top of a page', '''
    20 rows, then a text row of 10 lines, then a TFOOT of 25 lines of text.
    The text row is cut by the page: lines 1-4 on page 1, the rest starts
    page 2. The TFOOT leaves no room for a row there (an accident). That
    piece of the row is not cut again, which would leave a short piece alone
    on page 2: it takes page 2 with the TFOOT, and they are reduced together.
    Expected: 2 pages; line 4 on page 1; line 5 and the TFOOT on page 2.''',
     table(20, last=text_row(10), foot=tfoot_lines(25))),
    '12': ('A last row with a set height that does not fit with a tall TFOOT', '''
    24 rows (page 1), then an empty row with a set height of 300px, then
    a TFOOT of 11 lines of text. The row is lower than a page, but with the
    TFOOT it is taller than any part: it can never be placed as it is. Its
    set height is reduced to half of the room the row has in the last part
    (see _fitSetHeightsToParts in rowSplitter.js), and the user is told.
    Nothing is reduced by a transform, and there is no accident.
    Case 26 is the other side: the height of the row is held by a block,
    not by a set height, and it ends as an accident.
    Expected: 2 pages; the row, about 130px, and the TFOOT on page 2, the
    TFOOT at its own size.''',
     table(24, last=empty_row(300), foot=tfoot_lines(11))),
    '13': ('A table of one row low on the page, with a caption and a TFOOT of two rows', '''
    A block of 250px, then a table with a caption, one row with an image of
    150px, and a TFOOT of two rows. The row fits on page 1, the TFOOT does
    not. The row is row 0, so it starts page 2 by moving the whole table
    there, and the TFOOT goes with it.
    Expected: 2 pages; the block on page 1; the image and the TFOOT on page 2.''',
     filler(250) + table(0, caption=True, last=image_row(150), foot=two_row_foot())),
    '14': ('A table of one row low on the page, with a TFOOT taller than the rest of a page', '''
    A block of 150px, then a table with one row with an image of 300px and
    a TFOOT of 25 lines of text. This is an accident: the whole table moves
    to page 2 and is reduced there as one block. The user is warned.
    Expected: 2 pages; the block on page 1; the image and the TFOOT on page 2.''',
     filler(150) + table(0, last=image_row(300), foot=tfoot_lines(25))),
    '15': ('TFOOT with the last row, no signposts', '''
    The same as case 07 (an image that must keep its size, after one row),
    with the signposts turned off (data-split-label-height = 0). The rooms
    here and in a new part are compared with no room given back for a
    bottom signpost. See case 21 for the row that moves.
    Expected: 1 page; the image and the TFOOT on page 1.''',
     table(1, last=image_row(440, cls=' class="noscale"')),
     "\n    data-no-scale-selectors='.noscale'\n    data-split-label-height='0px'"),
    '16': ('TFOOT taller than a page, no signposts', '''
    The same as case 09 (an accident), with the signposts turned off.
    The last part of the table gets the room of a whole page.
    Expected: 2 pages; line 2 on page 1; line 3 and the TFOOT on page 2.''',
     table(10, last=text_row(4), foot=tfoot_lines(35)),
     "\n    data-split-label-height='0px'"),
    '17': ('TFOOT after a last row with ROWSPAN', '''
    Text rows of 3 lines; the last row has a cell with rowspan=2 (there is no
    row below it in the TBODY). The TFOOT does not fit under the rows on
    page 1. A row with ROWSPAN is not cut here: it moves with the TFOOT.
    Expected: 2 pages; the last row and the TFOOT on page 2.''',
     '  <table data-testid="table">\n    <thead><tr><th>Name</th><th>Value</th></tr></thead>\n'
     f'    <tbody>\n{rowspan_rows(8, True)}\n    </tbody>\n'
     '    <tfoot><tr><td data-testid="foot">Footer</td><td>Total</td></tr></tfoot>\n  </table>'),
    '18': ('Table with border-spacing', '''
    A table of 40 rows in the separate border model, with a vertical
    border-spacing of 12px. The spacing above the first row of a part is
    counted once: it is in the offset of the first row, and the empty table
    measured for the frame of a part does not count it again.
    The first part has no signpost above it and takes 13 rows; each next
    part has two signposts and takes 12 rows.
    Expected: 4 pages; row 13 on page 1, row 14 on page 2; row 26 on page 3;
    row 38 on page 4.''',
     table(40, tfoot=False).replace(
         '<table data-testid="table">',
         '<table data-testid="table" style="border-collapse: separate; border-spacing: 0 12px">')),
    '19': ('Table with a bottom margin at the end of the document', '''
    A table of 47 rows with a bottom margin of 30px is the last element of
    the document. Its last row fits in the last part only because that part
    has no bottom signpost. At the end of the document the bottom margin
    separates the table from nothing: it is reset, as at the end of every
    page, on the last part of the table (the table keeps the original as
    its first part). Otherwise the margin goes past the bottom of the page.
    Expected: 2 pages; row 47 on page 2; nothing past the bottom of a page.''',
     table(47, tfoot=False).replace(
         '<table data-testid="table">',
         '<table data-testid="table" style="margin-bottom: 30px">')),
    '20': ('TFOOT under an image that must keep its size, little room', '''
    The same as case 07, after a block of 250px: the room for the image
    row on page 1 is less than 3/4 of the room it gets on page 2. The row
    moves to page 2 with the TFOOT. There they do not fit together, and the
    row cannot get more room: the image is reduced to the room the TFOOT
    leaves, though it must keep its size, as such a block is reduced in its
    best window in the main flow of the page.
    Expected: 2 pages; row 1 on page 1; the image and the TFOOT on page 2.''',
     filler(250) + table(1, last=image_row(440, cls=' class="noscale"')),
     "\n    data-no-scale-selectors='.noscale'"),
    '21': ('TFOOT under an image that must keep its size, little room, no signposts', '''
    The same as case 20 (little room on page 1), with the signposts turned
    off (data-split-label-height = 0). The row moves to page 2 with the
    TFOOT and is reduced there, in a part that has no signpost above it:
    the room there is counted with no signposts.
    Expected: 2 pages; row 1 on page 1; the image and the TFOOT on page 2.''',
     filler(250) + table(1, last=image_row(440, cls=' class="noscale"')),
     "\n    data-no-scale-selectors='.noscale'\n    data-split-label-height='0px'"),
    '22': ('TFOOT under an image that does not fit on page 2', '''
    26 rows, then a row with an image of 440px that must keep its size, and
    the TFOOT. Page 2 starts with two rows, and the image row does not fit
    under them, so it cannot stay there as it is. It would move to page 3,
    but there it would be reduced anyway: the row and the TFOOT do not fit
    together on a new page. The room on page 2 is at least 3/4 of the room
    on page 3, so the image is reduced on page 2, and page 2 is not left
    almost empty. See case 23 for less room.
    Expected: 2 pages; row 26, the image and the TFOOT on page 2.''',
     table(26, last=image_row(440, cls=' class="noscale"')),
     "\n    data-no-scale-selectors='.noscale'"),
    '23': ('TFOOT under an image that does not fit on page 2, little room', '''
    The same as case 22 with 32 rows: the room for the image row on page 2
    is less than 3/4 of the room on page 3. The row moves to page 3 with the
    TFOOT and is reduced there to the room the TFOOT leaves.
    Expected: 3 pages; row 32 on page 2; the image and the TFOOT on page 3.''',
     table(32, last=image_row(440, cls=' class="noscale"')),
     "\n    data-no-scale-selectors='.noscale'"),
    '24': ('TFOOT under a block that cannot be cut and does not fit on page 2', '''
    The same as case 22, with a block that cannot be cut and is not an
    image in the last row: one word under a top padding of 420px (about
    440px). Page 2 starts with two rows, and the row does not fit under
    them. The slicer cannot cut it and does not reduce it, so the row would
    move to page 3. But there the row and the TFOOT do not fit together
    either, and the row would be reduced anyway. The room on page 2 is at
    least 3/4 of the room on page 3, so the row is reduced on page 2.
    Case 22 does not show this rule: the slicer reduces the image in the
    row first, and then the rule of case 07 is used.
    Expected: 2 pages; row 26, the block and the TFOOT on page 2.''',
     table(26, last=block_row(420))),
    '25': ('TFOOT under a block that cannot be cut and does not fit on page 2, little room', '''
    The same as case 24 with 32 rows: the room for the row on page 2 is
    less than 3/4 of the room on page 3. The row moves to page 3 with the
    TFOOT and is reduced there to the room the TFOOT leaves.
    Expected: 3 pages; row 32 on page 2; the block and the TFOOT on page 3.''',
     table(32, last=block_row(420))),
    '26': ('A last row that cannot be reduced under a tall TFOOT', '''
    24 rows (page 1), then a row whose height is held by the top padding of
    its cell (300px), then a TFOOT of 11 lines of text. The row starts
    page 2, the TFOOT does not fit under it, and there is nothing to reduce
    in the row: the padding of a cell is not reduced with its content, and
    it is not a set height. This ends as an accident: the row and the TFOOT
    are reduced together as one block.
    Expected: 2 pages; the row and the TFOOT on page 2.''',
     table(24, last=padded_row(300), foot=tfoot_lines(11))),
}

for name, (title, comment, body, *extra) in cases.items():
    with open(os.path.join(OUT, f'case_{name}.html'), 'w') as f:
        f.write(table_parts_page('gen_table_tfoot.py', title, comment, body, ''.join(extra)))
