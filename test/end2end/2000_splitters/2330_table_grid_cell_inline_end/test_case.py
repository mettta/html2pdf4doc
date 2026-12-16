import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))


def tid(name):
    return f'//*[@data-testid="{name}"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check where the slicer
        #   takes the bottom of an inline element in a cut table row: at the
        #   bottom of its line, or of its box when the box goes below the
        #   line, and without its bottom margin, which takes no room.
        #   The box of an inline element depends on the font, so the pusher
        #   is in the middle of the range where the result shows.
        #   Case 01 fails on the build before the slicer measured the bottom
        #   of an inline element this way (6e4ff613).
        #   Case 02 is case 01 in a grid row.
        #   The cases are made by test/end2end/generators/gen_table_grid_cell_inline_end.py.

    def test_01(self):
        # * The span fits on page 1 with its box. Its bottom margin is not
        # * counted.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('inline'), 1)
        self.helper.assert_element_on_the_page(tid('after'), 2)

    def test_02(self):
        # * Case 01 in a grid row: the span fits on page 1 with its box, and
        # * its bottom margin is not counted.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_on_the_page(tid('inline'), 1)
        self.helper.assert_element_on_the_page(tid('after'), 2)
