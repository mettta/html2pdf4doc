"""Make the cases of test/end2end/2000_splitters/2335_table_grid_row_cut_edges.

Usage (from the root of the repository): python3 -I test/end2end/generators/gen_table_grid_row_cut_edges.py
"""
import os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import row_block_head

OUT = os.path.join(os.path.abspath(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '..')), 'test/end2end/2000_splitters/2335_table_grid_row_cut_edges')
# * The page of group 2345_table_grid_row_middle_block, with a frame.
FRAME_STYLE = '''
  .frame {
    padding: 12px;
    border: 4px solid #c60;
    background: #fff3e0;
  }
'''

def paragraphs(n, start=1):
    return ''.join(f'\n      <p data-testid="p-{i}">Paragraph {i}.</p>' for i in range(start, start + n))

LONG = ' '.join(['A line of the note that is long enough to wrap.'] * 3)
NOTE = '\n      <div class="frame" data-testid="frame"><p style="margin: 0">A short note in a frame.</p></div>'
BLOCK = '\n      <div data-testid="like_image" filler="blue" style="width: 200px; height: 300px"></div>'

def table(content):
    return f'  <table class="table" data-testid="table-under-test">\n    <tr><td>{content}\n    </td></tr>\n  </table>\n'

def grid(content):
    return f'  <div class="grid" data-testid="grid-under-test">\n    <div>Label</div><div>{content}\n    </div>\n  </div>\n'

pusher = '  <div data-testid="pusher" filler style="height: 160px"></div>\n'

cases = {
  '01': ('Frame that ends a part of a table row', '''
    Paragraphs, a note in a frame and a block of 300px in one table cell.
    The block does not fit under the note and moves to the next part of the
    row. The first part ends with the note, and the note ends there: it is
    whole, so it keeps its bottom padding and border.
    Expected: the frame on page 1 with its bottom padding and border; the
    block on page 2.''',
    pusher + table(paragraphs(3) + NOTE + BLOCK + paragraphs(1, 4))),
  '02': ('Frame that starts a part of a table row', '''
    Paragraphs, a block of 300px and a note in a frame in one table cell.
    The note does not fit under the block and moves to the next part of the
    row, which starts with it. The note is whole there, so it keeps its top
    padding and border.
    Expected: the frame on page 2 with its top padding and border.''',
    '  <div data-testid="pusher" filler style="height: 40px"></div>\n'
    + table(paragraphs(3) + BLOCK.replace('300px', '330px') + NOTE + paragraphs(1, 4))),
  '03': ('Frame cut between two parts of a table row', '''
    A note in a frame with several paragraphs is cut between two parts of
    the row. The frame goes on from the first part to the second, so it has
    no bottom padding and border at the end of the first part, and no top
    padding and border at the start of the second.
    Expected: the frame in two parts; the first without its bottom edge,
    the second without its top edge.''',
    pusher + table(paragraphs(3) + '\n      <div class="frame" data-testid="frame">'
    + ''.join(f'<p data-testid="n-{i}">{LONG}</p>' for i in range(1, 7)) + '</div>' + paragraphs(1, 4))),
  '04': ('Frame that ends a part of a grid row', '''
    The content of case 01 in a grid item.
    Expected: the frame on page 1 with its bottom padding and border; the
    block on page 2.''',
    pusher + grid(paragraphs(3) + NOTE + BLOCK + paragraphs(1, 4))),
  '05': ('Frame that starts a part of a grid row', '''
    The content of case 02 in a grid item. A grid part has no signposts, so
    the block is 24px taller (354px) than in the table: the note still does
    not fit under it on page 1.
    Expected: the frame on page 2 with its top padding and border.''',
    '  <div data-testid="pusher" filler style="height: 40px"></div>\n'
    + grid(paragraphs(3) + BLOCK.replace('300px', '354px') + NOTE + paragraphs(1, 4))),
  '06': ('Frame cut between two parts of a grid row', '''
    The content of case 03 in a grid item.
    Expected: the frame in two parts; the first without its bottom edge,
    the second without its top edge.''',
    pusher + grid(paragraphs(3) + '\n      <div class="frame" data-testid="frame">'
    + ''.join(f'<p data-testid="n-{i}">{LONG}</p>' for i in range(1, 7)) + '</div>' + paragraphs(1, 4))),
}

for name, (title, comment, body) in cases.items():
    head = row_block_head('gen_table_grid_row_cut_edges.py', title, FRAME_STYLE)
    with open(os.path.join(OUT, f'case_{name}.html'), 'w') as f:
        f.write(f'{head}\n<body>\n  <!--{comment}\n  -->\n{body}  <div data-testid="closer">Closer</div>\n\n</body>\n\n</html>\n')
print(len(cases), 'cases in', OUT)
