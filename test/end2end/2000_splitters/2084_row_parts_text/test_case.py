import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   The purpose of this group of tests is to check table and grid rows
        #   of real text that are cut across pages: headings, paragraphs
        #   with inline markup, lists and quotes, in wrappers with padding
        #   and borders.

        #   Real text wraps a little differently on different machines,
        #   so these tests do not check on which page a given line ends up.
        #   They check what must be true for any wrapping:
        #   - No part goes past the bottom of its page. The page check
        #     of the library writes an error to the console when a page
        #     overflows, and opening the case fails on console errors.
        #   - A part of a row is never cut again, so a page never holds
        #     two parts of the same row.
        #   - A no-hanging element (a heading, a field label) is on the same
        #     page as the element after it.

    def test_01(self):
        # * A table of one long row with one cell of real text.
        # * Each page holds one part of the row, no part overflows its page,
        # * and no heading ends a page.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_every_table_part_has_rows(1)
        self.helper.assert_elements_share_page_with_next('//h3')

    def test_02(self):
        # * The same with two cells in the row, cut at the same place.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_every_table_part_has_rows(1)
        self.helper.assert_elements_share_page_with_next('//h3')

    def test_03(self):
        # * A one-column grid with no-hanging field labels as separate rows.
        # * A label is on the same page as the start of its field,
        # * no part overflows its page, and no heading ends a page.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_elements_share_page_with_next('//*[contains(@class, "label")]')
        self.helper.assert_elements_share_page_with_next('//h3')

    def test_04(self):
        # * A two-column grid where each value is taller than a page.
        # * No part overflows its page, and no heading ends a page.
        # * The rows are cut into parts, and a part must not show up twice
        # * in the list of rows of the grid: then one part of the grid stays
        # * empty, and the next one gets the rows of two pages.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_elements_share_page_with_next('//h3')
