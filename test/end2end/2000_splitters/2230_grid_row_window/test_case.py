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

        #   The purpose of this group of tests is to check where the window
        #   of a grid part starts. A part starts at the top of its first row,
        #   which is the top of the highest cell of that row. When the cells
        #   of a row start at different heights (align-items: end or center),
        #   a window counted from the top of the first cell reaches past the
        #   bottom of the page: the part overflows, and Chrome prints the
        #   overflow on extra pages.
        #   With data-console-assert, a part that goes past the bottom of a
        #   page fails the test ("Page overflow detected").
        #   The cases are made by test/end2end/generators/gen_grid_row_window.py.

    def _check(self, case):
        self.helper.open_case(path_to_this_test_file_folder, case)
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(4)
        self.helper.assert_printed_pages(4)
        self.helper.assert_element_on_the_page(tid('label-1'), 1)
        self.helper.assert_element_on_the_page(tid('label-12'), 4)

    def test_01(self):
        # * The label is at the bottom of its row (align-items: end).
        self._check('01')

    def test_02(self):
        # * The label is in the middle of its row (align-items: center).
        self._check('02')

    def test_03(self):
        # * The label is at the top of its row (align-items: start).
        self._check('03')
