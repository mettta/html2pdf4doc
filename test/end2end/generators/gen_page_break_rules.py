"""Generates the cases of the no-break and no-hanging rules, in
test/end2end/3000_page_break_rules: 3010_no_break and 3020_no_hanging.
A page has 500px for content."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BODY_STYLE, REPO, head

OUT = os.path.join(REPO, 'test/end2end/3000_page_break_rules')

SCRIPT_ATTRS = '''
    data-no-break-selectors='.keep-whole'
    data-no-hanging-selectors='.keep-with-next\''''

STYLE = '''
  p {
    margin: 0;
    line-height: 20px;
  }

  img {
    display: block;
  }

  .table {
    width: 100%;
    border-collapse: collapse;
  }

  .table td {
    height: 40px;
    padding: 0;
    background: rgba(0, 120, 255, 0.5);
  }

  .grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    background: rgba(0, 120, 255, 0.5);
  }

  .grid > div {
    line-height: 40px;
  }

  .set-rows {
    grid-template-rows: 200px 200px;
  }

  .framed {
    height: 300px;
    background: rgba(0, 120, 255, 0.5);
  }

  .box {
    height: 500px;
    background: rgba(0, 120, 255, 0.5);
  }
'''

# * Six lines: a split keeps at least two of them together, 40px.
AFTER = ('  <p data-testid="after">'
         + '<br>'.join(f'Line {i} of the paragraph after.' for i in range(1, 7))
         + '</p>')


def pusher(height):
    return f'  <div filler style="height: {height}px"></div>'


def image(height):
    return (f'  <img class="keep-with-next" data-testid="target" src="../../5000_whole_blocks/assets/star600.png" '
            f'width="300" height="{height}" style="object-fit: contain" alt="star">')


TABLE = ('  <table class="table keep-whole" data-testid="target">\n'
         + ''.join(f'    <tr><td>Row {i}.</td></tr>\n' for i in range(1, 11))
         + '  </table>')


def grid(classes, items=20):
    return (f'  <div class="{classes}" data-testid="target">\n'
            + ''.join(f'    <div>Item {i}.</div>\n' for i in range(1, items + 1))
            + '  </div>')


FRAMED = ('  <div class="framed keep-with-next" data-testid="target">\n'
          + ''.join(f'    <p>Line {i} of a block with a set height.</p>\n' for i in range(1, 13))
          + '  </div>')


CASES = {
    'no_break_table_moves': (
        'A no-break table moves to the next page',
        '''The page holds 500px of content. A gray spacer takes the first 150px, so
350px are left on page 1. The table below is 400px tall and does not fit there.
The config lists it in data-no-break-selectors, so it must not be cut between
pages. The table holds text, and text must stay readable, so the table is not
made smaller to fit into the 350px.
Expected: the whole table is on page 2, still 400px tall.''',
        pusher(150), TABLE),
    'no_break_grid_moves': (
        'A no-break grid moves to the next page',
        '''The page holds 500px of content. A gray spacer takes the first 150px, so
350px are left on page 1. The grid below is 400px tall and does not fit there.
The config lists it in data-no-break-selectors, so it must not be cut between
pages. The grid holds text, and text must stay readable, so the grid is not
made smaller to fit into the 350px.
Expected: the whole grid is on page 2, still 400px tall.''',
        pusher(150), grid('grid keep-whole')),
    'unsupported_grid_moves': (
        'A grid that the library cannot split moves to the next page',
        '''The page holds 500px of content. A gray spacer takes the first 150px, so
350px are left on page 1. The grid below is 400px tall and does not fit there.
Its rows have heights set with grid-template-rows, and the library cannot split
such a grid yet. So it treats the grid as a block that must not be cut, and does
not make it smaller, because it holds text.
Expected: the whole grid is on page 2, still 400px tall, and the user gets a
message that the layout of this grid is not supported.''',
        pusher(150), grid('grid set-rows', items=4)),
    'no_hanging_sized_block_moves': (
        'A no-hanging block with a set height is not cut',
        '''The page holds 500px of content. A gray spacer takes the first 300px, so
200px are left on page 1. The block below has a set height of 300px and holds
twelve short paragraphs. The config lists it in data-no-hanging-selectors, so it
must not be the last element on a page. A block with a set height is placed as
one piece, and no-hanging does not change that: the block is not cut between
its paragraphs.
Expected: the whole block is on page 2, still 300px tall, and the paragraph
after it is on page 2 too.''',
        pusher(300), FRAMED),
    'no_hanging_image_room_for_text_moves': (
        'A no-hanging image moves when the text after it fits under it',
        '''The page holds 500px of content. A gray spacer takes the first 150px, so
350px are left on page 1. The image below is 440px tall. The config lists it in
data-no-hanging-selectors, so it must not be the last element on a page.
The image could be made 350px tall and stay on page 1, but then nothing would
follow it there. If it moves to page 2, 60px are left under it. The paragraph
after it needs at least 40px, because its first two lines are not separated.
So the paragraph starts right under the image.
Expected: the image is on page 2, still 440px tall, and the paragraph starts on
page 2 under it.''',
        pusher(150), image(440)),
    'no_hanging_image_reduced_for_text_moves': (
        'A no-hanging image moves and gets smaller, so that text fits under it',
        '''The page holds 500px of content. A gray spacer takes the first 150px, so
350px are left on page 1. The image below is 470px tall. The config lists it in
data-no-hanging-selectors, so it must not be the last element on a page.
The paragraph after it needs at least 40px under the image, because its first
two lines are not separated. On page 2, 30px are left under the image at its own
height, so the image is made 460px tall, and then the two lines fit.
Expected: the image is on page 2, 460px tall, and the paragraph starts on page 2
under it.''',
        pusher(150), image(470)),
    'no_hanging_box_page_tall_moves': (
        'A no-hanging box as tall as a page moves and gets smaller',
        '''The page holds 500px of content. A gray spacer takes the first 150px, so
350px are left on page 1. The box below is empty and 500px tall, as tall as the
whole page. The config lists it in data-no-hanging-selectors, so it must not be
the last element on a page. The paragraph after it needs at least 40px under
the box. So on page 2 the box is made 460px tall.
Expected: the box is on page 2, 460px tall, and the paragraph starts on page 2
under it.''',
        pusher(150), '  <div class="box keep-with-next" data-testid="target"></div>'),
    'no_hanging_image_no_room_for_next_block_stays': (
        'A no-hanging image stays when it would be the last element anyway',
        '''The page holds 500px of content. A gray spacer takes the first 150px, so
350px are left on page 1. The image below is 450px tall. The config lists it in
data-no-hanging-selectors, so it must not be the last element on a page.
The block after the image is 300px tall and must not be cut. To have it under
the image on page 2, the image would have to be 200px tall, less than half of
its height, and an image is not made that small. So on page 2 the image would be
the last element as well, and moving it would not help.
Expected: the image is made 350px tall and stays on page 1, and the block after
it starts page 2.''',
        pusher(150), image(450) + '\n  <div class="keep-whole framed" data-testid="after">Block after.</div>'),
}

for name, (title, comment, before, target) in CASES.items():
    page = (head('gen_page_break_rules.py', title, SCRIPT_ATTRS)
            + '<style>\n' + BODY_STYLE + STYLE + '</style>\n\n'
            + f'<body>\n<!--\n{comment}\n-->\n{before}\n{target}\n'
            + ('' if 'data-testid="after"' in target else f'{AFTER}\n')
            + '</body>\n\n</html>\n')
    # * The names of the cases of a grid that the library cannot split and of
    # * the no-break cases say which rule they are about.
    group = '3020_no_hanging' if name.startswith('no_hanging') else '3010_no_break'
    os.makedirs(os.path.join(OUT, group), exist_ok=True)
    with open(os.path.join(OUT, group, f'case_{name}.html'), 'w') as f:
        f.write(page)
print(len(CASES), 'cases in', OUT)
