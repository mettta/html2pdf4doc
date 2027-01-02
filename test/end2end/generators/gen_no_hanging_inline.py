"""Generates the cases of no-hanging elements inside text, in
test/end2end/3000_page_break_rules/3028_no_hanging_inline.
A page has 500px for content and a line of text is 20px."""
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from common import BODY_STYLE, REPO, head

OUT = os.path.join(REPO, 'test/end2end/3000_page_break_rules/3028_no_hanging_inline')

SCRIPT_ATTRS = '''
    data-no-hanging-selectors='.keep-with-next\''''

STYLE = '''
  p {
    margin: 0;
    line-height: 20px;
  }

  b {
    background: rgba(0, 120, 255, 0.5);
  }

  .block {
    display: block;
  }

  .title {
    line-height: 20px;
  }

  .rows {
    width: 100%;
    border-collapse: collapse;
  }

  .rows td {
    padding: 0;
    line-height: 20px;
    vertical-align: top;
  }

  .grid {
    display: grid;
    grid-template-columns: 1fr 1fr;
    line-height: 20px;
  }
'''


def pusher(height):
    return f'  <div filler style="height: {height}px"></div>'


def carrier(text, css='keep-with-next'):
    return f'<b class="{css}" data-testid="carrier">{text}</b>'


def lines(*texts):
    return '<br>\n    '.join(texts)


def span(testid, text):
    return f'<span data-testid="{testid}">{text}</span>'


def paragraph(testid, content):
    return f'  <p data-testid="{testid}">\n    {content}\n  </p>'


TITLE = '  <div class="title keep-with-next" data-testid="title">A title of what comes next</div>'

AFTER = paragraph('after', lines(*[f'Line {n} of the text after.' for n in range(1, 7)]))

# * Five lines of text and then the carrier, on the sixth line.
ENDING = paragraph('text', lines(
    'This paragraph is ordinary text, and it ends with a phrase',
    'that introduces what comes after it. Only that phrase is listed',
    'as no-hanging, not the paragraph.',
    span('line4', 'The fourth line stays on the page with the first three.'),
    span('line5', 'The fifth line goes on with the last one.'),
    carrier('These last words introduce the text after.'),
))

SHORT_ENDING = paragraph('text', lines(
    'A paragraph of three lines is never cut.',
    'It ends with a phrase that is listed as no-hanging.',
    carrier('These last words introduce the text after.'),
))

# * A label of two whole lines, then four lines of text.
LONG_LABEL = paragraph('text', lines(
    carrier(lines('This label is listed as no-hanging and takes two whole lines:',
                  'it ends exactly where the second line ends.')),
    span('line3', 'The third line is the text that the label introduces.'),
    'The fourth line of that text.',
    'The fifth line of that text.',
    'The sixth line of that text.',
))

MIDWAY_LABEL = paragraph('text', lines(
    'This label is listed as no-hanging and starts on the first line,',
).replace('This label is listed as no-hanging and starts on the first line,',
          carrier('This label is listed as no-hanging.<br>It ends in the middle of the second line.')
          + ' The text goes on right here.')
    + '<br>\n    ' + lines('The third line.', 'The fourth line.', 'The fifth line.', 'The sixth line.'))

PHRASE = carrier('It introduces the rows below.')


def table(cell):
    """Three rows of two lines; the first cell of the second one is given."""
    def row(testid, first):
        return (f'    <tr data-testid="{testid}">\n      <td>{first}</td>\n'
                f'      <td>A second cell.<br>Its second line.</td>\n    </tr>')
    return ('  <table class="rows">\n'
            + row('row-1', 'The first row.<br>Its second line.') + '\n'
            + row('row-2', cell) + '\n'
            + row('row-3', 'The row below.<br>Its second line.') + '\n'
            + '  </table>')


def ending_table(cell):
    """Two rows of two lines; the phrase is in the last cell of the last one."""
    return ('  <table class="rows" data-testid="table">\n'
            '    <tr data-testid="row-1">\n      <td>The first row.<br>Its second line.</td>\n'
            '      <td>A second cell.<br>Its second line.</td>\n    </tr>\n'
            '    <tr data-testid="row-2">\n      <td>The last row.<br>Its second line.</td>\n'
            f'      <td>{cell}</td>\n    </tr>\n'
            '  </table>')


ENDING_TABLE_COMMENT = '''The page holds 500px of content. A gray spacer takes 390px, so 110px are left
on page 1: the table of two rows, and under it 30px, not enough for two lines of
the text after.'''


