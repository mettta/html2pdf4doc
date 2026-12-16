import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

NOTE = '//html2pdf4doc-unsupported'
INNER = '//*[@data-testid="inner"]'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   A table inside a table cell is not split (see docs/UNSUPPORTED.md).
        #   A nested table that fits on a page, if needed reduced within
        #   the usual limit for media (to 80%), is kept as a block that cannot
        #   be split, like an image: it moves to the next page or is reduced.
        #   A longer nested table is replaced with a note before the pages
        #   are calculated, so that the document is still laid out and the
        #   reader sees what is missing.
        #   When nested tables can be split, these tests change to check
        #   the real layout.
        #   A table in a grid cell is the only table being split, so it
        #   could be split, but that split leaves an empty page now. Until
        #   it is right, a table in a grid cell is treated as in a table
        #   cell (case 06, and 2365_table_grid_row_block_types for a short
        #   one). The code does not do this yet, so case 06 fails.

    def test_01(self):
        # * The outer table is split across pages; the short nested table
        # * is kept whole.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_absent(NOTE)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="A0"]', 1)
        self.helper.assert_element_on_the_page(INNER, 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="B15"]', 2)

    def test_02(self):
        # * The short nested table is in a header cell, inside a block.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_absent(NOTE)
        self.helper.assert_element_on_the_page(INNER, 1)

    def test_03(self):
        # * The outer table fits on the page and is not split.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(1)
        self.helper.assert_element_absent(NOTE)
        self.helper.assert_element_on_the_page(INNER, 1)

    def test_04(self):
        # * The nested table is too long to fit on a page even reduced:
        # * it is replaced with a note; the outer table is split as usual.
        self.helper.open_case(path_to_this_test_file_folder, '04')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_absent(INNER)
        self.helper.assert_element_has_text(NOTE, 'A long table inside a table cell is not supported yet.')
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page(NOTE, 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="B19"]', 2)

    def test_05(self):
        # * The nested table is a little taller than a page. It is kept,
        # * its row moves to page 2, and there it is reduced to fit.
        self.helper.open_case(path_to_this_test_file_folder, '05')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(3)
        self.helper.assert_element_absent(NOTE)
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="A2"]', 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page(INNER, 2)
        self.helper.assert_element_reduced_once(INNER)
        # 3 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="B0"]', 3)

    def test_06(self):
        # * The same as case 04 in a grid cell: the long table is replaced
        # * with a note, and the grid is split as usual. Now the table is
        # * split, and page 2 stays empty (see the fixture).
        self.helper.open_case(path_to_this_test_file_folder, '06')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_absent(INNER)
        self.helper.assert_element_has_text(NOTE, 'A long table inside a grid cell is not supported yet.')
        self.helper.assert_element_on_the_page(NOTE, 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="B19"]', 2)
