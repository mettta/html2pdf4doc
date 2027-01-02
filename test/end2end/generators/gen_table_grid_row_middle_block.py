"""End2end cases for a block in the middle of a table or grid cell.
Usage: python3 -I test/end2end/generators/gen_table_grid_row_middle_block.py  (writes test/end2end/2000_splitters/2345_table_grid_row_middle_block)"""
import os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import row_block_head
R = os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..'))
OUT = os.path.join(R, 'test/end2end/2000_splitters/2345_table_grid_row_middle_block')
os.makedirs(OUT, exist_ok=True)

TAIL = '''  <div data-testid="closer">Closer</div>

</body>

</html>
'''


def paras(first, last, prefix='p'):
    return '\n'.join(f'      <p data-testid="{prefix}-{i}">Paragraph {i}.</p>' for i in range(first, last + 1))


def block(h, cls=''):
    c = f' class="{cls}"' if cls else ''
    return f'      <div{c} data-testid="like_image" filler="blue" style="width: 200px; height: {h}px"></div>'


def table(cell):
    return f'''  <table class="table" data-testid="table-under-test">
    <tr><td>
{cell}
    </td></tr>
  </table>
'''


def grid(cell):
    return f'''  <div class="grid" data-testid="grid-under-test">
    <div>Key</div>
    <div>
{cell}
    </div>
  </div>
'''


cases = {
  '01': ('Block in the middle of a table cell, half a page left', '''
    Six paragraphs, then a block of 480px, then more paragraphs, all in one
    table cell. Under the paragraphs, more than half of a page is left.
    The block is reduced into that space, as it is in the main flow of the
    page, and ends the first part of the row. The paragraphs after it
    start the second part.
    Expected: the block on page 1, reduced; paragraph 7 on page 2.''',
    table('\n'.join([paras(1, 6), block(480), paras(7, 10)]))),
  '02': ('Block in the middle of a grid cell, half a page left', '''
    The same content as case 01, in a grid cell.
    Expected: the block on page 1, reduced; paragraph 7 on page 2.''',
    grid('\n'.join([paras(1, 6), block(480), paras(7, 10)]))),
  '03': ('Block in the middle of a table cell, small reduction', '''
    Eleven paragraphs, then a block of 190px. Less than half of a page is
    left under the paragraphs, but the block keeps more than 80% of its
    height there, so a small reduction is better than moving it on.
    Expected: the block on page 1, reduced a little; paragraph 12 on page 2.''',
    table('\n'.join([paras(1, 11), block(190), paras(12, 14)]))),
  '04': ('Block in the middle of a table cell moves on', '''
    Eleven paragraphs, then a block of 300px. Less than half of a page is
    left under the paragraphs, and the block would keep less than 80% of
    its height there. It moves to the next part of the row and keeps its
    size.
    Expected: paragraph 11 on page 1; the block on page 2, not reduced.''',
    table('\n'.join([paras(1, 11), block(300), paras(12, 14)]))),
  '05': ('No-scale block in the middle of a table cell', '''
    The same geometry as case 01, but the block must keep its size
    (the "no-scale" class). It is not reduced into the space left: it moves
    to the next part of the row and keeps its size.
    Expected: paragraph 6 on page 1; the block on page 2, not reduced.''',
    table('\n'.join([paras(1, 6), block(420, 'no-scale'), paras(7, 10)]))),
  '06': ('Image in the middle of a table cell', '''
    The same geometry as case 01, with an image in a wrapper instead of
    a block with a set height.
    Expected: the image on page 1, reduced; paragraph 7 on page 2.''',
    table('\n'.join([paras(1, 6),
      '      <div><img data-testid="like_image" src="../../5000_whole_blocks/assets/star600.png" width="480" height="480" alt="star"></div>',
      paras(7, 10)]))),
  '07': ('Block in the middle of one of two table cells', '''
    The same content as case 01 in the first cell, and a long text in the
    second cell. Each cell decides on its own blocks: the block in the first
    cell is reduced and ends its part; the text in the second cell is cut
    where the page ends.
    Expected: the block on page 1, reduced; paragraph 7 of the first cell
    on page 2; the second cell continues on page 2.''',
    f'''  <table class="table" data-testid="table-under-test">
    <tr><td>
{paras(1, 6)}
{block(480)}
{paras(7, 10)}
    </td><td>
{paras(1, 24, 'q')}
    </td></tr>
  </table>
'''),
  '08': ('No-scale block after a chain of labels in a table cell', '''
    Paragraphs, then a title and a label that must not be separated from
    what follows them (no-hanging), then a block that must keep its size.
    The block does not fit. It moves to the next part of the row with only
    the last link of the chain, the label, as in the main flow of the page;
    the title stays.
    Expected: the title on page 1; the label and the block on page 2,
    the block not reduced.''',
    '  <div data-testid="pusher" filler style="height: 150px"></div>\n' + table('\n'.join([
      paras(1, 4),
      '      <p class="label" data-testid="title">TITLE</p>',
      '      <p class="label" data-testid="label">LABEL:</p>',
      block(300, 'no-scale'),
      paras(5, 6)]))),
  '09': ('Ordinary block after a chain of labels in a table cell', '''
    The counterpart of case 08 with an ordinary block, without the
    no-scale class. Less than half of a page is left under the label, and
    the block would keep less than 80% of its height there, so it moves
    to the next part of the row. An ordinary block takes the whole chain
    with it: the title and the label both go to page 2, as in the main
    flow of the page. Only a no-scale block breaks the chain before its
    last link (case 08).
    Expected: paragraph 4 on page 1; the title, the label and the block
    on page 2, the block not reduced.''',
    '  <div data-testid="pusher" filler style="height: 150px"></div>\n' + table('\n'.join([
      paras(1, 4),
      '      <p class="label" data-testid="title">TITLE</p>',
      '      <p class="label" data-testid="label">LABEL:</p>',
      block(300),
      paras(5, 6)]))),
  '10': ('Block in the middle of a table cell, on the second page of the row', '''
    Twenty-two paragraphs, then a block of 480px, then more paragraphs, all
    in one cell. The paragraphs fill page 1 and go on on page 2, and the
    block is in the second part of the row. More than half of page 2 is
    left under the paragraphs there, so the block is reduced and stays on
    page 2, and the paragraphs after it go to page 3. Only the block is
    reduced: the paragraphs keep their size.
    Expected: the block on page 2, reduced; paragraph 23 on page 3.''',
    table('\n'.join([paras(1, 22), block(480), paras(23, 25)]))),
}

