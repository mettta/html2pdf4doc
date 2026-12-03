import os

from seleniumbase import BaseCase

from test.end2end.helpers.helper import Helper

path_to_this_test_file_folder = os.path.dirname(os.path.abspath(__file__))

NOTE = '//html2pdf4doc-unsupported'
NESTED_TABLE = '//*[self::td or self::th]//table'


class Test(BaseCase):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, **kwargs)
        self.helper = Helper(self)

        #   A table inside a table cell is not supported yet
        #   (see docs/UNSUPPORTED.md). The nested table is replaced with
        #   a note before the pages are calculated, so that the document
        #   is still laid out and the reader sees what is missing.
        #   When nested tables become supported, these tests change to
        #   check the real layout.

    def test_01(self):
        # * The outer table is split across pages; the nested table is replaced.
        self.helper.open_case(path_to_this_test_file_folder, '01')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(2)
        self.helper.assert_element_absent(NESTED_TABLE)
        self.helper.assert_element_has_text(NOTE, 'A table inside a table cell is not supported yet.')
        # 1 ----------------------------------
        self.helper.assert_element_on_the_page(NOTE, 1)
        self.helper.assert_element_on_the_page('//*[@data-testid="A0"]', 1)
        # 2 ----------------------------------
        self.helper.assert_element_on_the_page('//*[@data-testid="B15"]', 2)

    def test_02(self):
        # * The nested table is in a header cell, inside a block.
        self.helper.open_case(path_to_this_test_file_folder, '02')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_element_absent(NESTED_TABLE)
        self.helper.assert_element_has_text(NOTE, 'A table inside a table cell is not supported yet.')

    def test_03(self):
        # * The outer table fits on the page and is not split;
        # * the nested table is replaced all the same.
        self.helper.open_case(path_to_this_test_file_folder, '03')
        self.helper.assert_html2pdf4doc_success()
        self.helper.assert_document_has_pages(1)
        self.helper.assert_element_absent(NESTED_TABLE)
        self.helper.assert_element_on_the_page(NOTE, 1)
