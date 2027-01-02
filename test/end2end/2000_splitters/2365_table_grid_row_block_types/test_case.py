import itertools
import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

#   The purpose of this group of tests is to check which blocks in a table
#   cell are reduced into the space left like an image (docs/MEDIA_POLICY.md,
#   getAtomicType): an image and an empty block with a set height (a box).
#   How such a block is placed does not depend on its type: that is tested in
#   2360_table_grid_row_block_matrix with one type. Here, one geometry: more than half
#   of page 1 is left for a block of about 480px, at the start, in the middle
#   or at the end of its cell. Such a block is reduced into that space and
#   stays on page 1.
#   Two other blocks hold text: a short table inside a cell, which the library
#   cannot split, and a block that the config does not allow to cut
#   (data-no-break-selectors). Text must stay readable, so these blocks are not
#   made smaller to fit into the space left on page 1: they move to page 2.
#   Every case also checks that the table is not wider than the page: a
#   block that is too wide for its cell would push the table out of the
#   page, and the results would not show what the case is about.
#   The cases are made by test/end2end/generators/gen_table_grid_row_block_types.py.

MEDIA_KINDS = ['height', 'img', 'img_wrapped', 'img_contents', 'canvas', 'svg']
POSITIONS = ['start', 'middle', 'end']

BLOCK = '//*[@data-testid="like_image"]'
TABLE = '//*[@data-testid="table-under-test"]'
GRID = '//*[@data-testid="grid-under-test"]'
PAGE_WIDTH = 500


def tid(name):
    return f'//*[@data-testid="{name}"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    def check_table_width(self):
        self.helper.assert_element_width_between(TABLE, 0, PAGE_WIDTH + 0.5)

    def check_neighbours(self, position, block_page):
        if position != 'start':
            self.helper.assert_element_on_the_page(tid('before-2'), 1)
        if position != 'end':
            self.helper.assert_element_on_the_page(tid('after-1'), max(block_page, 2))

    def check_media(self, kind, position):
        self.helper.open_case(path_to_this_test_file_folder, f'{kind}_{position}')
        self.helper.assert_html2pdf4doc_success()
        self.check_table_width()
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 250, 345)
        self.check_neighbours(position, 1)

    # * A table kept whole (a short table inside the cell) is never reduced
    # * into the space left, so that its text stays readable. It moves to
    # * page 2, and it is fitted to the part there.
    # * This is a fallback: a table inside a table cell is not split yet,
    # * because the splitter handles one table at a time, and the nested
    # * table would be a second one (docs/UNSUPPORTED.md). A short nested
    # * table is kept whole as a block, a long one is replaced with a note
    # * (2140_table_nested). When nested tables are split, these tests
    # * change to check the split.
    # * The widths of its cells are fixed before the outer table is cut,
    # * exactly and before anything is scaled. Each row has one short line;
    # * a cell fixed narrower than its text would wrap it to two lines and
    # * make the row taller.

    def check_unsplit_table(self, position):
        self.helper.open_case(path_to_this_test_file_folder, f'nested_table_{position}')
        self.helper.assert_html2pdf4doc_success()
        self.check_table_width()
        self.helper.assert_element_on_the_page(BLOCK, 2)
        for row in (5, 10, 15):
            self.helper.assert_element_height_between(f'{BLOCK}//tr[{row}]', 26, 29)
        if position != 'start':
            self.helper.assert_element_on_the_page(tid('before-2'), 1)
        if position != 'end':
            self.helper.assert_element_on_the_page(tid('after-1'), 3)

    def test_nested_table_start(self):
        self.check_unsplit_table('start')

    def test_nested_table_middle(self):
        self.check_unsplit_table('middle')

    def test_nested_table_end(self):
        self.check_unsplit_table('end')


    # * A block of 16 lines, 480px tall, that the config does not allow to cut
    # * (data-no-break-selectors). More than half of page 1 is left, but the
    # * block holds text, so it is not made smaller to fit there. It moves to
    # * page 2. The part of the table or grid on page 2 has a little less than
    # * 480px for it in some cases, so the block may be drawn a little smaller:
    # * from 440px to its full 480px.
    def check_no_break_text(self, position, container):
        case = f'no_break_text_{position}'
        self.helper.open_case(path_to_this_test_file_folder, case)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_width_between(container, 0, PAGE_WIDTH + 0.5)
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 440, 481)
        if position != 'start':
            self.helper.assert_element_on_the_page(tid('before-2'), 1)

    def test_no_break_text_start(self):
        self.check_no_break_text('start', TABLE)

    def test_no_break_text_middle(self):
        self.check_no_break_text('middle', TABLE)

    def test_no_break_text_end(self):
        self.check_no_break_text('end', TABLE)

    def test_no_break_text_middle_grid(self):
        self.check_no_break_text('middle_grid', GRID)

    # * The same blocks in a grid cell, in the middle of the cell: the kind
    # * of a block is found by the same code as in a table.

    def check_media_in_grid(self, kind):
        self.helper.open_case(path_to_this_test_file_folder, f'{kind}_middle_grid')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_width_between(GRID, 0, PAGE_WIDTH + 0.5)
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 250, 345)
        self.check_neighbours('middle', 1)

    def test_nested_table_middle_grid(self):
        # * A table inside a grid cell is the only table being split (a grid
        # * is split by another object), so it is split with the grid row:
        # * its first part on page 1, under the paragraphs, the rest on
        # * page 2, and no page is left empty.
        self.helper.open_case(path_to_this_test_file_folder, 'nested_table_middle_grid')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_on_the_page(tid('before-2'), 1)
        self.helper.assert_element_on_the_page(BLOCK, 1, 1)
        self.helper.assert_element_on_the_page(BLOCK, 2, 2)
        self.helper.assert_element_on_the_page(tid('after-1'), 2)


def _make_test(kind, position):
    def test(self):
        self.check_media(kind, position)
    return test


for _kind, _position in itertools.product(MEDIA_KINDS, POSITIONS):
    setattr(Test, f'test_{_kind}_{_position}', _make_test(_kind, _position))


def _make_grid_test(kind):
    def test(self):
        self.check_media_in_grid(kind)
    return test


for _kind in MEDIA_KINDS:
    setattr(Test, f'test_{_kind}_middle_grid', _make_grid_test(_kind))