# * The cases 03-10 in a grid cell. The rules for a block in a cell are the
# * same in a table and in a grid (canReduceBlockIntoSpace, the chains of
# * no-hanging labels in the slicer). A grid part has no signposts, so the
# * room on a page is 24px more than in the table, and the blocks are 24px
# * taller to keep the same result.
GRID_OF = {'03': '11', '04': '12', '05': '13', '07': '14', '08': '15', '09': '16', '10': '17'}
cases.update({
  '11': ('Block in the middle of a grid cell, small reduction', '''
    The content of case 03 in a grid cell, with a block of 214px.
    Expected: the block on page 1, reduced a little; paragraph 12 on page 2.''',
    grid('\n'.join([paras(1, 11), block(214), paras(12, 14)]))),
  '12': ('Block in the middle of a grid cell moves on', '''
    The content of case 04 in a grid cell, with a block of 324px.
    Expected: paragraph 11 on page 1; the block on page 2, not reduced.''',
    grid('\n'.join([paras(1, 11), block(324), paras(12, 14)]))),
  '13': ('No-scale block in the middle of a grid cell', '''
    The content of case 05 in a grid cell, with a block of 444px.
    Expected: paragraph 6 on page 1; the block on page 2, not reduced.''',
    grid('\n'.join([paras(1, 6), block(444, 'no-scale'), paras(7, 10)]))),
  '14': ('Block in the middle of one of two grid cells', '''
    The content of case 07 in a grid row of three cells: a label, the
    cell with the block, and the cell with the long text.
    Expected: the block on page 1, reduced; paragraph 7 of the first cell
    on page 2; the second cell continues on page 2.''',
    f'''  <div class="grid" data-testid="grid-under-test" style="grid-template-columns: 80px minmax(0, 1fr) minmax(0, 1fr)">
    <div>Key</div>
    <div>
{paras(1, 6)}
{block(480)}
{paras(7, 10)}
    </div>
    <div>
{paras(1, 24, 'q')}
    </div>
  </div>
'''),
  '15': ('No-scale block after a chain of labels in a grid cell', '''
    The content of case 08 in a grid cell, with a block of 324px.
    Expected: the title on page 1; the label and the block on page 2,
    the block not reduced.''',
    '  <div data-testid="pusher" filler style="height: 150px"></div>\n' + grid('\n'.join([
      paras(1, 4),
      '      <p class="label" data-testid="title">TITLE</p>',
      '      <p class="label" data-testid="label">LABEL:</p>',
      block(324, 'no-scale'),
      paras(5, 6)]))),
  '16': ('Ordinary block after a chain of labels in a grid cell', '''
    The content of case 09 in a grid cell, with a block of 324px.
    Expected: paragraph 4 on page 1; the title, the label and the block
    on page 2, the block not reduced.''',
    '  <div data-testid="pusher" filler style="height: 150px"></div>\n' + grid('\n'.join([
      paras(1, 4),
      '      <p class="label" data-testid="title">TITLE</p>',
      '      <p class="label" data-testid="label">LABEL:</p>',
      block(324),
      paras(5, 6)]))),
  '17': ('Block in the middle of a grid cell, on the second page of the row', '''
    The content of case 10 in a grid cell.
    Expected: the block on page 2, reduced; paragraph 23 on page 3.''',
    grid('\n'.join([paras(1, 22), block(480), paras(23, 25)]))),
})

for name, (title, comment, body) in cases.items():
    with open(os.path.join(OUT, f'case_{name}.html'), 'w') as f:
        f.write(row_block_head('gen_table_grid_row_middle_block.py', title) + '\n<body>\n' + f'  <!--{comment}\n  -->\n' + body + TAIL)
print(len(cases), 'cases in', OUT)