def grid(cell):
    """Three rows of two lines; both items of the second one are given."""
    def row(testid, item):
        return (f'    <div data-testid="{testid}">{item}</div>\n'
                f'    <div>{item}</div>')
    return ('  <div class="grid">\n'
            + row('row-1', 'The first row.<br>Its second line.') + '\n'
            + row('row-2', cell) + '\n'
            + row('row-3', 'The row below.<br>Its second line.') + '\n'
            + '  </div>')


ROW_COMMENT = '''The page holds 500px of content. A gray spacer takes 390px, so 110px are left
on page 1: two rows of two lines and the note that a table goes on, and not
the third row.'''

CASES = {
    'cell_ending_moves_row': (
        'A row whose cell ends with a no-hanging phrase goes with the next row',
        ROW_COMMENT + '''
A cell of the second row ends with a phrase that is listed as no-hanging. The
phrase introduces the rows below, and a mark in any cell holds its whole row.
Expected: the second row moves to page 2 with the third one.''',
        pusher(390), table('Some text first.<br>' + PHRASE)),
    'paragraph_in_cell_ending_moves_row': (
        'The same phrase at the end of a paragraph inside a cell',
        ROW_COMMENT + '''
A cell of the second row holds a paragraph that ends with a no-hanging phrase.
Expected: the second row moves to page 2 with the third one.''',
        pusher(390), table('<p>Some text first.<br>' + PHRASE + '</p>')),
    'label_in_cell_keeps_row': (
        'A no-hanging label at the start of a cell does not hold its row',
        ROW_COMMENT + '''
A cell of the second row starts with a label that is listed as no-hanging. What
it introduces is the text after it in the same cell.
Expected: the second row stays on page 1, and only the third one moves.''',
        pusher(390), table(carrier('A label.') + '<br>The text of the label.')),
    'table_ending_moves_table': (
        'A table that ends with a no-hanging phrase goes with the block after it',
        ENDING_TABLE_COMMENT + '''
The last cell ends with a phrase that introduces the text after the table. The
mark passes from the cell to the table, as from any element at its end.
Expected: the table moves to page 2 with that text.''',
        pusher(390), ending_table('Some text first.<br>' + carrier('It introduces the text below.'))
        + '\n' + AFTER),
    'paragraph_table_ending_moves_table': (
        'The same phrase at the end of a paragraph in the last cell',
        ENDING_TABLE_COMMENT + '''
The last cell holds a paragraph that ends with a no-hanging phrase.
Expected: the table moves to page 2 with the text after it.''',
        pusher(390), ending_table('<p>Some text first.<br>' + carrier('It introduces the text below.') + '</p>')
        + '\n' + AFTER),
    'grid_items_ending_move_row': (
        'A grid row whose items all end with a no-hanging phrase',
        ROW_COMMENT + '''
Both items of the second row end with a phrase that is listed as no-hanging. A
row of a grid is no-hanging when all its items are.
Expected: the second row moves to page 2 with the third one.''',
        pusher(390), grid('Some text first.<br>' + PHRASE)),
    'whole_paragraph_moves': (
        'A no-hanging element that is all of its paragraph moves it',
        '''The page holds 500px of content. A gray spacer takes 450px, so 50px are left
on page 1. The bold element is all the content of its paragraph: it is the title
of the text after it. So the whole paragraph is no-hanging. Under it 30px are
left, not enough for two lines of the text after.
Expected: the title paragraph moves to page 2 with that text.''',
        pusher(450), paragraph('text', carrier('This bold line is the whole paragraph: it is a title.')) + '\n' + AFTER),
    'label_starts_paragraph': (
        'A no-hanging label at the start does not make its paragraph no-hanging',
        '''The page holds 500px of content. A gray spacer takes 420px, so 80px are left
on page 1. The first paragraph takes 40px and starts with a bold label; text
follows the label inside it. The title after that paragraph is listed too.
Under the title 20px are left, not enough for two lines of the text after.
Expected: the title moves to page 2 with that text, and the paragraph with the
label stays on page 1.''',
        pusher(420), paragraph('text', carrier('This label names the paragraph.')
                               + ' The text of the paragraph goes on after the label and is long enough to take a second line.')
        + '\n' + TITLE + '\n' + AFTER),
    'word_in_text': (
        'A no-hanging word inside a sentence does not make its paragraph no-hanging',
        '''The page holds 500px of content. A gray spacer takes 420px, so 80px are left
on page 1. A broad selector can mark any bold word; here it is one word in the
middle of a sentence. The title after the paragraph does not fit with the text
after it.
Expected: the title moves to page 2, and the paragraph with the word stays on
page 1.''',
        pusher(420), paragraph('text', 'A sentence with one ' + carrier('marked') + ' word in the middle of it, which goes on long '
                               'enough to take a second line in this paragraph.')
        + '\n' + TITLE + '\n' + AFTER),
    'block_label_starts_paragraph': (
        'A no-hanging block followed by text does not make its parent no-hanging',
        '''The page holds 500px of content. A gray spacer takes 420px, so 80px are left
on page 1. The label is a block by its style, and text follows it inside the
same paragraph. So the label introduces that text, not what comes after the
paragraph.
Expected: the title after the paragraph moves to page 2, and the paragraph stays
on page 1.''',
        pusher(420), paragraph('text', carrier('This label is a block of its own.', 'block keep-with-next')
                               + '\n    The text of the paragraph is on its second line.')
        + '\n' + TITLE + '\n' + AFTER),
    'ending_moves_last_lines': (
        'A paragraph that ends with a no-hanging phrase sends its last lines on',
        '''The page holds 500px of content. A gray spacer takes 350px, so 150px are left
on page 1. The paragraph of six lines takes 120px and ends with a bold phrase
that is listed as no-hanging. Under the paragraph 30px are left, not enough for
two lines of the text after.
Expected: the last two lines move to page 2 with that text, and the first four
stay on page 1.''',
        pusher(350), ENDING + '\n' + AFTER),
    'ending_at_page_bottom_moves_last_lines': (
        'A paragraph that fills the page and ends with a no-hanging phrase',
        '''The page holds 500px of content. A gray spacer takes 390px, so 110px are left
on page 1: exactly the six lines of the paragraph. The block after it has a top
margin, so it starts below the bottom of the page. The paragraph ends with a
bold phrase that is listed as no-hanging.
Expected: the last two lines move to page 2 with the block after.''',
        pusher(380), ENDING + '\n' + AFTER.replace('<p ', '<p style="margin-top: 20px" ')),
    'ending_of_short_paragraph_moves_it': (
        'A short paragraph that ends with a no-hanging phrase moves whole',
        '''The page holds 500px of content. A gray spacer takes 420px, so 80px are left
on page 1. The paragraph of three lines ends with a bold phrase that is listed
as no-hanging. Three lines are too few to be cut.
Expected: the whole paragraph moves to page 2 with the text after it.''',
        pusher(420), SHORT_ENDING + '\n' + AFTER),
    'ending_stays_when_text_fits': (
        'A paragraph with a no-hanging ending is not cut when the text after fits',
        '''The page holds 500px of content. A gray spacer takes 300px, so 200px are left
on page 1. The paragraph of six lines ends with a no-hanging phrase, and the
text after it starts under it on the same page.
Expected: the paragraph is whole on page 1.''',
        pusher(300), ENDING + '\n' + AFTER),
    'label_of_two_lines_is_not_cut_off': (
        'A page does not end right after a no-hanging label',
        '''The page holds 500px of content. A gray spacer takes 460px, so 40px are left
on page 1: exactly the two lines of the label. A page break after them would
leave the label at the bottom of the page, apart from the text it introduces.
Expected: the paragraph starts on page 2.''',
        pusher(460), LONG_LABEL),
    'label_of_two_lines_keeps_a_line': (
        'A page may end one line after a no-hanging label',
        '''The page holds 500px of content. A gray spacer takes 440px, so 60px are left
on page 1: the two lines of the label and the first line of the text.
Expected: the label and that line stay on page 1.''',
        pusher(440), LONG_LABEL),
    'label_ending_inside_a_line': (
        'A page may end after the line on which a label ends in the middle',
        '''The page holds 500px of content. A gray spacer takes 460px, so 40px are left
on page 1. The label ends in the middle of the second line, and the text goes on
on that line. So a page break after the second line does not separate them.
Expected: the label stays on page 1.''',
        pusher(460), MIDWAY_LABEL),
}

os.makedirs(OUT, exist_ok=True)
for name, (title, comment, before, content) in CASES.items():
    page = (head('gen_no_hanging_inline.py', title, SCRIPT_ATTRS)
            + '<style>\n' + BODY_STYLE + STYLE + '</style>\n\n'
            + f'<body>\n<!--\n{comment}\n-->\n{before}\n{content}\n'
            + '</body>\n\n</html>\n')
    # * Without the markup debug mode, as on the site of a user: in that mode
    # * the marks of the library are also attributes in the document.
    debug = '    data-markup-debug-mode="true"\n'
    assert debug in page
    page = page.replace(debug, '')
    with open(os.path.join(OUT, f'case_{name}.html'), 'w') as f:
        f.write(page)
print(len(CASES), 'cases in', OUT)
