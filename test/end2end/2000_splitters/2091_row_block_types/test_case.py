import itertools
import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

#   The purpose of this group of tests is to check which blocks in a table
#   cell are reduced into the space left like an image (docs/MEDIA_POLICY.md,
#   getAtomicType): an image, an empty block with a set height (a box), and
#   a block that the user does not allow to split (protected). How such a
#   block is placed does not depend on its type: that is tested in
#   2090_row_block_matrix with one type. Here, one geometry: more than half
#   of page 1 is left for a block of about 480px, at the start, in the middle
#   or at the end of its cell. Such a block is reduced into that space and
#   stays on page 1. A short table kept whole keeps its text readable: it is
#   never reduced into the space left, so here it moves to page 2.
#   Every case also checks that the table is not wider than the page: a
#   block that is too wide for its cell would push the table out of the
#   page, and the results would not show what the case is about.
#   The cases are made by claude/cases/gen_row_block_types.py.

MEDIA_KINDS = ['height', 'img', 'img_wrapped', 'img_contents', 'canvas', 'svg', 'no_break_text']
POSITIONS = ['start', 'middle', 'end']

BLOCK = '//*[@data-testid="like_image"]'
TABLE = '//*[@data-testid="table-under-test"]'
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


def _make_test(kind, position):
    def test(self):
        self.check_media(kind, position)
    return test


for _kind, _position in itertools.product(MEDIA_KINDS, POSITIONS):
    setattr(Test, f'test_{_kind}_{_position}', _make_test(_kind, _position))
