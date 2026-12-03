import itertools
import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

#   The purpose of this group of tests is to check which blocks in a table
#   cell are treated like an image by the media policy (docs/MEDIA_POLICY.md,
#   isMediaLikeBlock). How a block is placed does not depend on its kind
#   once it is treated like an image: that is tested in 2090_row_block_matrix
#   with one kind. Here, one geometry: more than half of page 1 is left for
#   a block of about 480px, at the start, in the middle or at the end of its
#   cell. A block treated like an image is reduced into that space and stays
#   on page 1. A block that is not, such as text that must not be split,
#   is not reduced: it moves to page 2.
#   The cases are made by claude/cases/gen_row_block_types.py.

MEDIA_KINDS = ['height', 'img', 'img_wrapped', 'img_contents', 'canvas', 'nested_table']
POSITIONS = ['start', 'middle', 'end']

BLOCK = '//*[@data-testid="like_image"]'


def tid(name):
    return f'//*[@data-testid="{name}"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

    def check_neighbours(self, position, block_page):
        if position != 'start':
            self.helper.assert_element_on_the_page(tid('before-2'), 1)
        if position != 'end':
            self.helper.assert_element_on_the_page(tid('after-1'), max(block_page, 2))

    def check_media(self, kind, position):
        self.helper.open_case(path_to_this_test_file_folder, f'{kind}_{position}')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 250, 345)
        self.check_neighbours(position, 1)

    # * Text that must not be split is not like an image: it moves on.
    # * It is taller than a full part of the row, so on page 2 it is fitted
    # * to the part.
    # TODO: At the start of a cell, such a block is reduced now (see
    # planFirstPartBlockerReduction), unlike in the middle or at the end,
    # and unlike in the main flow. The case is left out until it is decided.

    def test_no_break_text_middle(self):
        self.helper.open_case(path_to_this_test_file_folder, 'no_break_text_middle')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(BLOCK, 2)
        # * The block fills page 2, so the paragraph after it is on page 3.
        self.helper.assert_element_on_the_page(tid('before-2'), 1)
        self.helper.assert_element_on_the_page(tid('after-1'), 3)

    def test_no_break_text_end(self):
        self.helper.open_case(path_to_this_test_file_folder, 'no_break_text_end')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.check_neighbours('end', 2)


def _make_test(kind, position):
    def test(self):
        self.check_media(kind, position)
    return test


for _kind, _position in itertools.product(MEDIA_KINDS, POSITIONS):
    setattr(Test, f'test_{_kind}_{_position}', _make_test(_kind, _position))
