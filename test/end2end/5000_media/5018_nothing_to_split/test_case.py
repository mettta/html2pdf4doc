import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

BLOCK = '//*[@data-testid="block"]'
AFTER = '//*[@data-testid="after"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check elements that have
        #   nothing to split by and are taller than a page, when their height
        #   does not come from a set height (docs/OVERFLOW.md). An empty block
        #   is a box whatever gives it its height (isEmptyBox), and it is
        #   placed like an image. A paragraph too short to be cut and a line
        #   of text have no type: they are placed whole as text, moved to the
        #   next page and reduced to fit it (the end of _parseNode), and the
        #   user gets a note (wholeElementReduced).
        #   Before, all of them moved to the next page at their own size and
        #   went past its bottom.

    def assert_no_overflow(self):
        issues = self.execute_script("return HTML2PDF4DOC.getLayoutIssues().map(i => i.kind)")
        assert 'pageOverflow' not in issues, issues

    def assert_reduced_into_space_left(self):
        # * 350px are left on page 1 under the block of 150px.
        self.helper.assert_element_on_the_page(BLOCK, 1)
        self.helper.assert_element_height_between(BLOCK, 340, 351)
        self.helper.assert_element_on_the_page(AFTER, 2)
        self.assert_no_overflow()

    def assert_moved_and_fitted(self):
        self.helper.assert_element_on_the_page(BLOCK, 2)
        self.helper.assert_element_height_between(BLOCK, 400, self.helper.get_print_area_height() + 0.5)
        self.helper.assert_element_on_the_page(AFTER, 3)
        self.assert_no_overflow()
        # * The user is told that the element was reduced as a whole.
        self.helper.assert_layout_issue_recorded('wholeElementReduced', count=1)

    def test_01(self):
        self.helper.open_case(path_to_this_test_file_folder, '01_padding')
        self.assert_reduced_into_space_left()

    def test_02(self):
        self.helper.open_case(path_to_this_test_file_folder, '02_before')
        self.assert_reduced_into_space_left()

    def test_03(self):
        self.helper.open_case(path_to_this_test_file_folder, '03_short_paragraph')
        self.assert_moved_and_fitted()

    def test_04(self):
        self.helper.open_case(path_to_this_test_file_folder, '04_tall_line')
        self.assert_moved_and_fitted()

    def test_05(self):
        self.helper.open_case(path_to_this_test_file_folder, '05_fraction_of_a_pixel')
        self.assert_moved_and_fitted()
